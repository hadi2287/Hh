import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  DEFAULT_CONFIG,
  toWorldX,
  toWorldZ,
  type CameraPresetId,
  type DesignConfig,
  type LightingMoodId,
  type SofaColorId,
} from '../types/design';
import { RealAssetLibrary, type RealModelKey } from './assetLoader';
import { buildFaucet } from './faucets';
import { buildFloorPlan, getWallHex, type FloorPlanRefs } from './floorplan';
import {
  buildFloorLamp,
  buildSofa,
  buildStaticFurniture,
  createAddableItem,
  type AddableItemKind,
  type EditableItemEntry,
  type FurnitureRefs,
} from './furniture';
import { buildKitchen, type KitchenBuildResult } from './kitchen';
import { TextureLibrary } from './textures';
import { exportLiveSceneToGlb } from '../rendering/sceneGlbBridge';
import type { PathTracerSourceData } from '../rendering/pathtracer/WebGPUPathTracerRunner';
import type {
  CameraSnapshot,
  SceneTransformDelta,
  SyncedGlbReference,
} from '../rendering/types';

function getSofaTintHex(id: SofaColorId): string {
  switch (id) {
    case 'boucle-cream':
      return '#cec5b6';
    case 'stone-gray':
      return '#7f8387';
    case 'emerald-velvet':
      return '#2d5c4a';
    case 'navy-velvet':
      return '#263a54';
    case 'cognac-leather':
      return '#8a4e2a';
    case 'warm-linen':
    default:
      return '#cbbba5';
  }
}

function isUpholsteryMaterial(matName: string, meshName: string): boolean {
  const combined = `${matName} ${meshName}`.toLowerCase();
  if (/leg|foot|feet|wood|walnut|oak|brass|gold|metal|chrome|steel|screw|frame|nail|button/.test(combined)) {
    return false;
  }
  return true;
}

export type TransformMode = 'translate' | 'rotate' | 'scale';

export interface EditableItemSummary {
  id: string;
  label: string;
  removable: boolean;
}

interface InitialTransformSnapshot {
  position: THREE.Vector3;
  rotation: THREE.Euler;
  scale: THREE.Vector3;
}

interface CameraGoal {
  pos: THREE.Vector3;
  target: THREE.Vector3;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

/**
 * Builds a procedural architectural HDR-style PMREM scene with strong light-to-dark
 * contrast (bright sunlit West/South window softboxes, cool sky zenith, warm plaster
 * bounce walls, dark architectural floor/shadow panels, and warm cove accent strips)
 * so metals, bronze, marble, leather, chrome faucets, and real glass reflect richly.
 */
function createArchitecturalEnvironment(): THREE.Scene {
  const env = new THREE.Scene();
  env.background = new THREE.Color('#2c2a27');

  const panel = (
    color: string,
    intensity: number,
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    env.add(m);
  };

  // Cool daylight sky zenith above
  panel('#c7d8ee', 1.85, 22, 22, [0, 12, 0], [0, 0, 0]);
  // Dark warm-stone floor bounce panel below for crisp metallic & clearcoat contrast
  panel('#38312a', 0.85, 26, 26, [0, -8, 0], [0, 0, 0]);

  // West sunlit window wall (-X) — warm neutral architectural daylight softbox
  panel('#fff5e6', 4.6, 12, 6, [-12, 3.8, 0], [0, 1.5, 0]);
  // Upper West daylight fill strip
  panel('#e9f1fc', 2.4, 14, 3, [-11, 7.8, 2], [0, 2, 0]);

  // South window wall (+Z) — slightly cooler sky fill
  panel('#edf3fb', 3.0, 10, 5, [2, 3.5, 12], [0, 1.5, 0]);

  // East wall (+X) — warm muted limewash plaster bounce + dark vertical shadow strip
  panel('#c8beb0', 1.25, 14, 7, [12, 3.2, 0], [0, 1.5, 0]);
  panel('#1f1e1c', 0.65, 5, 8, [11.5, 3.0, -5], [0, 1.5, 0]);

  // North wall (-Z) — warm greige plaster bounce
  panel('#bfb4a4', 1.05, 16, 7, [0, 3.2, -12], [0, 1.5, 0]);

  // Subtle warm architectural cove / lamp specular highlights
  panel('#ffd69a', 5.2, 3.6, 0.8, [6, 5.5, -5], [0, 1, 0]);
  panel('#ffdfad', 4.2, 2.2, 0.6, [-4, 4.8, 6], [0, 1, 0]);

  return env;
}

export class InteriorEngine {
  private readonly container: HTMLElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly transformControls: TransformControls;
  private readonly transformHelper: THREE.Object3D;
  private readonly selectionHelper: THREE.BoxHelper;
  private readonly textures: TextureLibrary;
  private readonly isSoftwareGl: boolean;
  private readonly isCaptureMode: boolean;
  private captureLoopPaused = false;
  private readonly loadFlags = {
    hdri: false,
    textures: false,
    realAssets: false,
    kitchenAssets: false,
    sofa: false,
    shower: false,
  };

  private readonly floorPlan: FloorPlanRefs;
  private readonly furniture: FurnitureRefs;
  private readonly addedItemsGroup = new THREE.Group();
  private kitchenResult: KitchenBuildResult | null = null;
  private activeSofa: THREE.Group | null = null;

  private editableItems: EditableItemEntry[] = [];
  private readonly initialTransforms = new Map<string, InitialTransformSnapshot>();
  private addedCounter = 1;
  private editModeEnabled = false;
  private transformMode: TransformMode = 'translate';
  private selectedEditableId: string | null = null;
  private isDraggingGizmo = false;

  private ktx2Loader: KTX2Loader | null = null;
  private readonly assets: RealAssetLibrary;
  private kitchenBuildToken = 0;
  private sofaBuildToken = 0;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private showerEnclosureRoot: THREE.Object3D | null = null;
  private showerDoorPivot: THREE.Object3D | null = null;
  private showerDoorHitTargets: THREE.Object3D[] = [];
  private showerDoorOpen = false;
  private showerDoorTargetAngle = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointerNdc = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  private readonly keyLight: THREE.DirectionalLight;
  private readonly fillLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly interiorPoints: THREE.PointLight[] = [];
  private readonly accentPoints: THREE.PointLight[] = [];
  private readonly areaLights: THREE.RectAreaLight[] = [];

  private config: DesignConfig = { ...DEFAULT_CONFIG };
  private activePreset: CameraPresetId = 'overview';

  private camGoal: CameraGoal | null = null;
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastTickTime = 0;
  private disposed = false;

