import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Download,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  PATHTRACER_PRESETS,
  PATHTRACER_RESOLUTIONS,
  SAMPLE_PRESETS,
  type PathTracerViewId,
} from '../rendering/pathtracer/presets';
import {
  WebGPUPathTracerRunner,
  type PathTracerConfig,
  type PathTracerProgressState,
  type PathTracerSourceData,
} from '../rendering/pathtracer/WebGPUPathTracerRunner';
import {
  probeWebGPUCapability,
  type WebGPUCapabilityReport,
} from '../rendering/pathtracer/webgpuProbe';

interface PathTracerModalProps {
  open: boolean;
  onClose: () => void;
  getSourceData: (ceilingVisible?: boolean) => PathTracerSourceData | null;
}

const DEFAULT_PT_CONFIG: PathTracerConfig = {
  width: 1920,
  height: 1080,
  maxSamples: 128,
  maxBounces: 6,
  maxTransparentBounces: 8,
  filterGlossyFactor: 0.35,
  clampDirect: 10,
  clampIndirect: 6,
  exposure: 0.72,
  sampler: 'sobol',
  enableOidn: false,
  oidnAuxWeightsUrl: '',
  hdriUrl: '/env/interior_day.hdr',
};

export function PathTracerModal({ open, onClose, getSourceData }: PathTracerModalProps) {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const runnerRef = useRef<WebGPUPathTracerRunner | null>(null);

  const [capability, setCapability] = useState<WebGPUCapabilityReport | null>(null);
  const [probing, setProbing] = useState(false);
  const [ptConfig, setPtConfig] = useState<PathTracerConfig>(DEFAULT_PT_CONFIG);
  const [activeView, setActiveView] = useState<PathTracerViewId>('living');
  const [isRunning, setIsRunning] = useState(false);
  const [state, setState] = useState<PathTracerProgressState>({
    stage: 'idle',
    progress: null,
    samples: null,
    message: 'آماده بررسی WebGPU.',
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setProbing(true);
    void probeWebGPUCapability().then((report) => {
      if (cancelled) return;
      setCapability(report);
      setProbing(false);
    });
    return () => {
      cancelled = true;
      runnerRef.current?.dispose();
      runnerRef.current = null;
      setIsRunning(false);
    };
  }, [open]);

  if (!open) return null;

  const ensureAndStart = async (viewId: PathTracerViewId = activeView) => {
    const preset = PATHTRACER_PRESETS.find((p) => p.id === viewId) ?? PATHTRACER_PRESETS[1];
    const source = getSourceData(preset.ceilingVisible);
    if (!source || !canvasHostRef.current) return;

    if (!runnerRef.current) {
      const runner = new WebGPUPathTracerRunner(canvasHostRef.current, ptConfig, (next) => {
        setState(next);
        if (next.stage === 'complete' || next.stage === 'error') {
          setIsRunning(false);
        }
      });
      runnerRef.current = runner;
      const ok = await runner.initializeAndLoad(source);
      if (ok) {
        if (viewId !== 'current') {
          runner.setCameraPose(preset.position, preset.target, preset.fovDeg);
        }
        setIsRunning(true);
      }
      return;
    }

    await runnerRef.current.updateConfig(ptConfig);
    if (viewId !== 'current') {
      runnerRef.current.setCameraPose(preset.position, preset.target, preset.fovDeg);
    } else {
      await runnerRef.current.syncFullScene(source);
    }
    setIsRunning(true);
  };

  const handleSelectView = async (viewId: PathTracerViewId) => {
    setActiveView(viewId);
    if (!runnerRef.current || !capability?.readyForPathTracing) return;
    const preset = PATHTRACER_PRESETS.find((p) => p.id === viewId);
    if (!preset) return;
    if (viewId === 'current') {
      const source = getSourceData(true);
      if (source) await runnerRef.current.syncFullScene(source);
    } else {
      runnerRef.current.setCameraPose(preset.position, preset.target, preset.fovDeg);
    }
    setIsRunning(true);
  };

  const handlePauseResume = () => {
    if (!runnerRef.current) return;
    if (isRunning) {
      runnerRef.current.pause();
      setIsRunning(false);
    } else {
      runnerRef.current.startLoop();
      setIsRunning(true);
    }
  };

  const handleSyncBvh = async () => {
    const preset = PATHTRACER_PRESETS.find((p) => p.id === activeView);
    const source = getSourceData(preset?.ceilingVisible ?? true);
    if (!source || !runnerRef.current) return;
    await runnerRef.current.syncFullScene(source);
    setIsRunning(true);
  };

  const handleResetSamples = () => {
    runnerRef.current?.reset();
    setIsRunning(true);
  };

  const handleDownloadPng = () => {
    const dataUrl = runnerRef.current?.exportPngDataUrl();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `pathtrace_${activeView}_${ptConfig.width}x${ptConfig.height}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const ready = Boolean(capability?.readyForPathTracing);

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="رندر نهایی Path Tracing (WebGPU)"
    >
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#16181c] text-[#ece7dd] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 text-[#d9b571]" />
            <h2 className="text-sm font-semibold">رندر نهایی Path Tracing (WebGPUPathTracer)</h2>
            <span className="rounded border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-[#c7c0b3]">
              three-gpu-pathtracer 0.0.31 · Three.js 0.188
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#a9a296] transition-colors hover:bg-white/10 hover:text-white"
            aria-label="بستن"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
          {/* Left: Render Output Viewport */}
          <div className="flex flex-col gap-3 border-b border-white/10 bg-[#0d0e11] p-4 lg:col-span-8 lg:border-b-0 lg:border-l">
            {/* Hardware Capability Banner */}
            {probing ? (
              <div className="rounded-lg border border-white/10 bg-[#1a1d22] px-3.5 py-2.5 text-xs text-[#c7c0b3]">
                در حال بررسی سخت‌افزار GPU و قابلیت WebGPU...
              </div>
            ) : ready ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/35 px-3.5 py-2 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  WebGPU سخت‌افزاری آماده است
                  {capability?.vendor ? ` (${capability.vendor} ${capability.device ?? ''})` : ''}
                </span>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="space-y-1">
                  <div className="font-semibold">
                    وضعیت موتور: آماده نیست (NOT READY)
                  </div>
                  <p className="leading-relaxed text-amber-200/90">{capability?.reason}</p>
                  <div className="pt-1 text-[11px] text-[#c7c0b3] tabular-nums">
                    navigator.gpu: {capability?.hasNavigatorGpu ? 'true' : 'false'} · Adapter:{' '}
                    {capability?.hasAdapter ? (capability.isFallbackAdapter ? 'Fallback/SwiftShader' : 'Hardware') : 'None'} · WebGL2:{' '}
                    {capability?.webgl2Renderer ?? 'unknown'}
                  </div>
                </div>
              </div>
            )}

            {/* Mandatory 3-View Camera Switcher */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Camera className="ml-1 h-3.5 w-3.5 text-[#a9a296]" />
              {PATHTRACER_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => void handleSelectView(p.id)}
                  className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                    activeView === p.id
                      ? 'border-[#d9b571] bg-[#d9b571]/15 text-[#f7e7c4]'
                      : 'border-white/12 bg-white/5 text-[#cfc8bc] hover:bg-white/10'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Canvas Frame */}
            <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-[#090a0d]">
              <div ref={canvasHostRef} className="h-full w-full" />
              {!ready && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#090a0d]/85 p-6 text-center">
                  <Cpu className="h-8 w-8 text-[#a9a296]" />
                  <p className="max-w-md text-xs leading-relaxed text-[#cfc8bc]">
                    این پروژه اکنون به <strong>WebGPUPathTracer</strong> واقعی متصل است، اما روی محیط فعلی GPU سخت‌افزاری / WebGPU در دسترس نیست. برای گرفتن خروجی واقعی 1920×1080 با Global Illumination، این صفحه را در مرورگر <strong>Chrome / Edge 113+</strong> روی سیستم دارای GPU سخت‌افزاری باز کنید.
                  </p>
                </div>
              )}
            </div>

            {/* Status & Action Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-[#c7c0b3]">
                <span>{state.message}</span>
                {state.samples && (
                  <span className="mr-2 tabular-nums text-[#d9b571]">
                    نمونه: {Math.floor(state.samples.avg)} / {ptConfig.maxSamples} ({state.samples.samplesPerSecond.toFixed(1)} s/s)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => (runnerRef.current ? handlePauseResume() : void ensureAndStart())}
                  className="flex items-center gap-1.5 rounded-lg border border-[#d9b571] bg-[#d9b571]/15 px-3 py-1.5 font-semibold text-[#f7e7c4] transition-colors hover:bg-[#d9b571]/25 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {isRunning ? 'توقف' : runnerRef.current ? 'ادامه' : 'شروع Path Tracing'}
                </button>
                <button
                  type="button"
                  disabled={!ready || !runnerRef.current}
                  onClick={handleResetSamples}
                  className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[#ddd7cc] hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  ریست نمونه‌ها
                </button>
                <button
                  type="button"
                  disabled={!ready || !runnerRef.current}
                  onClick={() => void handleSyncBvh()}
                  className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[#ddd7cc] hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  آپدیت BVH
                </button>
                <button
                  type="button"
                  disabled={!ready || !runnerRef.current}
                  onClick={handleDownloadPng}
                  className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[#ddd7cc] hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Download className="h-3.5 w-3.5" />
                  ذخیره PNG
                </button>
              </div>
            </div>
          </div>

          {/* Right: Controls */}
          <div className="flex flex-col gap-3.5 overflow-y-auto p-4 text-xs lg:col-span-4">
            <label className="space-y-1">
              <span className="text-[#c7c0b3]">رزولوشن خروجی</span>
              <select
                value={`${ptConfig.width}x${ptConfig.height}`}
                onChange={(e) => {
                  const [w, h] = e.target.value.split('x').map(Number);
                  setPtConfig((prev) => ({ ...prev, width: w, height: h }));
                }}
                className="w-full rounded-lg border border-white/15 bg-[#101216] px-2.5 py-2 text-xs text-white"
              >
                {PATHTRACER_RESOLUTIONS.map((r) => (
                  <option key={r.label} value={`${r.width}x${r.height}`}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[#c7c0b3]">تعداد نمونه‌ها (Samples)</span>
              <select
                value={ptConfig.maxSamples}
                onChange={(e) =>
                  setPtConfig((prev) => ({ ...prev, maxSamples: Number(e.target.value) }))
                }
                className="w-full rounded-lg border border-white/15 bg-[#101216] px-2.5 py-2 text-xs text-white"
              >
                {SAMPLE_PRESETS.map((s) => (
                  <option key={s} value={s}>
                    {s} samples
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[#c7c0b3]">
                <span>برخوردهای نور (GI Bounces)</span>
                <span className="tabular-nums text-[#d9b571]">{ptConfig.maxBounces}</span>
              </div>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={ptConfig.maxBounces}
                onChange={(e) =>
                  setPtConfig((prev) => ({ ...prev, maxBounces: Number(e.target.value) }))
                }
                className="w-full accent-[#d9b571]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[#c7c0b3]">
                <span>برخورد شیشه / شکست نور</span>
                <span className="tabular-nums text-[#d9b571]">{ptConfig.maxTransparentBounces}</span>
              </div>
              <input
                type="range"
                min={2}
                max={12}
                step={1}
                value={ptConfig.maxTransparentBounces}
                onChange={(e) =>
                  setPtConfig((prev) => ({
                    ...prev,
                    maxTransparentBounces: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#d9b571]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[#c7c0b3]">
                <span>Exposure (ACESFilmic)</span>
                <span className="tabular-nums text-[#d9b571]">{ptConfig.exposure.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.35}
                max={1.6}
                step={0.02}
                value={ptConfig.exposure}
                onChange={(e) =>
                  setPtConfig((prev) => ({ ...prev, exposure: Number(e.target.value) }))
                }
                className="w-full accent-[#d9b571]"
              />
            </label>

            <label className="space-y-1">
              <div className="flex justify-between text-[#c7c0b3]">
                <span>فیلتر بازتاب‌های براق (Firefly)</span>
                <span className="tabular-nums text-[#d9b571]">{ptConfig.filterGlossyFactor.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={ptConfig.filterGlossyFactor}
                onChange={(e) =>
                  setPtConfig((prev) => ({
                    ...prev,
                    filterGlossyFactor: Number(e.target.value),
                  }))
                }
                className="w-full accent-[#d9b571]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#c7c0b3]">الگوی نمونه‌برداری (Sampler)</span>
              <select
                value={ptConfig.sampler}
                onChange={(e) =>
                  setPtConfig((prev) => ({
                    ...prev,
                    sampler: e.target.value as PathTracerConfig['sampler'],
                  }))
                }
                className="w-full rounded-lg border border-white/15 bg-[#101216] px-2.5 py-2 text-xs text-white"
              >
                <option value="sobol">RANDOM_SOBOL (همگرایی سریع‌تر)</option>
                <option value="blue-dither">RANDOM_BLUE_DITHER (نویز یکنواخت)</option>
              </select>
            </label>

            <div className="space-y-2 rounded-lg border border-white/10 bg-[#101216] p-3">
              <label className="flex items-center gap-2 text-[#ddd7cc]">
                <input
                  type="checkbox"
                  checked={ptConfig.enableOidn}
                  onChange={(e) =>
                    setPtConfig((prev) => ({ ...prev, enableOidn: e.target.checked }))
                  }
                  className="accent-[#d9b571]"
                />
                <span>Intel OIDN Denoiser (اختیاری)</span>
              </label>
              {ptConfig.enableOidn && (
                <input
                  type="text"
                  dir="ltr"
                  placeholder="https://.../oidn_rt_hdr_alb_nrm_small.tza"
                  value={ptConfig.oidnAuxWeightsUrl}
                  onChange={(e) =>
                    setPtConfig((prev) => ({ ...prev, oidnAuxWeightsUrl: e.target.value }))
                  }
                  className="w-full rounded border border-white/15 bg-[#16181c] px-2 py-1.5 text-[11px] text-white"
                />
              )}
              <p className="text-[10px] leading-relaxed text-[#9f988c]">
                از فیلتر blur جعلی استفاده نمی‌شود؛ فقط در صورت فعال‌سازی وزن‌های رسمی <span dir="ltr">oidn-webgpu</span> حذف نویز هوش مصنوعی اجرا می‌شود.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
