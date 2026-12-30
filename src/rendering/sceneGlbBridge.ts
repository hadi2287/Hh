import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { SyncedGlbReference } from './types';

function dequantizeGeometry(geom: THREE.BufferGeometry): void {
  const attrs = geom.attributes;
  for (const name of Object.keys(attrs)) {
    const attr = attrs[name];
    if (!attr || !('array' in attr)) continue;
    const arr = attr.array;
    if (arr instanceof Float32Array || arr instanceof Uint16Array || arr instanceof Uint32Array) {
      continue;
    }
    const f32 = new Float32Array(attr.count * attr.itemSize);
    for (let i = 0; i < attr.count; i++) {
      for (let c = 0; c < attr.itemSize; c++) {
        f32[i * attr.itemSize + c] =
          c === 0 ? attr.getX(i) : c === 1 ? attr.getY(i) : c === 2 ? attr.getZ(i) : attr.getW(i);
      }
    }
    geom.setAttribute(name, new THREE.BufferAttribute(f32, attr.itemSize, false));
  }
}

function hasSkipAncestor(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.userData?.exportSkip) return true;
    cur = cur.parent;
  }
  return false;
}

/**
 * Exports a clean standalone binary GLB snapshot from the live scene graph
 * (reflecting current cabinet/sofa/faucet swaps and object transform edits)
 * without mutating the active WebGL scene or touching source asset files.
 */
export async function exportLiveSceneToGlb(
  sourceObjects: THREE.Object3D[],
  revisionId: string,
): Promise<{ blob: Blob; ref: SyncedGlbReference }> {
  const exportRoot = new THREE.Group();
  exportRoot.name = 'Photorealistic_House_Synced';

  for (const src of sourceObjects) {
    const cloned = src.clone(true);
    cloned.updateMatrixWorld(true);
    const toRemove: THREE.Object3D[] = [];
    cloned.traverse((obj) => {
      if (hasSkipAncestor(obj) && obj !== cloned) {
        toRemove.push(obj);
        return;
      }
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        if (mesh.geometry) {
          mesh.geometry = mesh.geometry.clone();
          dequantizeGeometry(mesh.geometry);
        }
        // Preserve UV channel metadata cleanly across materials
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          if (!std) continue;
          if (std.aoMap && std.aoMap.channel !== undefined) {
            std.aoMap.channel = std.aoMap.channel;
          }
        }
      }
    });
    for (const r of toRemove) r.parent?.remove(r);
    exportRoot.add(cloned);
  }

  const exporter = new GLTFExporter();
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      exportRoot,
      (res) => {
        if (res instanceof ArrayBuffer) resolve(res);
        else reject(new Error('GLTFExporter returned JSON instead of binary GLB'));
      },
      (err) => reject(err),
      {
        binary: true,
        onlyVisible: false,
        maxTextureSize: 1024,
        includeCustomExtensions: false,
      },
    );
  });

  // Clean up cloned geometries so no memory leaks
  exportRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      mesh.geometry.dispose();
    }
  });

  const filename = `house_${revisionId}.glb`;
  const blob = new Blob([buffer], { type: 'model/gltf-binary' });
  return {
    blob,
    ref: {
      filename,
      source: 'live-scene-export',
      sizeBytes: blob.size,
      revisionId,
      exportedAtIso: new Date().toISOString(),
    },
  };
}
