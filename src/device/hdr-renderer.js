import {CustomToneMapping, HalfFloatType, WebGPURenderer} from 'three/webgpu';
import {acesFilmicToneMapping, Fn} from 'three/tsl';
import {configureHDRCanvas} from './hdr-output.js';

// 保留现有 ACES 的中间调，给超过 SDR 白点的屏幕背光和镜面反射额外留出亮度。
const deviceToneMapping = Fn(([color, exposure]) => {
  const exposed = color.mul(exposure);
  const peak = exposed.r.max(exposed.g).max(exposed.b);
  const highlight = peak.smoothstep(1, 5).mul(1.25);
  return acesFilmicToneMapping(color, exposure).add(exposed.div(peak.max(.0001)).mul(highlight));
});

export async function createHDRRenderer({canvas}) {
  const renderer = new WebGPURenderer({canvas, alpha: true, antialias: true, outputType: HalfFloatType});
  const dispose = renderer.dispose.bind(renderer);
  let disposed = false;
  renderer.dispose = () => {
    if (disposed) return;
    disposed = true;
    renderer.onDeviceLost = () => {};
    dispose();
    if (renderer.backend.isWebGPUBackend) {
      renderer.backend.context?.unconfigure();
      renderer.backend.device?.destroy();
    }
  };
  try {
    await renderer.init();
    if (!renderer.backend.isWebGPUBackend) throw new Error('WebGPU 后端不可用。');
    await configureHDRCanvas(renderer.getContext(), renderer.backend.device, GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC);
    renderer.library.addToneMapping(deviceToneMapping, CustomToneMapping);
    return renderer;
  } catch (error) {
    renderer.dispose();
    throw error;
  }
}
