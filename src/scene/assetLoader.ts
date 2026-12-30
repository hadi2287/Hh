import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const REAL_MODELS = {
  sofaModern: '/models/sofa_modern.glb',
  sofaChesterfield: '/models/sofa_chesterfield/sofa_02_1k.gltf',
  sofaClassic: '/models/sofa_classic/Sofa_01_1k.gltf',
  loungeSwivel: '/models/lounge_swivel/mid_century_lounge_chair_1k.gltf',
  armchairLeather: '/models/armchair_leather/modern_arm_chair_01_1k.gltf',
  sheenChair: '/models/sheen_chair.glb',
  ottomanLeather: '/models/ottoman_leather/Ottoman_01_1k.gltf',
  coffeeTable: '/models/coffee_table/modern_coffee_table_01_1k.gltf',
  tvConsole: '/models/tv_console/modern_wooden_cabinet_1k.gltf',
  sideTable: '/models/side_table/side_table_01_1k.gltf',
  plant01: '/models/potted_plant_01/potted_plant_01_1k.gltf',
  plant02: '/models/potted_plant_02/potted_plant_02_1k.gltf',
  brassVase: '/models/brass_vase/brass_vase_01_1k.gltf',
  ceramicVase: '/models/ceramic_vase/ceramic_vase_01_1k.gltf',
  glassVaseFlowers: '/models/glass_vase_flowers.glb',
  pendantLamp: '/models/pendant_lamp/modern_ceiling_lamp_01_1k.gltf',
  barStool: '/models/bar_stool/bar_chair_round_01_1k.gltf',
  teaSet: '/models/tea_set/tea_set_01_1k.gltf',
  pictureFrame02: '/models/hanging_picture_frame_02/hanging_picture_frame_02_1k.gltf',
  booksSet01: '/models/book_encyclopedia_set_01/book_encyclopedia_set_01_1k.gltf',
  brassCandleholders: '/models/brass_candleholders/brass_candleholders_1k.gltf',
  woodenPlate: '/models/carved_wooden_plate/carved_wooden_plate_1k.gltf',
  brassPot: '/models/brass_pot_01/brass_pot_01_1k.gltf',
  ceramicVase02: '/models/ceramic_vase_02/ceramic_vase_02_1k.gltf',
  woodenBowl: '/models/wooden_bowl_01/wooden_bowl_01_1k.gltf',
  foodApple: '/models/food_apple_01/food_apple_01_1k.gltf',
  foodPear: '/models/food_pears_asian_01/food_pears_asian_01_1k.gltf',
  cuttingBoard: '/models/wooden_cutting_board/wooden_cutting_board_1k.gltf',
  calatheaPlant: '/models/calathea_orbifolia_01/calathea_orbifolia_01_1k.gltf',
  wallClock: '/models/wall_clock/wall_clock_1k.gltf',
  wineBottles: '/models/wine_bottles_01/wine_bottles_01_1k.gltf',
} as const;

export type RealModelKey = keyof typeof REAL_MODELS;

export interface NormalizeOptions {
  /** Target real-world height in meters (uniform scale). */
  targetHeight?: number;
  /** Target real-world max horizontal footprint (width or depth) in meters. */
  targetWidth?: number;
  /** Align bottom to y=0 (default true). */
  groundToFloor?: boolean;
  /** Center horizontally on X/Z (default true). */
  centerXZ?: boolean;
  /** Hang top to y=0 (for ceiling pendants). */
  alignTopToZero?: boolean;
  /** Optional upholstery tint hex applied carefully preserving real normal/roughness/sheen maps. */
  tintHex?: string;
  /** Optional material filter so tint applies only to upholstery (not wood/metal legs). */
  tintPredicate?: (matName: string, meshName: string) => boolean;
  /** Override environment map intensity on loaded PBR materials. */
  envMapIntensity?: number;
}

export class RealAssetLibrary {
  private readonly loader: GLTFLoader;
  private readonly maxAnisotropy: number;
  private readonly cache = new Map<RealModelKey, THREE.Group>();
  private readonly inflight = new Map<RealModelKey, Promise<THREE.Group | null>>();

  constructor(ktx2Loader: KTX2Loader | null, maxAnisotropy: number) {
    this.loader = new GLTFLoader();
    if (ktx2Loader) {
      this.loader.setKTX2Loader(ktx2Loader);
    }
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.maxAnisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  }

