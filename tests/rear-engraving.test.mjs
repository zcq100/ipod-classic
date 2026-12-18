import assert from 'node:assert/strict';
import test from 'node:test';
import {encodeEngravingMask, engravedRoughness, polishedRoughness} from '../src/device/rear-engraving.js';

test('背壳刻印遮罩翻转到正确的 UV 方位，只改变有图案的金属区域', () => {
  const data = new Uint8ClampedArray([
    255, 255, 255, 255, 255, 255, 255, 0,
    255, 255, 255, 0, 255, 255, 255, 128,
  ]);
  const {roughness, reflectance} = encodeEngravingMask({data, width: 2, height: 2});
  const surface = index => roughness[index * 2 + 1] / 255 * engravedRoughness;
  assert.equal(surface(3), engravedRoughness);
  assert.ok(Math.abs(surface(1) - polishedRoughness) < .001);
  assert.equal(surface(2), surface(1));
  assert.ok(surface(0) > surface(1) && surface(0) < surface(3));
  assert.ok(reflectance[12] < reflectance[0]);
  assert.deepEqual([...reflectance.subarray(4, 12)], Array(8).fill(255));
});
