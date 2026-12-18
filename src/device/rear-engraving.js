import {DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, RGFormat} from 'three';

export const polishedRoughness = .10;
export const engravedRoughness = .36;
const engravedReflectance = .90;

export function encodeEngravingMask({data, width, height}) {
  const roughness = new Uint8Array(width * height * 2);
  const reflectance = new Uint8Array(width * height * 4);
  const polished = polishedRoughness / engravedRoughness;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const source = y * width + x;
      // 背壳 UV 使用机身坐标，和从背面看 SVG 时左右相反，且 V 轴从底部起算。
      const target = (height - 1 - y) * width + (width - 1 - x);
      const mask = data[source * 4 + 3] / 255;
      const value = Math.round(255 * (1 - (1 - engravedReflectance) * mask));
      // Three.js 从 G 通道读取粗糙度，并乘以材质的 roughness。
      roughness[2 * target + 1] = Math.round(255 * (polished + (1 - polished) * mask));
      const offset = 4 * target;
      reflectance[offset] = reflectance[offset + 1] = reflectance[offset + 2] = value;
      reflectance[offset + 3] = 255;
    }
  }
  return {roughness, reflectance};
}

export async function loadRearEngraving(url, anisotropy, signal) {
  const image = new Image();
  image.src = url;
  await image.decode();
  if (signal.aborted) return null;
  const {naturalWidth: width, naturalHeight: height} = image;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法读取背壳刻印遮罩。');
  context.drawImage(image, 0, 0);
  const {roughness, reflectance} = encodeEngravingMask(context.getImageData(0, 0, width, height));

  function texture(data, format) {
    const map = new DataTexture(data, width, height, format);
    map.generateMipmaps = true;
    map.minFilter = LinearMipmapLinearFilter;
    map.magFilter = LinearFilter;
    map.anisotropy = anisotropy;
    map.needsUpdate = true;
    return map;
  }
  return {roughness: texture(roughness, RGFormat), reflectance: texture(reflectance, RGBAFormat)};
}
