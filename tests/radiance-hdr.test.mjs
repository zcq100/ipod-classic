import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {decodeRadianceHDR} from '../src/device/radiance-hdr.js';
import {DataUtils, EquirectangularReflectionMapping, HalfFloatType, LinearSRGBColorSpace} from 'three';

const header = Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 8\n');
const scanline = red => Buffer.from([
  2, 2, 0, 8,
  136, red, 8, 32, 64, 0, 0, 0, 0, 0, 0, 136, 0, 136, 130,
]);
const fixture = Buffer.concat([header, scanline(128), scanline(0), scanline(0), scanline(64)]);
const arrayBuffer = bytes => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

test('展开重复和字面数据，保留高光动态范围并翻转扫描行', () => {
  const {image: {data}} = decodeRadianceHDR(arrayBuffer(fixture));
  assert.deepEqual(Array.from(data.subarray(0, 8), DataUtils.fromHalfFloat), [1, .5, 0, 1, 1, 1, 0, 1]);
  assert.equal(DataUtils.fromHalfFloat(data[3 * 8 * 4]), 2);
});

test('拒绝截断的扫描行', () => {
  assert.throws(() => decodeRadianceHDR(arrayBuffer(fixture.subarray(0, -1))), /无效或不支持/);
});

test('实际森林素材能解码成线性半浮点球形环境贴图', async () => {
  const bytes = await readFile(new URL('../src/assets/forest-slope.hdr', import.meta.url));
  const texture = decodeRadianceHDR(arrayBuffer(bytes));
  assert.equal(texture.image.width, 768);
  assert.equal(texture.image.height, 384);
  assert.equal(texture.type, HalfFloatType);
  assert.equal(texture.colorSpace, LinearSRGBColorSpace);
  assert.equal(texture.mapping, EquirectangularReflectionMapping);
});
