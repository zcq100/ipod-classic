import {expect, test} from '@playwright/test';

// 只模拟显示器能力；真正的 HDR 测试仍需要浏览器能创建 WebGPU 设备。
function simulateHDRDisplay() {
  const original = window.matchMedia.bind(window);
  window.matchMedia = query => {
    const result = original(query);
    if (query === '(dynamic-range: high)') Object.defineProperty(result, 'matches', {value: true});
    return result;
  };
}

test('显示器宣告 HDR 但 WebGPU 失败时，恢复可操作的 SDR 机身', async ({page}) => {
  await page.addInitScript(simulateHDRDisplay);
  await page.addInitScript(() => {
    window.__hdrAttempts = 0;
    Object.defineProperty(navigator, 'gpu', {value: {requestAdapter: async () => { window.__hdrAttempts++; return null; }}});
  });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => window.__hdrAttempts)).toBeGreaterThan(0);
  await expect(page.locator('#device')).toHaveAttribute('data-display-range', 'sdr');
  await expect(page.locator('.screen')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await page.getByRole('button', {name: '音乐', exact: true}).click();
  await expect(page.locator('#screen-title')).toHaveText('音乐');
});

test('HDR 画布的 LCD 和背壳都输出高于 SDR 白点的像素', async ({playwright, baseURL}, testInfo) => {
  const args = process.env.HDR_TEST_VULKAN === '1' ? ['--enable-features=Vulkan', '--use-angle=vulkan'] : [];
  const browser = await playwright.chromium.launch({args});
  try {
    const page = await browser.newPage({viewport: {width: 1000, height: 760}, reducedMotion: 'reduce'});
    await page.addInitScript(simulateHDRDisplay);
    await page.addInitScript(() => {
      if (!globalThis.GPUCanvasContext || !globalThis.GPUQueue) return;
      let activeTexture, canvasDevice;
      const configure = GPUCanvasContext.prototype.configure;
      GPUCanvasContext.prototype.configure = function (config) {
        if (config.toneMapping?.mode === 'extended') {
          canvasDevice = config.device;
          window.__loseHDRDevice = () => canvasDevice.destroy();
        }
        return configure.call(this, config);
      };
      const getTexture = GPUCanvasContext.prototype.getCurrentTexture;
      GPUCanvasContext.prototype.getCurrentTexture = function () {
        return activeTexture = getTexture.call(this);
      };
      const submit = GPUQueue.prototype.submit;
      GPUQueue.prototype.submit = function (commands) {
        const texture = activeTexture;
        activeTexture = null;
        const sample = window.__sampleHDR;
        if (!sample || !texture || canvasDevice?.queue !== this) return submit.call(this, commands);
        window.__sampleHDR = undefined;
        const {width, height} = texture;
        const stride = Math.ceil(width * 8 / 256) * 256;
        const buffer = canvasDevice.createBuffer({size: stride * height, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ});
        const encoder = canvasDevice.createCommandEncoder();
        encoder.copyTextureToBuffer({texture}, {buffer, bytesPerRow: stride}, [width, height]);
        submit.call(this, [...commands, encoder.finish()]);
        buffer.mapAsync(GPUMapMode.READ).then(() => {
          const values = new Uint16Array(buffer.getMappedRange());
          let rearPanelAboveSDR = 0, lcdAboveSDR = 0;
          const aboveWhite = value => value > 0x3c00 && value < 0x7c00;
          for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
              const i = y * stride / 2 + x * 4;
              if (values[i + 3] < 0x3bff || ![values[i], values[i + 1], values[i + 2]].some(aboveWhite)) continue;
              if (x > width * .25 && x < width * .75 && y > height * .24 && y < height * .73) rearPanelAboveSDR++;
              if (x > width * .34 && x < width * .55 && y > height * .23 && y < height * .37) lcdAboveSDR++;
            }
          }
          sample({rearPanelAboveSDR, lcdAboveSDR, format: texture.format});
        }).finally(() => buffer.destroy());
      };
    });
    const forest = page.waitForResponse(response => /forest-slope.*\.hdr$/.test(new URL(response.url()).pathname) && !response.url().includes('?')).catch(() => null);
    await page.goto(baseURL);
    const gpuAvailable = await page.evaluate(async () => Boolean(await navigator.gpu?.requestAdapter()));
    test.skip(!gpuAvailable && process.env.HDR_TEST_VULKAN !== '1', '此运行环境没有可用的 WebGPU 适配器');
    const device = page.locator('#device');
    await expect(device).toHaveAttribute('data-display-range', 'hdr', {timeout: 12000});
    await expect(page.locator('.screen')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(page.getByRole('button', {name: '音乐', exact: true})).toBeVisible();
    const response = await forest;
    expect(response?.ok()).toBe(true);
    await response.finished();

    async function sampleFrame(key) {
      await device.focus();
      await page.evaluate(() => {
        window.__hdrFrame = new Promise(resolve => { window.__sampleHDR = resolve; });
      });
      await page.keyboard.press(key);
      return page.evaluate(() => Promise.race([
        window.__hdrFrame, new Promise((_, reject) => setTimeout(() => reject(new Error('未收到 HDR 画布帧。')), 5000)),
      ]));
    }
    const front = await sampleFrame('Shift+ArrowRight');
    expect(front.format).toBe('rgba16float');
    expect(front.lcdAboveSDR).toBeGreaterThan(100);
    await page.screenshot({path: testInfo.outputPath('hdr-front.png')});
    for (let i = 0; i < 11; i++) await page.keyboard.press('Shift+ArrowRight');
    await expect(page.locator('.rear-face')).toBeVisible();
    let rear = await sampleFrame('Shift+ArrowRight');
    for (const key of ['Shift+ArrowDown', 'Shift+ArrowDown', 'Shift+ArrowRight', 'Shift+ArrowUp']) {
      if (rear.rearPanelAboveSDR > 100) break;
      rear = await sampleFrame(key);
    }
    expect(rear.rearPanelAboveSDR).toBeGreaterThan(100);
    await page.screenshot({path: testInfo.outputPath('hdr-rear.png')});
    await page.evaluate(() => window.__loseHDRDevice());
    await expect(device).toHaveAttribute('data-display-range', 'sdr');
    await expect(page.locator('.rear-face')).toBeVisible();
  } finally { await browser.close(); }
});
