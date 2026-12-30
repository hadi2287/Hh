import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { WebGPUPathTracer as WebGPUPathTracerType, SampleCounts } from 'three-gpu-pathtracer/webgpu';
import { probeWebGPUCapability } from './webgpuProbe';

export type RandomSamplerMode = 'sobol' | 'blue-dither';

export interface PathTracerConfig {
  width: number;
  height: number;
  maxSamples: number;
  maxBounces: number;
  maxTransparentBounces: number;
  filterGlossyFactor: number;
  clampDirect: number;
  clampIndirect: number;
  exposure: number;
  sampler: RandomSamplerMode;
  enableOidn: boolean;
  /** Official oidn-weights .tza URL if user wants neural OIDN denoising */
  oidnAuxWeightsUrl: string;
  hdriUrl: string;
}

export interface PathTracerProgressState {
  stage: 'idle' | 'initializing' | 'building' | 'compiling' | 'rendering' | 'denoising' | 'complete' | 'error';
  progress: number | null;
  samples: SampleCounts | null;
  message: string;
  error?: string;
}

export interface PathTracerSourceData {
  roots: THREE.Object3D[];
  lights: THREE.Light[];
  camera: THREE.PerspectiveCamera;
  target: THREE.Vector3;
  hdriUrl: string;
  exposure: number;
}

const SKIP_NAME_REGEX = /DimensionsGroup|LabelsGroup|TransformControls|BoxHelper|Helper/i;

function shouldSkipObject(obj: THREE.Object3D): boolean {
  if (!obj.visible) return true;
  if (SKIP_NAME_REGEX.test(obj.name || '')) return true;
  if (obj.userData?.isHelper || obj.userData?.skipPathTrace) return true;
  return false;
}

/**
 * Ensures materials expose real physical parameters (Roughness, Metalness,
 * Normal Maps, Transmission, IOR, Thickness, Clearcoat) cleanly for WebGPUPathTracer.
 */
function upgradeMaterialForPathTracing(src: THREE.Material): THREE.Material {
  if (src instanceof THREE.MeshPhysicalMaterial) {
    const mat = src.clone();
    const isGlass =
      mat.transmission > 0.05 ||
      (mat.transparent && mat.opacity < 0.85 && /glass|window|shower/i.test(mat.name || ''));
    if (isGlass) {
      mat.transparent = false;
      mat.transmission = Math.max(mat.transmission, 0.94);
      mat.ior = mat.ior > 1.01 ? mat.ior : 1.52;
      mat.roughness = Math.min(mat.roughness, 0.035);
      mat.thickness = mat.thickness > 0 ? mat.thickness : 0.02;
      mat.opacity = 1.0;
    }
    return mat;
  }

  if (src instanceof THREE.MeshStandardMaterial) {
    const isGlass =
      src.transparent && src.opacity < 0.82 && /glass|window|shower/i.test(src.name || '');
    if (isGlass) {
      const phys = new THREE.MeshPhysicalMaterial({
        name: src.name,
        color: src.color.clone(),
        roughness: 0.03,
        metalness: 0.0,
        transmission: 0.94,
        ior: 1.52,
        thickness: 0.02,
        side: THREE.DoubleSide,
      });
      return phys;
    }
    const clone = src.clone();
    clone.roughness = THREE.MathUtils.clamp(clone.roughness, 0.02, 1.0);
    clone.metalness = THREE.MathUtils.clamp(clone.metalness, 0.0, 1.0);
    return clone;
  }

  return src.clone();
}

