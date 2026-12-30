import type { CameraPresetId } from '../types/design';

export type Vec3Tuple = [number, number, number];

export interface CameraSnapshot {
  preset: CameraPresetId;
  position: Vec3Tuple;
  target: Vec3Tuple;
  fovDeg: number;
}

export interface SceneTransformDelta {
  id: string;
  label: string;
  exportRole: string;
  position: Vec3Tuple;
  rotationEulerRad: Vec3Tuple;
  scale: Vec3Tuple;
  removable: boolean;
  isAdded: boolean;
}

export interface SyncedGlbReference {
  filename: string;
  source: 'live-scene-export' | 'exported-bundle';
  sizeBytes?: number;
  sha256?: string;
  revisionId: string;
  exportedAtIso: string;
}