  private readonly onContextLostCb?: () => void;
  private readonly onContextRestoredCb?: () => void;
  private readonly onShowerDoorChangeCb?: (open: boolean) => void;
  private readonly onShowerDoorReadyCb?: (ready: boolean) => void;
  private readonly onSelectionChangeCb?: (item: EditableItemSummary | null) => void;
  private readonly onEditableListChangeCb?: (items: EditableItemSummary[]) => void;
  private readonly resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialConfig: DesignConfig,
    callbacks?: {
      onContextLost?: () => void;
      onContextRestored?: () => void;
      onShowerDoorChange?: (open: boolean) => void;
      onShowerDoorReady?: (ready: boolean) => void;
      onSelectionChange?: (item: EditableItemSummary | null) => void;
      onEditableListChange?: (items: EditableItemSummary[]) => void;
    },
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.onContextLostCb = callbacks?.onContextLost;
    this.onContextRestoredCb = callbacks?.onContextRestored;
    this.onShowerDoorChangeCb = callbacks?.onShowerDoorChange;
    this.onShowerDoorReadyCb = callbacks?.onShowerDoorReady;
    this.onSelectionChangeCb = callbacks?.onSelectionChange;
    this.onEditableListChangeCb = callbacks?.onEditableListChange;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.isCaptureMode =
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('captureMode') === '1';

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isCaptureMode,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(
      this.isCaptureMode ? 1 : this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    // WebGL context safety handlers
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#cfc8be');
    this.scene.fog = new THREE.Fog('#cfc8be', 28, 60);

    // Instant frame-0 fallback PMREM while real 1K HDRI loads asynchronously
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = createArchitecturalEnvironment();
    this.envRenderTarget = pmrem.fromScene(envScene, 0.035);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.85;
    disposeObject(envScene);
    pmrem.dispose();

    // Load real 1K architectural interior HDRI for authentic dynamic-range reflections & lighting
    this.loadRealHDRI();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
    // Hero isometric dollhouse overview framing the exact 13m x 8.5m floor plan
    this.camera.position.set(-1.3, 11.4, 12.2);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 0.45;
    this.controls.maxDistance = 26;
    this.controls.target.set(toWorldX(5.6), 0.72, toWorldZ(3.65));
    this.controls.update();

    this.controls.addEventListener('start', () => {
      // Cancel any scripted camera transition immediately when user grabs canvas
      this.camGoal = null;
    });
    this.controls.addEventListener('change', () => {
      this.requestRender();
    });

    // Architectural Daylight + Warm/Neutral Contrast Lighting Rig (real shadows enabled everywhere)
    this.fillLight = new THREE.HemisphereLight('#f0efe9', '#9b8770', 0.36);
    this.scene.add(this.fillLight);

    this.keyLight = new THREE.DirectionalLight('#fff1d6', 2.75);
    this.keyLight.position.set(-11.5, 10.5, 7.5);
    this.keyLight.castShadow = true;
    const shadowRes = this.isCaptureMode ? 2048 : this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.left = -8.2;
    this.keyLight.shadow.camera.right = 8.2;
    this.keyLight.shadow.camera.top = 6.8;
    this.keyLight.shadow.camera.bottom = -6.8;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 34;
    this.keyLight.shadow.radius = 2.1;
    this.keyLight.shadow.bias = -0.00025;
    this.keyLight.shadow.normalBias = 0.018;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#e4e7ec', 0.44);
    this.rimLight.position.set(11.5, 7.5, -9.5);
    this.scene.add(this.rimLight);

    // Subtle interior ceiling fill lights
    const lightSpots: [number, number, number, number][] = [
      [1.7, 2.55, 3.3, 4.8], // Living room
      [6.4, 2.55, 4.4, 5.2], // Kitchen
      [4.2, 2.55, 4.1, 3.4], // Bathroom
      [1.7, 2.55, 7.2, 3.2], // Bedroom
      [10.2, 2.55, 0.58, 2.8], // Hallway 1
    ];
    for (const [lx, ly, lz, dist] of lightSpots) {
      const pt = new THREE.PointLight('#ffe4ba', 1.1, dist * 2.2, 1.6);
      pt.position.set(toWorldX(lx), ly, toWorldZ(lz));
      this.scene.add(pt);
      this.interiorPoints.push(pt);
    }

    // Warm local practical accent lights (floor lamp head + floating hearth niche + globe lamp)
    const accentSpecs: [number, number, number, number, string][] = [
      [0.72, 1.46, 1.98, 3.8, '#ffcf8a'], // Standing floor lamp
      [3.02, 0.68, 4.15, 3.4, '#ffc675'], // Hearth under-ledge cove / birch alcove
      [3.05, 0.92, 4.91, 2.5, '#ffd79b'], // Hearth globe lamp
      [0.34, 0.78, 6.38, 2.6, '#ffd28e'], // Bedroom nightstand lamp
    ];
    for (const [ax, ay, az, dist, hex] of accentSpecs) {
      const pt = new THREE.PointLight(hex, 0.85, dist, 2.0);
      pt.position.set(toWorldX(ax), ay, toWorldZ(az));
      this.scene.add(pt);
      this.accentPoints.push(pt);
    }

    // Window RectAreaLight softboxes on hardware GPUs or offline architectural capture mode
    if (!this.isSoftwareGl || this.isCaptureMode) {
      RectAreaLightUniformsLib.init();
      const winSoft1 = new THREE.RectAreaLight('#fff7eb', 3.4, 2.6, 1.9);
      winSoft1.position.set(toWorldX(0.28), 1.55, toWorldZ(3.1));
      winSoft1.lookAt(toWorldX(2.4), 0.7, toWorldZ(3.4));
      const winSoft2 = new THREE.RectAreaLight('#eef4fc', 2.4, 2.4, 1.7);
      winSoft2.position.set(toWorldX(2.0), 1.6, toWorldZ(0.28));
      winSoft2.lookAt(toWorldX(2.0), 0.85, toWorldZ(3.6));
      const winSoft3 = new THREE.RectAreaLight('#ebf3fd', 2.6, 2.2, 1.7);
      winSoft3.position.set(toWorldX(6.1), 1.6, toWorldZ(0.28));
      winSoft3.lookAt(toWorldX(6.4), 1.0, toWorldZ(4.8));
      this.scene.add(winSoft1, winSoft2, winSoft3);
      this.areaLights.push(winSoft1, winSoft2, winSoft3);
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = new TextureLibrary(maxAniso);

    // Shared KTX2 transcoder + CC0 real GLB/GLTF asset library
    const ktx2Loader = new KTX2Loader();
    ktx2Loader.setTranscoderPath('/libs/basis/');
    ktx2Loader.detectSupport(this.renderer);
    this.ktx2Loader = ktx2Loader;
    this.assets = new RealAssetLibrary(ktx2Loader, maxAniso);

    // Build exact floor plan architecture
    this.floorPlan = buildFloorPlan(this.textures, initialConfig.floorFinish, initialConfig.wallColor);
    this.scene.add(this.floorPlan.root);

    // Build static furniture & swappable mounts
    this.furniture = buildStaticFurniture(
      this.textures,
      initialConfig.faucetStyle,
      initialConfig.faucetFinish,
    );
    this.scene.add(this.furniture.staticGroup);
    this.scene.add(this.addedItemsGroup);

    // Register initial editable items & snapshot transforms for Reset Layout
    this.editableItems = [...this.furniture.editableItems];
    for (const item of this.editableItems) {
      this.initialTransforms.set(item.id, {
        position: item.object.position.clone(),
        rotation: item.object.rotation.clone(),
        scale: item.object.scale.clone(),
      });
    }

    // Build swappable kitchen + sofa
    this.rebuildKitchen();
    this.rebuildSofa();

    // Interactive TransformControls + warm-gold selection BoxHelper
    this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
    this.transformControls.setSize(0.95);
    this.transformControls.setMode(this.transformMode);
    this.transformControls.showY = true;
    this.transformHelper = this.transformControls.getHelper();
    this.transformHelper.visible = false;
    this.scene.add(this.transformHelper);

    this.selectionHelper = new THREE.BoxHelper(this.furniture.staticGroup, 0xd9b571);
    this.selectionHelper.visible = false;
    this.scene.add(this.selectionHelper);

    this.transformControls.addEventListener('dragging-changed', (event) => {
      this.isDraggingGizmo = Boolean(event.value);
      this.controls.enabled = !this.isDraggingGizmo;
      this.requestRender();
    });

    this.transformControls.addEventListener('objectChange', () => {
      const target = this.transformControls.object;
      if (!target) return;
      // Keep furniture grounded on its base plane while translating
      if (this.transformMode === 'translate') {
        const baseY = typeof target.userData.editableBaseY === 'number' ? target.userData.editableBaseY : 0;
        target.position.y = baseY;
      } else if (this.transformMode === 'scale') {
        target.scale.x = THREE.MathUtils.clamp(target.scale.x, 0.45, 2.2);
        target.scale.y = THREE.MathUtils.clamp(target.scale.y, 0.45, 2.2);
        target.scale.z = THREE.MathUtils.clamp(target.scale.z, 0.45, 2.2);
      }
      this.selectionHelper.update();
      this.requestRender();
    });

    this.applyLightingMood(initialConfig.lightingMood);
    this.applyOverlayFlags();
    this.emitEditableList();

    // Load verified original CC0 GLB shower enclosure (preserving geometry, materials, textures & hierarchy)
    this.loadShowerEnclosureGLB();

    // Populate real CC0 3D furniture, seating, plants, vases, console & side tables
    void this.populateRealAssets();

    // Wait for all real CC0 photo PBR textures (marble, parquet, plaster, walnut, woven fabric, window vista)
    void this.textures.waitForTextures().then(() => {
      this.loadFlags.textures = true;
      if (!this.disposed) this.requestRender();
    });

    // Pointer listeners (door toggle + editable furniture selection)
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    if (this.isCaptureMode) {
      (window as unknown as Record<string, unknown>).__archRenderApi = {
        getStatus: () => ({
          ...this.loadFlags,
          allReady:
            this.loadFlags.hdri &&
            this.loadFlags.textures &&
            this.loadFlags.realAssets &&
            this.loadFlags.kitchenAssets &&
            this.loadFlags.sofa &&
            this.loadFlags.shower,
          isCaptureMode: this.isCaptureMode,
          width: this.renderer.domElement.width,
          height: this.renderer.domElement.height,
        }),
        pauseLoop: (paused: boolean) => {
          this.captureLoopPaused = paused;
        },
        configure: (opts: {
          preset?: CameraPresetId;
          position?: [number, number, number];
          target?: [number, number, number];
          fov?: number;
          exposure?: number;
          envIntensity?: number;
          ceilingVisible?: boolean;
          showDimensions?: boolean;
          mood?: LightingMoodId;
          shadowRadius?: number;
          keyIntensity?: number;
          hemisphereIntensity?: number;
          areaLightScale?: number;
        }) => {
          if (typeof opts.ceilingVisible === 'boolean') {
            this.config.ceilingVisible = opts.ceilingVisible;
          }
          if (typeof opts.showDimensions === 'boolean') {
            this.config.showDimensions = opts.showDimensions;
          }
          if (opts.mood) {
            this.config.lightingMood = opts.mood;
            this.applyLightingMood(opts.mood);
          }
          this.applyOverlayFlags();
          if (opts.preset) {
            this.setCameraPreset(opts.preset);
          }
          if (opts.position) {
            this.camera.position.set(opts.position[0], opts.position[1], opts.position[2]);
            this.camGoal = null;
          }
          if (opts.target) {
            this.controls.target.set(opts.target[0], opts.target[1], opts.target[2]);
          }
          if (typeof opts.fov === 'number') {
            this.camera.fov = opts.fov;
            this.camera.updateProjectionMatrix();
          }
          if (typeof opts.exposure === 'number') {
            this.renderer.toneMappingExposure = opts.exposure;
          }
          if (typeof opts.envIntensity === 'number') {
            this.scene.environmentIntensity = opts.envIntensity;
          }
          if (typeof opts.shadowRadius === 'number') {
            this.keyLight.shadow.radius = opts.shadowRadius;
          }
          if (typeof opts.keyIntensity === 'number') {
            this.keyLight.intensity = opts.keyIntensity;
          }
          if (typeof opts.hemisphereIntensity === 'number') {
            this.fillLight.intensity = opts.hemisphereIntensity;
          }
          if (typeof opts.areaLightScale === 'number') {
            this.areaLights.forEach((a) => {
              a.intensity *= opts.areaLightScale!;
            });
          }
          this.controls.update();
          const gl = this.renderer.getContext();
          this.renderer.render(this.scene, this.camera);
          gl.finish();
        },
        capturePngDataUrl: () => {
          return this.renderer.domElement.toDataURL('image/png');
        },
      };
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.requestRender();
  }

  private emitEditableList(): void {
    this.onEditableListChangeCb?.(
      this.editableItems.map(({ id, label, removable }) => ({ id, label, removable })),
    );
  }

  private emitSelection(): void {
    const entry = this.editableItems.find((e) => e.id === this.selectedEditableId) ?? null;
    this.onSelectionChangeCb?.(
      entry ? { id: entry.id, label: entry.label, removable: entry.removable } : null,
    );
  }

  private loadRealHDRI(): void {
    const hdrLoader = new HDRLoader();
    hdrLoader.load(
      '/env/interior_day.hdr',
      (hdrTex) => {
        if (this.disposed) {
          hdrTex.dispose();
          return;
        }
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        pmrem.compileEquirectangularShader();
        const nextEnv = pmrem.fromEquirectangular(hdrTex);
        hdrTex.dispose();
        pmrem.dispose();

        const oldEnv = this.envRenderTarget;
        this.envRenderTarget = nextEnv;
        this.scene.environment = nextEnv.texture;
        this.applyLightingMood(this.config.lightingMood);
        oldEnv?.dispose();
        this.loadFlags.hdri = true;
        this.requestRender();
      },
      undefined,
      (err) => {
        console.warn('Could not load /env/interior_day.hdr, keeping procedural fallback PMREM:', err);
        this.loadFlags.hdri = true;
      },
    );
  }

  private async mountInto(
    mount: THREE.Group | undefined,
    key: RealModelKey,
    opts: Parameters<RealAssetLibrary['instantiate']>[1],
  ): Promise<THREE.Group | null> {
    if (!mount) return null;
    const obj = await this.assets.instantiate(key, opts);
    if (!obj || this.disposed) return null;
    mount.add(obj);
    if (this.selectionHelper.visible && this.transformControls.object === mount) {
      this.selectionHelper.setFromObject(mount);
    }
    return obj;
  }

  private async populateRealAssets(): Promise<void> {
    const m = this.furniture.modelMounts;
    const envBoost = 1.05;

    const tasks: Promise<unknown>[] = [
      // Living room coffee table + grounded real brass vase, glass flower vase & hardcover books on top
      this.mountInto(m.coffeeTable, 'coffeeTable', {
        targetWidth: 1.24,
        envMapIntensity: envBoost,
      }).then(async (tableObj) => {
        if (!tableObj || !m.coffeeTable || this.disposed) return;
        tableObj.updateMatrixWorld(true);
        const topBox = new THREE.Box3().setFromObject(tableObj);
        const topLocalY = m.coffeeTable.worldToLocal(new THREE.Vector3(0, topBox.max.y, 0)).y;
        const [brass, flowers, books] = await Promise.all([
          this.assets.instantiate('brassVase', { targetHeight: 0.28, envMapIntensity: 1.25 }),
          this.assets.instantiate('glassVaseFlowers', { targetHeight: 0.34, envMapIntensity: 1.15 }),
          this.assets.instantiate('booksSet01', { targetWidth: 0.36, envMapIntensity: 0.95 }),
        ]);
        if (this.disposed) return;
        if (brass) {
          brass.position.set(-0.22, topLocalY, -0.05);
          m.coffeeTable.add(brass);
        }
        if (flowers) {
          flowers.position.set(0.08, topLocalY, -0.08);
          m.coffeeTable.add(flowers);
        }
        if (books && m.coffeeBooks) {
          books.position.set(0.42, topLocalY, 0.14);
          books.rotation.y = 0.34;
          m.coffeeBooks.add(books);
        }
      }),

      this.mountInto(m.loungeChair, 'loungeSwivel', {
        targetHeight: 0.88,
        envMapIntensity: envBoost,
      }),
      this.mountInto(m.armchairLeather, 'armchairLeather', {
        targetHeight: 0.82,
        envMapIntensity: envBoost,
      }),
      this.mountInto(m.pouf1, 'ottomanLeather', {
        targetHeight: 0.44,
        envMapIntensity: envBoost,
      }),
      this.mountInto(m.pouf2, 'ottomanLeather', {
        targetHeight: 0.44,
        envMapIntensity: envBoost,
      }),

      // TV tambour walnut console + glazed ceramic vase & brass candleholders grounded on top
      this.mountInto(m.tvConsole, 'tvConsole', {
        targetWidth: 1.98,
        envMapIntensity: envBoost,
      }).then(async (consoleObj) => {
        if (!consoleObj || !m.tvConsole || this.disposed) return;
        consoleObj.updateMatrixWorld(true);
        const topBox = new THREE.Box3().setFromObject(consoleObj);
        const topLocalY = m.tvConsole.worldToLocal(new THREE.Vector3(0, topBox.max.y, 0)).y;
        const [vase, candles] = await Promise.all([
          this.assets.instantiate('ceramicVase', { targetHeight: 0.30, envMapIntensity: 1.15 }),
          this.assets.instantiate('brassCandleholders', { targetHeight: 0.22, envMapIntensity: 1.25 }),
        ]);
        if (this.disposed) return;
        if (vase) {
          vase.position.set(-0.56, topLocalY, 0.04);
          m.tvConsole.add(vase);
        }
        if (candles && m.consoleCandles) {
          candles.position.set(0.54, topLocalY, 0.02);
          candles.rotation.y = -0.35;
          m.consoleCandles.add(candles);
        }
      }),

      // Real CC0 framed classical gallery painting on living room North wall
      this.mountInto(m.pictureFrame, 'pictureFrame02', {
        targetWidth: 1.02,
        groundToFloor: false,
        envMapIntensity: 0.85,
      }).then((frameObj) => {
        if (!frameObj || !m.pictureFrame || this.disposed) return;
        frameObj.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          const fixed = mats.map((mat) => {
            if (mat.name.toLowerCase().includes('glass')) {
              return new THREE.MeshPhysicalMaterial({
                color: '#eef4f8',
                transparent: true,
                opacity: 0.08,
                roughness: 0.06,
                metalness: 0.0,
                depthWrite: false,
                clearcoat: 0.8,
              });
            }
            return mat;
          });
          mesh.material = Array.isArray(mesh.material) ? fixed : fixed[0];
        });
        frameObj.position.set(0, 0.42, 0.04);
      }),

      this.mountInto(m.sideTable, 'sideTable', {
        targetHeight: 0.56,
        envMapIntensity: envBoost,
      }),
      this.mountInto(m.plantLiving, 'plant01', {
        targetHeight: 1.02,
        envMapIntensity: 0.95,
      }),
      this.mountInto(m.plantHall, 'plant02', {
        targetHeight: 0.72,
        envMapIntensity: 0.9,
      }),
      this.mountInto(m.nightstand, 'sideTable', {
        targetHeight: 0.52,
        envMapIntensity: envBoost,
      }),
      this.mountInto(m.bedroomChair, 'sheenChair', {
        targetHeight: 0.82,
        envMapIntensity: envBoost,
      }),
    ];

    await Promise.all(tasks);
    this.loadFlags.realAssets = true;
    if (!this.disposed) {
      this.requestRender();
    }
  }