function buildSyncedSceneGraph(source: PathTracerSourceData): THREE.Scene {
  const ptScene = new THREE.Scene();

  const cloneRecursive = (srcObj: THREE.Object3D): THREE.Object3D | null => {
    if (shouldSkipObject(srcObj)) return null;

    if ((srcObj as THREE.Mesh).isMesh) {
      const srcMesh = srcObj as THREE.Mesh;
      const mat = Array.isArray(srcMesh.material)
        ? srcMesh.material.map(upgradeMaterialForPathTracing)
        : upgradeMaterialForPathTracing(srcMesh.material);
      const mesh = new THREE.Mesh(srcMesh.geometry, mat);
      mesh.name = srcMesh.name;
      srcMesh.updateWorldMatrix(true, false);
      mesh.applyMatrix4(srcMesh.matrixWorld);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      return mesh;
    }

    const group = new THREE.Group();
    group.name = srcObj.name;
    for (const child of srcObj.children) {
      const clonedChild = cloneRecursive(child);
      if (clonedChild) group.add(clonedChild);
    }
    return group.children.length > 0 ? group : null;
  };

  for (const root of source.roots) {
    const cloned = cloneRecursive(root);
    if (cloned) ptScene.add(cloned);
  }

  // Copy real physical lights into the path-traced scene
  for (const l of source.lights) {
    if (!l.visible) continue;
    if (l instanceof THREE.DirectionalLight) {
      const d = new THREE.DirectionalLight(l.color.clone(), l.intensity);
      d.position.copy(l.getWorldPosition(new THREE.Vector3()));
      ptScene.add(d);
    } else if (l instanceof THREE.RectAreaLight) {
      const r = new THREE.RectAreaLight(l.color.clone(), l.intensity, l.width, l.height);
      r.position.copy(l.getWorldPosition(new THREE.Vector3()));
      r.quaternion.copy(l.getWorldQuaternion(new THREE.Quaternion()));
      ptScene.add(r);
    } else if (l instanceof THREE.PointLight) {
      const p = new THREE.PointLight(l.color.clone(), l.intensity, l.distance, l.decay);
      p.position.copy(l.getWorldPosition(new THREE.Vector3()));
      ptScene.add(p);
    }
  }

  return ptScene;
}

/**
 * Isolated WebGPUPathTracer final-render runner using `three/webgpu` and
 * `three-gpu-pathtracer/webgpu` (zero mixing with the live WebGLRenderer editor).
 */
export class WebGPUPathTracerRunner {
  private container: HTMLElement;
  private renderer: InstanceType<typeof import('three/webgpu').WebGPURenderer> | null = null;
  private pathTracer: WebGPUPathTracerType | null = null;
  private ptScene: THREE.Scene | null = null;
  private ptCamera: THREE.PerspectiveCamera | null = null;
  private hdrTexture: THREE.DataTexture | null = null;
  private rafId = 0;
  private running = false;
  private disposed = false;
  private onProgress: (state: PathTracerProgressState) => void;
  private config: PathTracerConfig;

  constructor(
    container: HTMLElement,
    initialConfig: PathTracerConfig,
    onProgress: (state: PathTracerProgressState) => void,
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.onProgress = onProgress;
  }

