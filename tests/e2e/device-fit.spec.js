import {devices, expect, test} from '@playwright/test';

async function fitsVisibleViewport(device) {
  return device.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    const cssDepth = parseFloat(style.getPropertyValue('--face-depth')) * bounds.width / 100;
    const transform = new DOMMatrix(getComputedStyle(node.querySelector('.device-faces')).transform);
    const {offsetLeft: left, offsetTop: top, width, height} = window.visualViewport;
    // 投影包围盒的八个角比圆角机壳更大，也必须保持在可见区域内。
    for (const x of [-bounds.width / 2, bounds.width / 2]) {
      for (const y of [-bounds.height / 2, bounds.height / 2]) {
        for (const z of [-cssDepth, cssDepth]) {
          const point = transform.transformPoint(new DOMPoint(x, y, z));
          const px = bounds.left + bounds.width / 2 + point.x / point.w;
          const py = bounds.top + bounds.height / 2 + point.y / point.w;
          if (px < left || px > left + width || py < top || py > top + height) return false;
        }
      }
    }
    return true;
  });
}

test('曲面机身能从边缘拖动，拖出机身后仍保持响应', async ({page}) => {
  await page.goto('/', {waitUntil: 'domcontentloaded'});
  const device = page.locator('#device');
  await expect(device).toHaveAttribute('data-display-range', 'sdr');
  const box = await device.boundingBox();
  const yaw = () => device.evaluate(node => parseFloat(node.style.getPropertyValue('--ry')));
  const start = {x: box.x - 5, y: box.y + box.height * .48};
  const end = {x: box.x + box.width + 50, y: box.y + box.height * .38};
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, {steps: 6});
  await page.mouse.up();
  await expect.poll(yaw).toBeCloseTo((-12 + (end.x - start.x) * .85) % 360, 0);
});

test('窄屏、横屏和放大后缩小的布局视口都能容纳旋转的机身', async ({page}) => {
  await page.goto('/');
  const device = page.locator('#device');
  await expect(device).toHaveAttribute('data-display-range', 'sdr');
  await device.focus();
  for (const {width, height} of [{width: 320, height: 480}, {width: 667, height: 320}, {width: 1024, height: 330}, {width: 320, height: 230}]) {
    await page.setViewportSize({width, height});
    for (const key of ['Shift+ArrowLeft', 'Shift+ArrowUp', 'Shift+ArrowDown', 'Shift+ArrowRight']) {
      await page.keyboard.press(key);
      await expect.poll(() => fitsVisibleViewport(device)).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test.describe('手机视觉视口', () => {
  const {defaultBrowserType: _, ...phone} = devices['Pixel 7'];
  test.use(phone);
  test('双指放大时机身留在可见区域，缩回后恢复原尺寸', async ({page}) => {
    await page.goto('/');
    const device = page.locator('#device');
    const viewport = page.locator('.device-viewport');
    await expect(device).toHaveAttribute('data-display-range', 'sdr');
    const original = await device.boundingBox();
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 2});
    await expect(viewport).toHaveAttribute('data-magnified', '');
    await expect.poll(() => fitsVisibleViewport(device)).toBe(true);
    await expect.poll(async () => (await device.boundingBox()).width).toBeLessThan(original.width);
    await session.send('Emulation.setPageScaleFactor', {pageScaleFactor: 1});
    await expect(viewport).not.toHaveAttribute('data-magnified', '');
    await expect.poll(async () => (await device.boundingBox()).width).toBe(original.width);
  });
});
