import * as THREE from 'three';

// 森林全景使用 Radiance RGBE 的逐行 RLE 编码（-Y +X）。
export function decodeRadianceHDR(buffer) {
  const bytes = new Uint8Array(buffer);
  const invalid = () => new Error('无效或不支持的 Radiance HDR 全景图');
  const headerEnd = bytes.subarray(0, 4096).findIndex((byte, i) => byte === 10 && bytes[i + 1] === 10);
  if (headerEnd < 0) throw invalid();
  const decoder = new TextDecoder();
  const header = decoder.decode(bytes.subarray(0, headerEnd));
  const sizeEnd = bytes.indexOf(10, headerEnd + 2);
  if (sizeEnd < 0 || !header.split('\n').includes('FORMAT=32-bit_rle_rgbe')) throw invalid();
  const size = /^-Y (\d+) \+X (\d+)$/.exec(decoder.decode(bytes.subarray(headerEnd + 2, sizeEnd)));
  const height = Number(size?.[1]), width = Number(size?.[2]);
  if (!(width >= 8 && width <= 2048 && width === 2 * height)) throw invalid();

  const pixels = new Uint16Array(width * height * 4);
  const scanline = new Uint8Array(width * 4);
  const toHalf = THREE.DataUtils.toHalfFloat;
  const opaque = toHalf(1);
  let src = sizeEnd + 1;
  for (let y = 0; y < height; y++) {
    if (bytes[src++] !== 2 || bytes[src++] !== 2 || bytes[src++] !== (width >> 8) || bytes[src++] !== (width & 255)) {
      throw invalid();
    }
    for (let channel = 0; channel < 4; channel++) {
      const end = (channel + 1) * width;
      for (let dst = channel * width; dst < end;) {
        if (src >= bytes.length) throw invalid();
        const code = bytes[src++];
        const run = code > 128;
        const count = run ? code - 128 : code;
        if (!count || dst + count > end || src + (run ? 1 : count) > bytes.length) throw invalid();
        if (run) scanline.fill(bytes[src++], dst, dst + count);
        else {
          scanline.set(bytes.subarray(src, src + count), dst);
          src += count;
        }
        dst += count;
      }
    }
    // Radiance 从顶部开始存行，纹理坐标从底部开始。RGBE 的指数保留高光动态范围。
    let dst = (height - 1 - y) * width * 4;
    for (let x = 0; x < width; x++, dst += 4) {
      const exponent = scanline[x + 3 * width];
      const scale = exponent ? 2 ** (exponent - 128) / 256 : 0;
      for (let channel = 0; channel < 3; channel++) {
        pixels[dst + channel] = toHalf(Math.min(scanline[x + channel * width] * scale, 65504));
      }
      pixels[dst + 3] = opaque;
    }
  }

  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
