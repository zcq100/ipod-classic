import assert from 'node:assert/strict';
import test from 'node:test';
import {configureHDRCanvas} from '../src/device/hdr-output.js';

function stubDevice(validation = null) {
  return {pushErrorScope: filter => assert.equal(filter, 'validation'), popErrorScope: async () => validation};
}

test('配置半浮点画布，支持扩展动态范围但不提供配置读回的浏览器也可启用', async () => {
  const device = stubDevice();
  let settings;
  await configureHDRCanvas({configure: config => { settings = {...config}; }}, device, 17);
  assert.deepEqual(settings, {
    device, usage: 17, format: 'rgba16float', colorSpace: 'srgb', alphaMode: 'premultiplied', toneMapping: {mode: 'extended'},
  });
});

test('浏览器忽略扩展模式、退到标准模式或出现 GPU 验证错误时不启用 HDR', async () => {
  await assert.rejects(configureHDRCanvas({configure() {}}, stubDevice(), 17), /未接受扩展动态范围/);
  const standard = {configure: config => { void config.toneMapping; }, getConfiguration: () => ({toneMapping: {mode: 'standard'}})};
  await assert.rejects(configureHDRCanvas(standard, stubDevice(), 17), /未接受扩展动态范围/);
  await assert.rejects(configureHDRCanvas(standard, stubDevice({message: '测试验证失败'}), 17), /未接受扩展动态范围/);
});