  private async populateKitchenRealAssets(
    result: KitchenBuildResult,
    token: number,
  ): Promise<void> {
    const tasks: Promise<unknown>[] = [];
    for (const stoolMount of result.barStoolMounts) {
      tasks.push(
        this.assets.instantiate('barStool', { targetHeight: 0.76, envMapIntensity: 1.0 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          stoolMount.add(obj);
        }),
      );
    }
    for (const pendantMount of result.pendantMounts) {
      tasks.push(
        this.assets
          .instantiate('pendantLamp', { targetHeight: 0.66, alignTopToZero: true, envMapIntensity: 1.15 })
          .then((obj) => {
            if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
            pendantMount.add(obj);
          }),
      );
    }
    for (const teaMount of result.teaSetMounts) {
      tasks.push(
        this.assets.instantiate('teaSet', { targetWidth: 0.36, envMapIntensity: 1.2 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          teaMount.add(obj);
        }),
      );
    }
    for (const bowlMount of result.woodenBowlMounts) {
      tasks.push(
        this.assets.instantiate('woodenBowl', { targetWidth: 0.30, envMapIntensity: 1.0 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          bowlMount.add(obj);
        }),
      );
    }
    for (const appleMount of result.appleMounts) {
      tasks.push(
        this.assets.instantiate('foodApple', { targetWidth: 0.082, envMapIntensity: 1.05 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          appleMount.add(obj);
        }),
      );
    }
    for (const pearMount of result.pearMounts) {
      tasks.push(
        this.assets.instantiate('foodApple', { targetWidth: 0.078, envMapIntensity: 1.05 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          obj.rotation.set(0.28, 1.4, -0.18);
          pearMount.add(obj);
        }),
      );
    }
    for (const boardMount of result.cuttingBoardMounts) {
      tasks.push(
        this.assets.instantiate('cuttingBoard', { targetWidth: 0.36, groundToFloor: false, envMapIntensity: 0.95 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          boardMount.add(obj);
        }),
      );
    }
    for (const wineMount of result.wineBottleMounts) {
      tasks.push(
        this.assets.instantiate('wineBottles', { targetHeight: 0.32, envMapIntensity: 1.3 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          wineMount.add(obj);
        }),
      );
    }
    for (const potMount of result.brassPotMounts) {
      tasks.push(
        this.assets.instantiate('brassPot', { targetWidth: 0.25, envMapIntensity: 1.25 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          potMount.add(obj);
        }),
      );
    }
    for (const vaseMount of result.ceramicVaseMounts) {
      tasks.push(
        this.assets.instantiate('ceramicVase02', { targetHeight: 0.24, envMapIntensity: 1.1 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          vaseMount.add(obj);
        }),
      );
    }
    for (const clockMount of result.wallClockMounts) {
      tasks.push(
        this.assets.instantiate('wallClock', { targetWidth: 0.30, groundToFloor: false, envMapIntensity: 1.1 }).then((obj) => {
          if (!obj || this.disposed || token !== this.kitchenBuildToken) return;
          clockMount.add(obj);
        }),
      );
    }
    await Promise.all(tasks);
    if (token === this.kitchenBuildToken) {
      this.loadFlags.kitchenAssets = true;
    }
    if (!this.disposed && token === this.kitchenBuildToken) {
      this.requestRender();
    }
  }

