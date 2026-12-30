export interface WebGPUCapabilityReport {
  hasNavigatorGpu: boolean;
  hasAdapter: boolean;
  isFallbackAdapter: boolean;
  isHardwareGpu: boolean;
  readyForPathTracing: boolean;
  vendor: string | null;
  architecture: string | null;
  device: string | null;
  description: string | null;
  features: string[];
  maxBufferSizeMb: number | null;
  maxStorageBufferBindingSizeMb: number | null;
  webgl2Renderer: string | null;
  reason: string;
}

const SOFTWARE_ADAPTER_PATTERN = /swiftshader|llvmpipe|softpipe|subzero|warp|software|cpu/i;

function readWebGL2Renderer(): string | null {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return null;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const value = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return value || null;
  } catch {
    return null;
  }
}

/**
 * Strictly probes real hardware WebGPU availability.
 * NEVER reports readyForPathTracing=true on SwiftShader or software fallback adapters.
 */
export async function probeWebGPUCapability(): Promise<WebGPUCapabilityReport> {
  const webgl2Renderer = readWebGL2Renderer();
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { gpu?: GPU }) : undefined;

  if (!nav?.gpu) {
    return {
      hasNavigatorGpu: false,
      hasAdapter: false,
      isFallbackAdapter: false,
      isHardwareGpu: false,
      readyForPathTracing: false,
      vendor: null,
      architecture: null,
      device: null,
      description: null,
      features: [],
      maxBufferSizeMb: null,
      maxStorageBufferBindingSizeMb: null,
      webgl2Renderer,
      reason:
        'WebGPU (navigator.gpu) در این مرورگر یا محیط اجرایی فعال نیست. برای اجرای واقعی WebGPUPathTracer مرورگر Chrome/Edge 113+ روی سیستم دارای GPU سخت‌افزاری لازم است.',
    };
  }

  let adapter: GPUAdapter | null = null;
  try {
    adapter = await nav.gpu.requestAdapter({ powerPreference: 'high-performance' });
  } catch (err) {
    return {
      hasNavigatorGpu: true,
      hasAdapter: false,
      isFallbackAdapter: false,
      isHardwareGpu: false,
      readyForPathTracing: false,
      vendor: null,
      architecture: null,
      device: null,
      description: null,
      features: [],
      maxBufferSizeMb: null,
      maxStorageBufferBindingSizeMb: null,
      webgl2Renderer,
      reason: `خطا در دریافت GPUAdapter: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (!adapter) {
    return {
      hasNavigatorGpu: true,
      hasAdapter: false,
      isFallbackAdapter: false,
      isHardwareGpu: false,
      readyForPathTracing: false,
      vendor: null,
      architecture: null,
      device: null,
      description: null,
      features: [],
      maxBufferSizeMb: null,
      maxStorageBufferBindingSizeMb: null,
      webgl2Renderer,
      reason:
        'هیچ آداپتور سخت‌افزاری WebGPU در این محیط یافت نشد (احتمالاً محیط بدون GPU است).',
    };
  }

  const info = (adapter as GPUAdapter & { info?: GPUAdapterInfo }).info;
  const vendor = info?.vendor || null;
  const architecture = info?.architecture || null;
  const device = info?.device || null;
  const description = info?.description || null;
  const combined = `${vendor ?? ''} ${architecture ?? ''} ${device ?? ''} ${description ?? ''}`;
  const isFallbackAdapter =
    Boolean((adapter as GPUAdapter & { isFallbackAdapter?: boolean }).isFallbackAdapter) ||
    SOFTWARE_ADAPTER_PATTERN.test(combined);
  const isHardwareGpu = !isFallbackAdapter;
  const features = Array.from(adapter.features ?? []);
  const maxBufferSizeMb = adapter.limits?.maxBufferSize
    ? Math.round(adapter.limits.maxBufferSize / (1024 * 1024))
    : null;
  const maxStorageBufferBindingSizeMb = adapter.limits?.maxStorageBufferBindingSize
    ? Math.round(adapter.limits.maxStorageBufferBindingSize / (1024 * 1024))
    : null;

  if (!isHardwareGpu) {
    return {
      hasNavigatorGpu: true,
      hasAdapter: true,
      isFallbackAdapter: true,
      isHardwareGpu: false,
      readyForPathTracing: false,
      vendor,
      architecture,
      device,
      description,
      features,
      maxBufferSizeMb,
      maxStorageBufferBindingSizeMb,
      webgl2Renderer,
      reason:
        'تنها آداپتور نرم‌افزاری (SwiftShader / Fallback) شناسایی شد. طبق الزامات پروژه، از رندر نرم‌افزاری به‌عنوان راه‌حل نهایی Path Tracing استفاده نمی‌شود.',
    };
  }

  return {
    hasNavigatorGpu: true,
    hasAdapter: true,
    isFallbackAdapter: false,
    isHardwareGpu: true,
    readyForPathTracing: true,
    vendor,
    architecture,
    device,
    description,
    features,
    maxBufferSizeMb,
    maxStorageBufferBindingSizeMb,
    webgl2Renderer,
    reason: 'GPU سخت‌افزاری با پشتیبانی واقعی WebGPU شناسایی شد.',
  };
}