  public async load(key: RealModelKey): Promise<THREE.Group | null> {
    const cached = this.cache.get(key);
    if (cached) return cached;

    const existing = this.inflight.get(key);
    if (existing) return existing;

    const url = REAL_MODELS[key];
    const promise = new Promise<THREE.Group | null>((resolve) => {
      this.loader.load(
        url,
        (gltf) => {
          const root = gltf.scene;
          // Boost texture filtering anisotropy across all loaded PBR maps for sharp oblique grazing quality
          root.traverse((child) => {
            const mesh = child as THREE.Mesh;
            if (!mesh.isMesh) return;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              const std = mat as THREE.MeshStandardMaterial;
              for (const map of [
                std.map,
                std.normalMap,
                std.roughnessMap,
                std.metalnessMap,
                std.aoMap,
              ]) {
                if (map) {
                  map.anisotropy = this.maxAnisotropy;
                  map.needsUpdate = true;
                }
              }
            }
          });
          this.cache.set(key, root);
          this.inflight.delete(key);
          resolve(root);
        },
        undefined,
        (err) => {
          console.error(`Failed to load real asset ${key} (${url}):`, err);
          this.inflight.delete(key);
          resolve(null);
        },
      );
    });

    this.inflight.set(key, promise);
    return promise;
  }

  /**
   * Instantiates an independent clone of a real GLB/GLTF asset with accurate real-world
   * dimensions, grounding, shadows, and cloned materials when tinting is requested.
   */
  public async instantiate(key: RealModelKey, opts: NormalizeOptions = {}): Promise<THREE.Group | null> {
    const source = await this.load(key);
    if (!source) return null;

    const clone = source.clone(true);
    const wrapper = new THREE.Group();
    wrapper.name = `real_asset_${key}`;

    // Deep-clone materials only when tinting or customizing so originals stay pristine
    const needsMatClone = Boolean(opts.tintHex) || opts.envMapIntensity !== undefined;
    clone.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;

      const isGlass =
        mesh.name.toLowerCase().includes('glass') ||
        (mesh.material instanceof THREE.MeshPhysicalMaterial && mesh.material.transmission > 0);
      mesh.castShadow = !isGlass;
      mesh.receiveShadow = true;

      if (needsMatClone) {
        const cloneMat = (m: THREE.Material): THREE.Material => {
          const cm = m.clone();
          const std = cm as THREE.MeshStandardMaterial;
          if (opts.envMapIntensity !== undefined && 'envMapIntensity' in std) {
            std.envMapIntensity = opts.envMapIntensity;
          }
          if (opts.tintHex && 'color' in std && std.color) {
            const allow = opts.tintPredicate
              ? opts.tintPredicate(cm.name || '', mesh.name || '')
              : true;
            if (allow) {
              // Preserve realistic texture detail while shifting upholstery tone toward target color
              const targetCol = new THREE.Color(opts.tintHex);
              if (std.map) {
                // Blend albedo subtly toward target color (avoiding crushing dark/cream fabrics)
                const white = new THREE.Color('#ffffff');
                std.color.copy(white).lerp(targetCol, 0.72);
                const phys = cm as THREE.MeshPhysicalMaterial;
                if ('sheenColor' in phys && phys.sheenColor) {
                  phys.sheenColor.copy(targetCol).lerp(white, 0.25);
                }
              } else {
                const white = new THREE.Color('#ffffff');
                std.color.copy(targetCol);
                const phys = cm as THREE.MeshPhysicalMaterial;
                // Override source GLB fabric sheen/specular colors (e.g. navy-blue KHR_materials_sheen/specular)
                if ('sheenColor' in phys && phys.sheenColor) {
                  phys.sheenColor.copy(targetCol).lerp(white, 0.28);
                }
                if ('sheen' in phys && phys.sheen > 0) {
                  phys.sheen = Math.min(phys.sheen, 0.72);
                  phys.sheenRoughness = Math.max(phys.sheenRoughness, 0.78);
                }
                if ('specularColor' in phys && phys.specularColor) {
                  phys.specularColor.set('#ffffff');
                }
                if ('specularIntensity' in phys) {
                  phys.specularIntensity = Math.min(phys.specularIntensity, 0.22);
                }
                std.roughness = Math.max(std.roughness, 0.86);
              }
            }
          }
          cm.needsUpdate = true;
          return cm;
        };
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map(cloneMat)
          : cloneMat(mesh.material);
      }
    });

    // Compute unscaled bounding box
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let scale = 1;
    if (opts.targetHeight && size.y > 0.001) {
      scale = opts.targetHeight / size.y;
    } else if (opts.targetWidth && Math.max(size.x, size.z) > 0.001) {
      scale = opts.targetWidth / Math.max(size.x, size.z);
    }
    clone.scale.setScalar(scale);

    // Recompute grounded bounds after scaling
    clone.updateMatrixWorld(true);
    const scaledBox = new THREE.Box3().setFromObject(clone);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);

    if (opts.centerXZ !== false) {
      clone.position.x -= scaledCenter.x;
      clone.position.z -= scaledCenter.z;
    }
    if (opts.alignTopToZero) {
      clone.position.y -= scaledBox.max.y;
    } else if (opts.groundToFloor !== false) {
      clone.position.y -= scaledBox.min.y;
    }

    wrapper.add(clone);
    return wrapper;
  }

  public dispose(): void {
    this.cache.forEach((group) => {
      group.traverse((child) => {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const m of mats) m.dispose();
      });
    });
    this.cache.clear();
    this.inflight.clear();
  }
}
