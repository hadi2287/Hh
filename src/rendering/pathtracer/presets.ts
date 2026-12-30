import { toWorldX, toWorldZ } from '../../types/design';

export type PathTracerViewId = 'current' | 'living' | 'bathroom' | 'kitchen';

export interface PathTracerCameraPreset {
  id: PathTracerViewId;
  label: string;
  description: string;
  position: [number, number, number];
  target: [number, number, number];
  fovDeg: number;
  ceilingVisible: boolean;
}

export const PATHTRACER_PRESETS: PathTracerCameraPreset[] = [
  {
    id: 'current',
    label: 'دوربین فعلی',
    description: 'دقیقاً مطابق زاویه دید فعلی نمایشگر زنده Three.js',
    position: [toWorldX(3.16), 1.56, toWorldZ(0.32)],
    target: [toWorldX(1.54), 0.72, toWorldZ(3.48)],
    fovDeg: 46,
    ceilingVisible: true,
  },
  {
    id: 'living',
    label: 'پذیرایی (تست ۱)',
    description: 'مبل منحنی، میز جلو مبلی، صندلی‌های چرم، پرده‌ها و نور پنجره',
    position: [toWorldX(3.16), 1.56, toWorldZ(0.32)],
    target: [toWorldX(1.54), 0.72, toWorldZ(3.48)],
    fovDeg: 46,
    ceilingVisible: true,
  },
  {
    id: 'bathroom',
    label: 'سرویس بهداشتی (تست ۲)',
    description: 'کابین دوش اصلی شیشه‌ای GLB با شکست نور IOR و شیرآلات برنجی',
    position: [toWorldX(4.34), 1.28, toWorldZ(3.04)],
    target: [toWorldX(3.96), 1.0, toWorldZ(5.46)],
    fovDeg: 54,
    ceilingVisible: true,
  },
  {
    id: 'kitchen',
    label: 'آشپزخانه (تست ۳)',
    description: 'کابینت‌های مات و براق، سنگ مرمر، شیرآلات و نورپردازی داخلی',
    position: [toWorldX(5.32), 1.72, toWorldZ(1.08)],
    target: [toWorldX(6.95), 1.08, toWorldZ(4.92)],
    fovDeg: 48,
    ceilingVisible: true,
  },
];

export const PATHTRACER_RESOLUTIONS = [
  { label: 'HD (1280×720)', width: 1280, height: 720 },
  { label: 'FHD (1920×1080)', width: 1920, height: 1080 },
  { label: '2K (2560×1440)', width: 2560, height: 1440 },
  { label: '4K (3840×2160)', width: 3840, height: 2160 },
];

export const SAMPLE_PRESETS = [32, 64, 128, 256, 512, 1024] as const;