  public async initializeAndLoad(source: PathTracerSourceData): Promise<boolean> {
    this.onProgress({
      stage: 'initializing',
      progress: null,
      samples: null,
      message: 'در حال بررسی سخت‌افزار GPU و سازگاری WebGPU...',
    });

    const cap = await probeWebGPUCapability();
    if (!cap.readyForPathTracing) {
      this.onProgress({
        stage: 'error',
        progress: null,
        samples: null,
        message: 'موتور WebGPUPathTracer روی این محیط آماده نیست.',
        error: cap.reason,
      });
      return false;
    }

    try {
      const THREE_WEBGPU = await import('three/webgpu');
      const PT_MOD = await import('three-gpu-pathtracer/webgpu');

      const renderer = new THREE_WEBGPU.WebGPURenderer({
        antialias: true,
      });
      renderer.setPixelRatio(1);
      renderer.setSize(this.config.width, this.config.height, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.objectFit = 'contain';
      renderer.toneMapping = THREE_WEBGPU.ACESFilmicToneMapping;
      renderer.toneMappingExposure = this.config.exposure;
      await renderer.init();

      if (this.disposed) {
        renderer.dispose();
        return false;
      }

      this.container.innerHTML = '';
      this.container.appendChild(renderer.domElement);
      this.renderer = renderer;

      const pathTracer = new PT_MOD.WebGPUPathTracer(renderer);
      this.applyTracerSettings(pathTracer, PT_MOD);

      pathTracer.addEventListener('progress', (ev) => {
        if (this.disposed) return;
        this.onProgress({
          stage: ev.stage,
          progress: ev.progress,
          samples: ev.samples ?? null,
          message:
            ev.stage === 'building'
              ? 'در حال ساخت ساختار شتاب‌دهی BVH...'
              : ev.stage === 'compiling'
                ? 'در حال کامپایل شیدرهای Compute WebGPU...'
                : ev.stage === 'denoising'
                  ? 'در حال حذف نویز با OIDN...'
                  : 'در حال رندر تدریجی Path Tracing...',
        });
      });

      pathTracer.addEventListener('complete', () => {
        if (this.disposed) return;
        this.running = false;
        this.onProgress({
          stage: 'complete',
          progress: 1,
          samples: null,
          message: 'رندر تدریجی Path Tracing تکمیل شد.',
        });
      });

      if (this.config.enableOidn && this.config.oidnAuxWeightsUrl.trim()) {
        try {
          const pkgName = 'oidn-webgpu';
          const oidnMod = (await import(/* @vite-ignore */ pkgName)) as {
            initUNetFromURL?: (url: string, opts?: unknown) => unknown;
          };
          if (typeof oidnMod.initUNetFromURL === 'function') {
            const denoiser = new PT_MOD.OIDNDenoiser({
              initUNetFromURL: oidnMod.initUNetFromURL,
              auxWeightsUrl: this.config.oidnAuxWeightsUrl.trim(),
              useAuxiliaryBuffers: true,
            });
            pathTracer.setDenoiser(denoiser);
          } else {
            throw new Error('بسته oidn-webgpu نصب نیست یا تابع initUNetFromURL یافت نشد.');
          }
        } catch (err) {
          this.onProgress({
            stage: 'error',
            progress: null,
            samples: null,
            message: 'بارگذاری واقعی OIDN Denoiser ناموفق بود.',
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      this.pathTracer = pathTracer;
      await this.syncFullScene(source);
      return true;
    } catch (err) {
      this.onProgress({
        stage: 'error',
        progress: null,
        samples: null,
        message: 'راه‌اندازی WebGPUPathTracer ناموفق بود.',
        error: err instanceof Error ? err.message : String(err),
      });
      return false;
    }
  }

  private applyTracerSettings(
    pathTracer: WebGPUPathTracerType,
    PT_MOD: typeof import('three-gpu-pathtracer/webgpu'),
  ): void {
    pathTracer.maxSamples = this.config.maxSamples;
    pathTracer.maxBounces = this.config.maxBounces;
    pathTracer.maxTransparentBounces = this.config.maxTransparentBounces;
    pathTracer.filterGlossyFactor = this.config.filterGlossyFactor;
    pathTracer.clampDirect = this.config.clampDirect;
    pathTracer.clampIndirect = this.config.clampIndirect;
    pathTracer.multipleImportanceSampling = true;
    pathTracer.transmissiveBackground = PT_MOD.TRANSMISSIVE_BACKGROUND_ENVIRONMENT;
    pathTracer.setRandom(
      this.config.sampler === 'blue-dither' ? PT_MOD.RANDOM_BLUE_DITHER : PT_MOD.RANDOM_SOBOL,
    );
    pathTracer.synchronizeRenderSize = false;
    pathTracer.setSize(this.config.width, this.config.height);
  }

  public async updateConfig(next: PathTracerConfig): Promise<void> {
    const sizeChanged = next.width !== this.config.width || next.height !== this.config.height;
    this.config = { ...next };
    if (!this.renderer || !this.pathTracer) return;

    const PT_MOD = await import('three-gpu-pathtracer/webgpu');
    this.renderer.toneMappingExposure = next.exposure;
    if (sizeChanged) {
      this.renderer.setSize(next.width, next.height, false);
    }
    this.applyTracerSettings(this.pathTracer, PT_MOD);
    this.pathTracer.reset();
    this.startLoop();
  }

  public async syncFullScene(source: PathTracerSourceData): Promise<void> {
    if (!this.pathTracer || !this.renderer) return;

    this.onProgress({
      stage: 'building',
      progress: null,
      samples: null,
      message: 'در حال همگام‌سازی مدل ساختمان، GLBها، متریال PBR، HDRI و ساخت BVH...',
    });

    const ptScene = buildSyncedSceneGraph(source);

    // Load real equirectangular HDRI for physically accurate importance-sampled IBL
    const hdrUrl = this.config.hdriUrl || source.hdriUrl;
    if (!this.hdrTexture || this.hdrTexture.userData?.srcUrl !== hdrUrl) {
      const hdrLoader = new HDRLoader();
      const loaded = await hdrLoader.loadAsync(hdrUrl);
      loaded.mapping = THREE.EquirectangularReflectionMapping;
      loaded.userData.srcUrl = hdrUrl;
      this.hdrTexture?.dispose();
      this.hdrTexture = loaded;
    }
    ptScene.environment = this.hdrTexture;
    ptScene.background = this.hdrTexture;

    const ptCamera = new THREE.PerspectiveCamera(
      source.camera.fov,
      this.config.width / this.config.height,
      0.08,
      100,
    );
    ptCamera.position.copy(source.camera.position);
    ptCamera.lookAt(source.target);
    ptCamera.updateProjectionMatrix();

    this.ptScene = ptScene;
    this.ptCamera = ptCamera;

    await this.pathTracer.setScene(ptScene, ptCamera);
    this.pathTracer.updateEnvironment();
    this.pathTracer.updateLights();
    this.pathTracer.reset();
    this.startLoop();
  }

  public setCameraPose(pos: [number, number, number], target: [number, number, number], fovDeg: number): void {
    if (!this.ptCamera || !this.pathTracer) return;
    this.ptCamera.position.set(pos[0], pos[1], pos[2]);
    this.ptCamera.fov = fovDeg;
    this.ptCamera.aspect = this.config.width / this.config.height;
    this.ptCamera.lookAt(target[0], target[1], target[2]);
    this.ptCamera.updateProjectionMatrix();
    this.pathTracer.updateCamera();
    this.pathTracer.reset();
    this.startLoop();
  }

  public refreshMaterialsAndLights(): void {
    if (!this.pathTracer) return;
    this.pathTracer.updateMaterials();
    this.pathTracer.updateLights();
    this.pathTracer.reset();
    this.startLoop();
  }

  public startLoop(): void {
    if (!this.pathTracer || this.disposed) return;
    this.running = true;
    this.pathTracer.pause = false;
    if (this.rafId) return;

    const tick = async () => {
      if (this.disposed || !this.running || !this.pathTracer) {
        this.rafId = 0;
        return;
      }
      this.pathTracer.renderSample();
      if (this.pathTracer.complete) {
        const samples = await this.pathTracer.getSampleCountsAsync().catch(() => null);
        this.running = false;
        this.rafId = 0;
        this.onProgress({
          stage: 'complete',
          progress: 1,
          samples,
          message: 'رندر تدریجی Path Tracing تکمیل شد.',
        });
        return;
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public pause(): void {
    this.running = false;
    if (this.pathTracer) {
      this.pathTracer.pause = true;
    }
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  public reset(): void {
    if (!this.pathTracer) return;
    this.pathTracer.reset();
    this.startLoop();
  }

  public exportPngDataUrl(): string | null {
    if (!this.renderer?.domElement) return null;
    if (this.pathTracer) {
      this.pathTracer.renderTo(null);
    }
    return this.renderer.domElement.toDataURL('image/png');
  }

  public dispose(): void {
    this.disposed = true;
    this.pause();
    this.pathTracer?.dispose();
    this.pathTracer = null;
    if (this.ptScene) {
      this.ptScene.traverse((child) => {
        const m = child as THREE.Mesh;
        if (m.isMesh && m.material) {
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      this.ptScene = null;
    }
    this.hdrTexture?.dispose();
    this.hdrTexture = null;
    this.renderer?.dispose();
    this.renderer = null;
  }
}