  private loadShowerEnclosureGLB(): void {
    const gltfLoader = new GLTFLoader();
    if (this.ktx2Loader) {
      gltfLoader.setKTX2Loader(this.ktx2Loader);
    }
    gltfLoader.setMeshoptDecoder(MeshoptDecoder);

    gltfLoader.load(
      '/models/shower-enclosure.glb',
      (gltf) => {
        if (this.disposed) {
          disposeObject(gltf.scene);
          return;
        }
        const model = gltf.scene;
        model.name = 'verified_shower_enclosure_glb';

        // Preserve 100% of original geometry, materials, glass transmission, textures, UVs & hierarchy.
        model.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (!mesh.isMesh) return;
          const isGlass =
            mesh.name.toLowerCase().includes('glass') ||
            (mesh.material instanceof THREE.MeshPhysicalMaterial && mesh.material.transmission > 0);
          mesh.castShadow = !isGlass;
          mesh.receiveShadow = true;
        });

        // Position exact 0.94m × 2.00m × 0.9624m GLB flush in North-West corner of سرویس بهداشتی
        model.position.set(
          toWorldX(3.492) + 0.46,
          0.004,
          toWorldZ(5.953) + 0.46,
        );

        this.scene.add(model);
        this.showerEnclosureRoot = model;

        // Capture real GLB hinged door pivot node ('door' at [-0.42, 0, 0.44])
        const doorNode = model.getObjectByName('door');
        if (doorNode) {
          this.showerDoorPivot = doorNode;
          this.showerDoorHitTargets = [];
          doorNode.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              this.showerDoorHitTargets.push(child);
            }
          });
          this.onShowerDoorReadyCb?.(true);
        }

        this.loadFlags.shower = true;
        this.requestRender();
      },
      undefined,
      (err) => {
        console.error('Failed to load /models/shower-enclosure.glb:', err);
        this.loadFlags.shower = true;
      },
    );
  }

  private findEditableAncestor(obj: THREE.Object3D): EditableItemEntry | null {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      const id = cur.userData?.editableId as string | undefined;
      if (id) {
        const entry = this.editableItems.find((e) => e.id === id);
        if (entry) return entry;
      }
      cur = cur.parent;
    }
    return null;
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.x = e.clientX;
    this.pointerDownPos.y = e.clientY;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (this.isDraggingGizmo) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (dx * dx + dy * dy > 25) return; // Ignore orbit/pan drags

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // 1) Shower door click always takes priority (never editable via TransformControls)
    if (this.showerDoorPivot && this.showerDoorHitTargets.length > 0) {
      const doorHits = this.raycaster.intersectObjects(this.showerDoorHitTargets, false);
      if (doorHits.length > 0) {
        this.toggleShowerDoor();
        return;
      }
    }

    // 2) Interactive furniture selection when Edit Mode is enabled
    if (this.editModeEnabled) {
      const roots = this.editableItems.map((item) => item.object);
      const hits = this.raycaster.intersectObjects(roots, true);
      if (hits.length > 0) {
        const found = this.findEditableAncestor(hits[0].object);
        if (found) {
          this.selectEditable(found.id);
          return;
        }
      }
      this.selectEditable(null);
    }
  };

  private syncTransformGizmoVisibility(): void {
    const entry = this.editableItems.find((e) => e.id === this.selectedEditableId) ?? null;
    if (entry && this.editModeEnabled) {
      this.transformControls.attach(entry.object);
      this.transformControls.setMode(this.transformMode);
      // Only show Y rotation axis for furniture; keep X/Z planar for translation
      if (this.transformMode === 'translate') {
        this.transformControls.showX = true;
        this.transformControls.showY = false;
        this.transformControls.showZ = true;
      } else if (this.transformMode === 'rotate') {
        this.transformControls.showX = false;
        this.transformControls.showY = true;
        this.transformControls.showZ = false;
      } else {
        this.transformControls.showX = true;
        this.transformControls.showY = true;
        this.transformControls.showZ = true;
      }
      this.transformHelper.visible = true;
      this.selectionHelper.setFromObject(entry.object);
      this.selectionHelper.visible = true;
    } else {
      this.transformControls.detach();
      this.transformHelper.visible = false;
      this.selectionHelper.visible = false;
    }
  }

  public setEditMode(enabled: boolean): void {
    this.editModeEnabled = enabled;
    if (!enabled) {
      this.selectedEditableId = null;
      this.emitSelection();
    }
    this.syncTransformGizmoVisibility();
    this.requestRender();
  }

  public setTransformMode(mode: TransformMode): void {
    this.transformMode = mode;
    this.syncTransformGizmoVisibility();
    this.requestRender();
  }

  public selectEditable(id: string | null): void {
    this.selectedEditableId = id;
    if (id && !this.editModeEnabled) {
      this.editModeEnabled = true;
    }
    this.syncTransformGizmoVisibility();
    this.emitSelection();
    this.requestRender();
  }

  public addDecorItem(kind: AddableItemKind): void {
    const warmGlow =
      this.furniture.lampBulbs[0] ??
      new THREE.MeshStandardMaterial({
        color: '#fff1d1',
        emissive: '#ffcf80',
        emissiveIntensity: 1.5,
        roughness: 0.35,
      });

    const seq = this.addedCounter++;
    const id = `added-${kind}-${seq}`;
    const angle = (seq - 1) * 0.95;
    const radius = 0.45 + ((seq - 1) % 3) * 0.25;
    const wx = toWorldX(1.75 + Math.cos(angle) * radius);
    const wz = toWorldZ(2.65 + Math.sin(angle) * radius);

    const mountWrapper = new THREE.Group();
    mountWrapper.position.set(wx, 0, wz);
    mountWrapper.userData.editableId = id;
    mountWrapper.userData.editableBaseY = 0;

    let label = 'آیتم دکوراتیو';
    let realKey: RealModelKey | null = null;
    let opts: Parameters<RealAssetLibrary['instantiate']>[1] = {};

    switch (kind) {
      case 'armchair':
        label = 'صندلی تک‌نفره';
        realKey = 'armchairLeather';
        opts = { targetHeight: 0.82, envMapIntensity: 1.05 };
        break;
      case 'pouf':
        label = 'پوف چرمی';
        realKey = 'ottomanLeather';
        opts = { targetHeight: 0.44, envMapIntensity: 1.05 };
        break;
      case 'plant':
        label = 'گلدان طبیعی';
        realKey = 'plant01';
        opts = { targetHeight: 0.96, envMapIntensity: 0.9 };
        break;
      case 'side-table':
        label = 'میز کنارمبلی';
        realKey = 'sideTable';
        opts = { targetHeight: 0.56, envMapIntensity: 1.05 };
        break;
      case 'vase-cluster':
        label = 'گلدان دکوراتیو';
        realKey = 'glassVaseFlowers';
        opts = { targetHeight: 0.42, envMapIntensity: 1.15 };
        break;
      case 'floor-lamp': {
        label = 'آباژور ایستاده';
        mountWrapper.add(buildFloorLamp(warmGlow, this.textures));
        break;
      }
    }

    mountWrapper.userData.editableLabel = label;
    this.addedItemsGroup.add(mountWrapper);
    this.editableItems.push({ id, label: `${label} ${seq}`, object: mountWrapper, removable: true });
    this.editModeEnabled = true;
    this.selectedEditableId = id;
    this.emitEditableList();
    this.syncTransformGizmoVisibility();
    this.emitSelection();
    this.requestRender();

    if (realKey) {
      void this.assets.instantiate(realKey, opts).then((realObj) => {
        if (this.disposed || !mountWrapper.parent) return;
        if (realObj) {
          mountWrapper.add(realObj);
        } else {
          const fallback = createAddableItem(this.textures, warmGlow, kind);
          mountWrapper.add(fallback.object);
        }
        if (this.selectedEditableId === id && this.selectionHelper.visible) {
          this.selectionHelper.setFromObject(mountWrapper);
        }
        this.requestRender();
      });
    }
  }

  public deleteSelectedItem(): void {
    if (!this.selectedEditableId) return;
    const idx = this.editableItems.findIndex((e) => e.id === this.selectedEditableId);
    if (idx === -1) return;
    const entry = this.editableItems[idx];
    if (!entry.removable) return;

    this.transformControls.detach();
    this.transformHelper.visible = false;
    this.selectionHelper.visible = false;

    entry.object.parent?.remove(entry.object);
    disposeObject(entry.object);
    this.editableItems.splice(idx, 1);
    this.selectedEditableId = null;

    this.emitEditableList();
    this.emitSelection();
    this.requestRender();
  }

  public resetFurnitureTransforms(): void {
    // Restore original transforms & re-add visibility (removes dynamically added items)
    for (const child of [...this.addedItemsGroup.children]) {
      this.addedItemsGroup.remove(child);
      disposeObject(child);
    }
    this.editableItems = this.editableItems.filter((e) => this.initialTransforms.has(e.id));
    for (const entry of this.editableItems) {
      const snap = this.initialTransforms.get(entry.id);
      if (snap) {
        entry.object.position.copy(snap.position);
        entry.object.rotation.copy(snap.rotation);
        entry.object.scale.copy(snap.scale);
      }
      // Restore removed initial items back into staticGroup
      if (!entry.object.parent) {
        this.furniture.staticGroup.add(entry.object);
      }
    }
    // Also ensure any removed initial removable item is re-registered
    for (const orig of this.furniture.editableItems) {
      if (!this.editableItems.some((e) => e.id === orig.id)) {
        const snap = this.initialTransforms.get(orig.id);
        if (snap) {
          orig.object.position.copy(snap.position);
          orig.object.rotation.copy(snap.rotation);
          orig.object.scale.copy(snap.scale);
        }
        if (!orig.object.parent) {
          this.furniture.staticGroup.add(orig.object);
        }
        this.editableItems.push(orig);
      }
    }

    this.selectedEditableId = null;
    this.syncTransformGizmoVisibility();
    this.emitEditableList();
    this.emitSelection();
    this.requestRender();
  }

  public setShowerDoorOpen(open: boolean): void {
    if (!this.showerDoorPivot) return;
    this.showerDoorOpen = open;
    // Negative Y rotation swings the GLB door leaf (+X from hinge at x=-0.42) outward (+Z into bathroom)
    this.showerDoorTargetAngle = open ? -1.18 : 0;
    this.onShowerDoorChangeCb?.(open);
    if (this.isSoftwareGl) {
      this.showerDoorPivot.rotation.y = this.showerDoorTargetAngle;
    }
    this.lastTickTime = performance.now();
    this.requestRender();
  }

  public toggleShowerDoor(): void {
    this.setShowerDoorOpen(!this.showerDoorOpen);
  }

  /** Read-only snapshot of the live interactive viewport camera for the render abstraction layer. */
  public getCameraSnapshot(): CameraSnapshot {
    return {
      preset: this.activePreset,
      position: [
        Number(this.camera.position.x.toFixed(3)),
        Number(this.camera.position.y.toFixed(3)),
        Number(this.camera.position.z.toFixed(3)),
      ],
      target: [
        Number(this.controls.target.x.toFixed(3)),
        Number(this.controls.target.y.toFixed(3)),
        Number(this.controls.target.z.toFixed(3)),
      ],
      fovDeg: Number(this.camera.fov.toFixed(1)),
    };
  }

  /** Read-only snapshot of editable furniture/decor transforms so exported GLB stays synchronized. */
  public getTransformDeltas(): SceneTransformDelta[] {
    return this.editableItems.map((entry) => ({
      id: entry.id,
      label: entry.label,
      exportRole: String(entry.object.userData?.exportRole || entry.object.name || 'Editable_Item'),
      position: [
        Number(entry.object.position.x.toFixed(3)),
        Number(entry.object.position.y.toFixed(3)),
        Number(entry.object.position.z.toFixed(3)),
      ],
      rotationEulerRad: [
        Number(entry.object.rotation.x.toFixed(4)),
        Number(entry.object.rotation.y.toFixed(4)),
        Number(entry.object.rotation.z.toFixed(4)),
      ],
      scale: [
        Number(entry.object.scale.x.toFixed(3)),
        Number(entry.object.scale.y.toFixed(3)),
        Number(entry.object.scale.z.toFixed(3)),
      ],
      removable: entry.removable,
      isAdded: entry.id.startsWith('added-'),
    }));
  }

  /** Exports the current live scene state (including swaps & layout edits) to a binary GLB Blob. */
  public async exportSyncedGlb(
    revisionId: string,
  ): Promise<{ blob: Blob; ref: SyncedGlbReference }> {
    const roots: THREE.Object3D[] = [this.floorPlan.root, this.furniture.staticGroup, this.addedItemsGroup];
    if (this.kitchenResult) roots.push(this.kitchenResult.group);
    if (this.showerEnclosureRoot) roots.push(this.showerEnclosureRoot);
    return exportLiveSceneToGlb(roots, revisionId);
  }

  /** Read-only source snapshot for the decoupled WebGPUPathTracer final render mode. */
  public getPathTracerExportData(ceilingVisibleOverride?: boolean): PathTracerSourceData {
    const prevCeiling = this.floorPlan.ceilingGroup.visible;
    const prevVista = this.floorPlan.exteriorVistaGroup.visible;
    if (typeof ceilingVisibleOverride === 'boolean') {
      this.floorPlan.ceilingGroup.visible = ceilingVisibleOverride;
      this.floorPlan.exteriorVistaGroup.visible = ceilingVisibleOverride;
    }

    const roots: THREE.Object3D[] = [
      this.floorPlan.root,
      this.furniture.staticGroup,
      this.addedItemsGroup,
    ];
    if (this.kitchenResult) roots.push(this.kitchenResult.group);
    if (this.showerEnclosureRoot) roots.push(this.showerEnclosureRoot);

    // Ensure world matrices reflect latest edits before cloning
    for (const r of roots) r.updateMatrixWorld(true);

    const lights: THREE.Light[] = [
      this.keyLight,
      this.rimLight,
      ...this.interiorPoints,
      ...this.accentPoints,
      ...this.areaLights,
    ];

    const data: PathTracerSourceData = {
      roots,
      lights,
      camera: this.camera,
      target: this.controls.target.clone(),
      hdriUrl: '/env/interior_day.hdr',
      exposure: this.renderer.toneMappingExposure,
    };

    if (typeof ceilingVisibleOverride === 'boolean') {
      // Restore after caller's synchronous clone if needed; caller reads immediately
      queueMicrotask(() => {
        if (!this.disposed) {
          this.floorPlan.ceilingGroup.visible = prevCeiling;
          this.floorPlan.exteriorVistaGroup.visible = prevVista;
        }
      });
    }

    return data;
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.onContextLostCb?.();
  };

  private handleContextRestored = (): void => {
    this.onContextRestoredCb?.();
    this.requestRender();
  };

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.requestRender();
  }

  private rebuildKitchen(): void {
    const token = ++this.kitchenBuildToken;
    if (this.kitchenResult) {
      this.scene.remove(this.kitchenResult.group);
      disposeObject(this.kitchenResult.group);
      this.kitchenResult = null;
    }
    const c = this.config;
    const result = buildKitchen(
      this.textures,
      c.cabinetStyle,
      c.kitchenLayout,
      c.cabinetColor,
      c.countertop,
      c.faucetStyle,
      c.faucetFinish,
    );
    this.kitchenResult = result;
    this.scene.add(result.group);
    void this.populateKitchenRealAssets(result, token);
  }

  private rebuildSofa(): void {
    const token = ++this.sofaBuildToken;
    const style = this.config.sofaStyle;
    const color = this.config.sofaColor;

    let key: RealModelKey;
    let targetWidth: number;
    let tintHex: string | undefined = getSofaTintHex(color);

    if (style === 'chesterfield') {
      key = 'sofaChesterfield';
      targetWidth = 2.28;
      tintHex = color === 'cognac-leather' || color === 'warm-linen' ? undefined : tintHex;
    } else if (style === 'neoclassical') {
      key = 'sofaClassic';
      targetWidth = 2.20;
    } else {
      key = 'sofaModern';
      targetWidth = 2.28;
    }

    void this.assets
      .instantiate(key, {
        targetWidth,
        tintHex,
        tintPredicate: isUpholsteryMaterial,
        envMapIntensity: 1.0,
      })
      .then((realSofa) => {
        if (this.disposed || token !== this.sofaBuildToken) return;
        if (this.activeSofa) {
          this.furniture.sofaContainer.remove(this.activeSofa);
          disposeObject(this.activeSofa);
          this.activeSofa = null;
        }
        const nextSofa = realSofa ?? buildSofa(this.textures, style, color);
        this.activeSofa = nextSofa;
        this.furniture.sofaContainer.add(nextSofa);
        if (this.selectedEditableId === 'sofa') {
          this.selectionHelper.setFromObject(this.furniture.sofaContainer);
        }
        this.loadFlags.sofa = true;
        this.requestRender();
      });
  }

  private rebuildBathFaucet(): void {
    while (this.furniture.bathFaucetMount.children.length > 0) {
      const child = this.furniture.bathFaucetMount.children[0];
      this.furniture.bathFaucetMount.remove(child);
      disposeObject(child);
    }
    this.furniture.bathFaucetMount.add(
      buildFaucet(this.config.faucetStyle, this.config.faucetFinish, 0.78),
    );
  }

  private applyFloorFinish(): void {
    const tex = this.textures.createFloor(this.config.floorFinish);
    for (const mat of this.floorPlan.floorMaterials) {
      mat.map = tex.map;
      mat.normalMap = tex.normalMap ?? null;
      mat.normalScale.set(
        this.config.floorFinish === 'calacatta-tile' ? 0.35 : 0.72,
        this.config.floorFinish === 'calacatta-tile' ? 0.35 : 0.72,
      );
      mat.roughnessMap = tex.roughnessMap ?? null;
      mat.bumpMap = tex.bumpMap ?? null;
      mat.roughness =
        this.config.floorFinish === 'calacatta-tile'
          ? 0.62
          : this.config.floorFinish === 'microcement'
            ? 0.92
            : 0.88;
      mat.needsUpdate = true;
    }
  }

  private applyWallColor(): void {
    const hex = getWallHex(this.config.wallColor);
    for (const mat of this.floorPlan.wallMaterials) {
      mat.color.set(hex);
    }
  }

  private applyLightingMood(mood: LightingMoodId): void {
    if (mood === 'daylight') {
      this.scene.background = new THREE.Color('#c9c1b6');
      (this.scene.fog as THREE.Fog).color.set('#c9c1b6');
      this.scene.environmentIntensity = 0.56;
      this.keyLight.color.set('#fff1d6');
      this.keyLight.intensity = 2.25;
      this.keyLight.position.set(-11.5, 10.2, 7.2);
      this.fillLight.color.set('#f2efe8');
      this.fillLight.groundColor.set('#806f5b');
      this.fillLight.intensity = 0.22;
      this.rimLight.color.set('#e4e7ec');
      this.rimLight.intensity = 0.34;
      this.renderer.toneMappingExposure = 0.78;
      this.interiorPoints.forEach((p, idx) => (p.intensity = idx === 1 ? 0.45 : 0.22));
      this.accentPoints.forEach((p, idx) => (p.intensity = idx === 0 ? 0.95 : idx === 1 ? 0.75 : 0.45));
      this.areaLights.forEach((a, idx) => (a.intensity = idx === 0 ? 1.35 : 0.88));
      this.floorPlan.downlightBulbs.forEach((m) => (m.emissiveIntensity = 0.42));
      this.furniture.lampBulbs.forEach((m) => (m.emissiveIntensity = 1.25));
      this.kitchenResult?.underCabLights.forEach((m) => (m.emissiveIntensity = 1.0));
    } else if (mood === 'golden') {
      this.scene.background = new THREE.Color('#d2b090');
      (this.scene.fog as THREE.Fog).color.set('#d2b090');
      this.scene.environmentIntensity = 0.46;
      this.keyLight.color.set('#ffbe78');
      this.keyLight.intensity = 2.55;
      this.keyLight.position.set(-13.8, 5.2, 8.8);
      this.fillLight.color.set('#efe0cc');
      this.fillLight.groundColor.set('#5e4934');
      this.fillLight.intensity = 0.20;
      this.rimLight.color.set('#ebe7df');
      this.rimLight.intensity = 0.24;
      this.renderer.toneMappingExposure = 0.82;
      this.interiorPoints.forEach((p, idx) => (p.intensity = idx === 1 ? 1.35 : 0.82));
      this.accentPoints.forEach((p) => (p.intensity = 1.65));
      this.areaLights.forEach((a) => (a.intensity = 1.15));
      this.floorPlan.downlightBulbs.forEach((m) => (m.emissiveIntensity = 1.05));
      this.furniture.lampBulbs.forEach((m) => (m.emissiveIntensity = 1.85));
      this.kitchenResult?.underCabLights.forEach((m) => (m.emissiveIntensity = 1.6));
    } else {
      // Cozy evening architectural mood
      this.scene.background = new THREE.Color('#141820');
      (this.scene.fog as THREE.Fog).color.set('#141820');
      this.scene.environmentIntensity = 0.30;
      this.keyLight.color.set('#7390bd');
      this.keyLight.intensity = 0.42;
      this.keyLight.position.set(-8.5, 11.5, 8.5);
      this.fillLight.color.set('#2c384d');
      this.fillLight.groundColor.set('#2d2219');
      this.fillLight.intensity = 0.14;
      this.rimLight.intensity = 0.20;
      this.renderer.toneMappingExposure = 1.04;
      this.interiorPoints.forEach((p, idx) => (p.intensity = idx === 1 ? 4.1 : 2.7));
      this.accentPoints.forEach((p, idx) => (p.intensity = idx === 0 ? 3.0 : 2.3));
      this.areaLights.forEach((a) => (a.intensity = 0.28));
      this.floorPlan.downlightBulbs.forEach((m) => (m.emissiveIntensity = 2.0));
      this.furniture.lampBulbs.forEach((m) => (m.emissiveIntensity = 2.5));
      this.kitchenResult?.underCabLights.forEach((m) => (m.emissiveIntensity = 2.4));
    }
  }

  private applyOverlayFlags(): void {
    this.floorPlan.ceilingGroup.visible = this.config.ceilingVisible;
    // Show exterior sky/terrace vista planes ONLY when inside (ceiling visible) so dollhouse overview stays clean!
    this.floorPlan.exteriorVistaGroup.visible = this.config.ceilingVisible;
    this.floorPlan.dimensionsGroup.visible = this.config.showDimensions;
    // Show floating room names in overview/top-down modes when ceiling is hidden
    this.floorPlan.labelsGroup.visible = !this.config.ceilingVisible && this.config.showDimensions;
  }

  public setConfig(next: DesignConfig): void {
    const prev = this.config;
    this.config = { ...next };

    const kitchenChanged =
      prev.cabinetStyle !== next.cabinetStyle ||
      prev.kitchenLayout !== next.kitchenLayout ||
      prev.cabinetColor !== next.cabinetColor ||
      prev.countertop !== next.countertop ||
      prev.faucetStyle !== next.faucetStyle ||
      prev.faucetFinish !== next.faucetFinish;

    if (kitchenChanged) {
      this.rebuildKitchen();
      if (this.activePreset === 'sink' && prev.kitchenLayout !== next.kitchenLayout) {
        this.setCameraPreset('sink');
      }
    }

    if (prev.faucetStyle !== next.faucetStyle || prev.faucetFinish !== next.faucetFinish) {
      this.rebuildBathFaucet();
    }

    if (prev.sofaStyle !== next.sofaStyle || prev.sofaColor !== next.sofaColor) {
      this.rebuildSofa();
    }

    if (prev.floorFinish !== next.floorFinish) {
      this.applyFloorFinish();
    }

    if (prev.wallColor !== next.wallColor) {
      this.applyWallColor();
    }

    if (prev.lightingMood !== next.lightingMood || kitchenChanged) {
      this.applyLightingMood(next.lightingMood);
    }

    this.applyOverlayFlags();
    this.requestRender();
  }

  public setCameraPreset(preset: CameraPresetId): void {
    this.activePreset = preset;
    let pos = new THREE.Vector3();
    let target = new THREE.Vector3();

    switch (preset) {
      case 'overview':
        pos.set(-1.3, 11.4, 12.2);
        target.set(toWorldX(5.6), 0.72, toWorldZ(3.65));
        break;
      case 'topdown':
        pos.set(0.0, 17.8, 0.35);
        target.set(0.0, 0.0, 0.0);
        break;
      case 'living':
        // Editorial wide interior shot framing full sofa, stone/oak table, swivel chair, poufs, console & drapes
        pos.set(toWorldX(3.08), 1.68, toWorldZ(0.26));
        target.set(toWorldX(1.62), 0.68, toWorldZ(3.55));
        break;
      case 'kitchen':
        // Clear architectural shot framing full U-shaped kitchen, pendants, bar stools, brass faucet, range hood & oven tower
        pos.set(toWorldX(5.92), 1.62, toWorldZ(0.96));
        target.set(toWorldX(6.62), 1.08, toWorldZ(4.82));
        break;
      case 'sink':
        if (this.kitchenResult) {
          pos.copy(this.kitchenResult.sinkCamPos);
          target.copy(this.kitchenResult.sinkWorldPos);
        } else {
          pos.set(toWorldX(6.0), 1.38, toWorldZ(4.2));
          target.set(toWorldX(6.6), 1.12, toWorldZ(5.55));
        }
        break;
      case 'bedroom':
        // Fully unobstructed view past door edge framing bed, headboard, pillows, nightstand lamp & curtains
        pos.set(toWorldX(2.58), 1.44, toWorldZ(6.62));
        target.set(toWorldX(1.02), 0.74, toWorldZ(7.32));
        break;
      case 'bathroom':
        pos.set(toWorldX(4.32), 1.24, toWorldZ(2.98));
        target.set(toWorldX(4.02), 0.98, toWorldZ(5.32));
        break;
      case 'hallway':
        pos.set(toWorldX(12.25), 1.55, toWorldZ(0.58));
        target.set(toWorldX(6.2), 1.18, toWorldZ(1.05));
        break;
    }

    if (this.isSoftwareGl) {
      this.camera.position.copy(pos);
      this.controls.target.copy(target);
      this.controls.update();
      this.camGoal = null;
      this.requestRender();
    } else {
      this.camGoal = { pos, target };
      this.lastTickTime = performance.now();
      this.requestRender();
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private requestRender(): void {
    if (this.disposed || this.captureLoopPaused) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.renderDirty = false;

      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - (this.lastTickTime || now)) / 1000));
      this.lastTickTime = now;

      let stillAnimating = false;
      if (this.camGoal) {
        const k = 6.2;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoal.pos.x, k, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoal.pos.y, k, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoal.pos.z, k, dt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoal.target.x, k, dt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoal.target.y, k, dt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoal.target.z, k, dt);

        if (
          this.camera.position.distanceTo(this.camGoal.pos) < 0.025 &&
          this.controls.target.distanceTo(this.camGoal.target) < 0.025
        ) {
          this.camera.position.copy(this.camGoal.pos);
          this.controls.target.copy(this.camGoal.target);
          this.camGoal = null;
        } else {
          stillAnimating = true;
        }
      }

      if (this.showerDoorPivot) {
        const curY = this.showerDoorPivot.rotation.y;
        if (Math.abs(curY - this.showerDoorTargetAngle) > 0.003) {
          this.showerDoorPivot.rotation.y = THREE.MathUtils.damp(
            curY,
            this.showerDoorTargetAngle,
            7.5,
            dt,
          );
          stillAnimating = true;
        } else {
          this.showerDoorPivot.rotation.y = this.showerDoorTargetAngle;
        }
      }

      this.controls.update();
      if (this.selectionHelper.visible) {
        this.selectionHelper.update();
      }
      this.renderer.render(this.scene, this.camera);

      const done = () => {
        this.renderBusy = false;
        if (this.disposed) return;
        if (stillAnimating || this.renderDirty) {
          this.requestRender();
        }
      };

      if (this.isSoftwareGl) {
        this.afterDraw(done);
      } else {
        done();
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.transformControls.detach();
    this.transformControls.dispose();
    this.controls.dispose();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    this.assets.dispose();
    this.ktx2Loader?.dispose();
    this.ktx2Loader = null;
    this.envRenderTarget?.dispose();
    this.envRenderTarget = null;
    this.showerEnclosureRoot = null;
    this.showerDoorPivot = null;
    this.showerDoorHitTargets = [];
    this.selectionHelper.dispose();
    disposeObject(this.scene);
    this.textures.dispose();
    if (this.isCaptureMode) {
      delete (window as unknown as Record<string, unknown>).__archRenderApi;
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
