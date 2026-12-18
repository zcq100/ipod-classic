import {expect, test} from '@playwright/test';

function holdAsset(page, filename) {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const intercept = page.route(url => url.pathname.endsWith(filename) && !url.searchParams.has('import'), async route => {
    await gate;
    await route.continue();
  });
  return {intercept, release};
}

test.use({reducedMotion: 'reduce'});

test('样式已就绪但页面脚本仍在下载时，不提前绘制舞台背景', async ({page}) => {
  const entry = holdAsset(page, 'main.jsx');
  const scene = holdAsset(page, 'DeviceScene.jsx');
  await Promise.all([entry.intercept, scene.intercept]);
  // Vite 生产构建用独立 CSS 链接；开发环境在这里模拟相同的加载顺序。
  await page.route(url => url.pathname === '/', async route => {
    const response = await route.fetch();
    const html = (await response.text()).replace('</head>', '<link rel="stylesheet" href="/src/styles/stage.css"></head>');
    await route.fulfill({response, body: html});
  });
  try {
    await page.goto('/', {waitUntil: 'commit'});
    await expect.poll(() => page.evaluate(() => Array.from(document.styleSheets).some(sheet => sheet.href?.endsWith('/src/styles/stage.css')))).toBe(true);
    await expect(page.locator('#device')).toHaveCount(0);
    await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(16, 21, 18)');
    await expect(page.locator('body')).toHaveCSS('background-image', 'none');
    await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(16, 21, 18)');
    entry.release();
    await expect(page.getByRole('status').filter({hasText: '正在加载 iPod'})).toBeVisible();
    await expect(page.locator('.shell')).toBeHidden();
    await expect(page.locator('.layout')).toHaveCSS('background-image', /radial-gradient/);
  } finally { entry.release(); scene.release(); }
});

test('慢网下不出现平面机身，前板纹理就绪后直接显示曲面 3D', async ({page}, testInfo) => {
  const texture = holdAsset(page, 'aluminum-tone.webp');
  await texture.intercept;
  try {
    await page.goto('/', {waitUntil: 'domcontentloaded'});
    const device = page.locator('#device');
    const canvas = device.locator('#model canvas');
    const shell = device.locator('.shell');
    await expect(canvas).toBeAttached();
    const status = page.getByRole('status').filter({hasText: '正在加载 iPod'});
    await expect(device).toHaveAttribute('data-display-range', 'loading');
    await expect(status).toBeVisible();
    await expect(shell).toBeHidden();
    await expect(page.locator('.screen')).toBeHidden();
    await expect(canvas).toHaveCSS('visibility', 'hidden');
    await page.getByRole('button', {name: '黑色'}).click();
    await page.screenshot({path: testInfo.outputPath('waiting-for-texture.png')});
    await expect(device).toHaveAttribute('data-display-range', 'loading');
    texture.release();
    await expect(device).toHaveAttribute('data-display-range', 'sdr');
    await expect(canvas).toBeVisible();
    await expect(shell).toBeHidden();
    await expect(status).toHaveCount(0);
    await expect(device).toHaveAttribute('data-finish', 'black');
    await page.getByRole('button', {name: '音乐', exact: true}).click();
    await expect(page.locator('#screen-title')).toHaveText('音乐');
    await page.screenshot({path: testInfo.outputPath('first-complete-frame.png')});
  } finally { texture.release(); }
});

test('首次打开和刷新后的渲染状态都直接从加载进入 3D', async ({page}) => {
  await page.addInitScript(() => {
    window.__wasCSS = false;
    new MutationObserver(records => {
      if (records.some(record => record.oldValue === 'css') || document.querySelector('#device[data-display-range="css"]')) {
        window.__wasCSS = true;
      }
    }).observe(document, {subtree: true, childList: true, attributes: true, attributeFilter: ['data-display-range'], attributeOldValue: true});
  });
  for (const navigate of [() => page.goto('/'), () => page.reload()]) {
    await navigate();
    await expect(page.locator('#device')).toHaveAttribute('data-display-range', 'sdr', {timeout: 8000});
    expect(await page.evaluate(() => window.__wasCSS)).toBe(false);
  }
});

test('3D 加载超时后只使用 CSS 机身，迟到的模型不会再次接管', async ({page}) => {
  await page.clock.install();
  const scene = holdAsset(page, 'DeviceScene.jsx');
  await scene.intercept;
  try {
    await page.goto('/', {waitUntil: 'domcontentloaded'});
    const device = page.locator('#device');
    await expect(device).toHaveAttribute('data-display-range', 'loading');
    await expect(device.locator('.shell')).toBeHidden();
    await page.clock.fastForward(8100);
    await expect(device).toHaveAttribute('data-display-range', 'css');
    await expect(device.locator('.shell')).toBeVisible();
    await expect(device.locator('.shell')).not.toHaveCSS('background-image', /url\(/);
    const response = page.waitForResponse(url => url.url().includes('/DeviceScene.jsx'));
    scene.release();
    expect((await response).ok()).toBe(true);
    await page.getByRole('button', {name: '音乐', exact: true}).click();
    await expect(page.locator('#screen-title')).toHaveText('音乐');
    await expect(device.locator('canvas')).toHaveCount(0);
    await expect(device).toHaveAttribute('data-display-range', 'css');
  } finally { scene.release(); }
});

test('前板纹理请求失败时仍可显示基础 3D 材质', async ({page}) => {
  await page.route(url => url.pathname.endsWith('aluminum-tone.webp') && !url.searchParams.has('import'), route => route.abort());
  await page.goto('/', {waitUntil: 'domcontentloaded'});
  await expect(page.locator('#device')).toHaveAttribute('data-display-range', 'sdr');
  await expect(page.locator('#model canvas')).toBeVisible();
});
