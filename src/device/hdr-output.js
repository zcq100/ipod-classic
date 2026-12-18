const hdrDisplayQuery = '(dynamic-range: high)';

export function canTryHDROutput() {
  return Boolean(globalThis.isSecureContext && globalThis.navigator?.gpu && globalThis.matchMedia?.(hdrDisplayQuery).matches);
}

export function subscribeToHDRDisplay(notify) {
  const display = matchMedia(hdrDisplayQuery);
  display.addEventListener('change', notify);
  return () => display.removeEventListener('change', notify);
}

export async function configureHDRCanvas(context, device, usage) {
  device.pushErrorScope('validation');
  let validation, recognizesToneMapping = false;
  try {
    context.configure({
      device, usage, format: 'rgba16float', colorSpace: 'srgb', alphaMode: 'premultiplied',
      get toneMapping() {
        // 有些浏览器没有 getConfiguration；旧实现会直接忽略不认识的字典字段。
        recognizesToneMapping = true;
        return {mode: 'extended'};
      },
    });
  } finally {
    validation = await device.popErrorScope();
  }
  const config = context.getConfiguration?.();
  if (validation || !recognizesToneMapping || (context.getConfiguration && config?.toneMapping?.mode !== 'extended')) {
    throw new Error('浏览器未接受扩展动态范围画布。');
  }
}
