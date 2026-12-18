import {devices, expect, test} from '@playwright/test';
import packageInfo from '../../package.json' with {type: 'json'};

const screen = page => page.getByRole('region', {name: '播放器屏幕'});
const choose = (page, name) => screen(page).getByRole('button', {name, exact: true}).click();
const title = page => page.locator('#screen-title');

test('切换 3D 外观、检查背壳刻印和森林 HDRI，并在失去 WebGL 时回退', async ({page}, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (/背壳刻印贴图不可用|INVALID_OPERATION|THREE\.WebGLProgram/.test(message.text())) errors.push(message.text());
  });
  const hdr = page.waitForResponse(response => /forest-slope.*\.hdr/.test(response.url()));
  await page.goto('/');
  const device = page.locator('#device');
  await expect(device).toHaveClass(/rendered/);
  expect((await hdr).ok()).toBeTruthy();
  await expect(page.locator('#model canvas')).toBeVisible();
  await page.getByRole('button', {name: '黑色'}).click();
  await expect(device).toHaveAttribute('data-finish', 'black');
  await device.focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('Shift+ArrowRight');
  await expect(device.locator('.rear-face')).toBeVisible();
  await expect(screen(page)).toBeHidden();
  const engraving = device.locator('.rear-engraving');
  await expect(engraving).toHaveCSS('visibility', 'hidden');
  await page.screenshot({path: testInfo.outputPath('rear.png')});
  await page.keyboard.press('Shift+ArrowRight');
  await page.keyboard.press('Shift+ArrowUp');
  await page.screenshot({path: testInfo.outputPath('rear-tilted.png')});
  await page.locator('#model canvas').evaluate(canvas => {
    window.__testWebGL = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
    window.__testWebGL.loseContext();
  });
  await expect(device).not.toHaveClass(/rendered/);
  await expect(engraving).toBeVisible();
  await expect(engraving).toHaveCSS('mask-image', /url\(/);
  await page.screenshot({path: testInfo.outputPath('rear-fallback.png')});
  await page.evaluate(() => window.__testWebGL.restoreContext());
  await expect(device).toHaveClass(/rendered/);
  await expect(engraving).toHaveCSS('visibility', 'hidden');
  expect(errors).toEqual([]);
});

test('操作转盘、浏览封面、播放、拖动进度并在刷新后恢复', async ({page}, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', {name: /确认，长按/}).click();
  await expect(title(page)).toHaveText('音乐');
  await choose(page, 'Cover Flow');
  await expect(screen(page).locator('.flow-caption')).toContainText('First Light');
  await page.keyboard.press('ArrowRight');
  await expect(screen(page).locator('.flow-caption')).toContainText('Amber Lines');
  await choose(page, '打开专辑 Amber Lines');
  await choose(page, 'Amber Lines');
  await expect(title(page)).toHaveText('正在播放');
  await expect.poll(() => page.locator('audio').evaluate(audio => audio.paused)).toBe(false);
  await expect(page.locator('body')).toHaveClass(/music-playing/);
  const seek = screen(page).getByRole('slider', {name: '播放进度'});
  await expect(seek).toBeEnabled();
  await seek.fill('3.5');
  await expect.poll(() => page.locator('audio').evaluate(audio => audio.currentTime)).toBeGreaterThan(3);
  await page.getByRole('button', {name: '暂停', exact: true}).click();
  await expect.poll(() => page.locator('audio').evaluate(audio => audio.paused)).toBe(true);
  await page.reload();
  await expect(title(page)).toHaveText('正在播放');
  // 重新加载后 3D 机身初始化期间屏幕保持隐藏，等机身就绪后再检查内容。
  await expect(page.locator('#device .screen')).toBeVisible({timeout: 15000});
  await expect(screen(page).locator('.lcd-track-meta')).toContainText('Amber Lines');
  await expect.poll(() => page.locator('audio').evaluate(audio => audio.currentTime)).toBeGreaterThan(3);
  await expect.poll(() => page.locator('audio').evaluate(audio => audio.paused)).toBe(true);
  await page.locator('#device .wheel').dispatchEvent('wheel', {deltaY: -10});
  await expect(screen(page).getByRole('slider', {name: '音量'})).toHaveValue('95');
  await page.screenshot({path: testInfo.outputPath('now-playing.png')});
  expect(errors).toEqual([]);
});

test('没有 WebGL 时使用 CSS 机身，搜索、列表和音乐源表单仍可操作', async ({page}) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') || type === 'experimental-webgl' ? null : getContext.call(this, type, ...args);
    };
  });
  await page.goto('/');
  await choose(page, '设置');
  await choose(page, '关于');
  await expect(screen(page).getByText(`v${packageInfo.version}`, {exact: true})).toBeVisible();
  await page.keyboard.press('Home');
  await choose(page, '音乐');
  await choose(page, '搜索');
  const search = screen(page).getByRole('searchbox');
  await expect(search).toBeFocused();
  await search.fill('Blue');
  await search.press('Enter');
  const row = screen(page).getByRole('button', {name: 'Blue Hour'});
  await row.focus();
  await page.keyboard.press('Shift+Enter');
  await choose(page, '新建并加入…');
  await screen(page).getByRole('textbox', {name: '播放列表名称'}).fill('收藏');
  await choose(page, '保存');
  await expect(title(page)).toHaveText('搜索歌曲');
  await page.keyboard.press('Escape');
  await choose(page, '播放列表');
  await choose(page, '收藏');
  await expect(row).toBeVisible();
  await page.keyboard.press('Home');
  await choose(page, '设置');
  await choose(page, '音乐源设置');
  const dialog = page.getByRole('dialog', {name: '音乐源'});
  await expect(dialog.getByLabel('服务器地址')).toHaveValue('https://music.example.test/library');
  await expect(dialog.getByLabel('用户名')).toHaveValue('pocket-demo');
  await expect(dialog.getByLabel('密码')).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('#device')).not.toHaveClass(/rendered/);
  await expect(page.locator('.shell')).toBeVisible();

  await page.route('https://music.example.test/library/rest/ping.view?*', route => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get('u')).toBe('pocket-demo');
    expect(url.searchParams.get('t')).toMatch(/^[0-9a-f]{32}$/);
    expect(url.searchParams.has('p')).toBe(false);
    return route.fulfill({json: {'subsonic-response': {status: 'ok'}}});
  });
  await choose(page, '音乐源设置');
  await dialog.getByLabel('密码').fill('subsonic-fixture');
  await dialog.getByRole('button', {name: '连接', exact: true}).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('.source-status')).toHaveAttribute('data-state', 'online');
  await choose(page, '设置');
  await choose(page, '音乐源设置');
  await expect(dialog.getByLabel('密码')).toHaveValue('');
});

test.describe('Android 触屏', () => {
  const {defaultBrowserType: _, ...pixel} = devices['Pixel 7'];
  test.use(pixel);

  test('滑动转盘调低音量、轻触确认并拖动机身', async ({page}) => {
    await page.goto('/');
    await expect(page.locator('body')).toHaveClass(/android-stage/);
    await page.getByRole('button', {name: '播放或暂停'}).tap();
    await expect(title(page)).toHaveText('正在播放');
    await expect(page.locator('body')).toHaveClass(/music-playing/);

    const session = await page.context().newCDPSession(page);
    const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', {type, touchPoints});
    const {x, y, width, height} = await page.locator('#device .wheel').boundingBox();
    const onWheel = angle => ({x: x + width * (.5 + .38 * Math.cos(angle)), y: y + height * (.5 + .38 * Math.sin(angle))});
    await touch('touchStart', [onWheel(1.15)]);
    for (const angle of [1, .82, .65, .48, .3]) await touch('touchMove', [onWheel(angle)]);
    await touch('touchEnd', []);
    const volume = screen(page).getByRole('slider', {name: '音量'});
    await expect(volume).toBeVisible();
    expect(Number(await volume.inputValue())).toBeLessThan(100);
    await page.getByRole('button', {name: /确认，长按/}).tap();
    await expect(screen(page).getByRole('slider', {name: '拖移播放进度'})).toBeVisible();

    const device = page.locator('#device');
    const box = await device.boundingBox();
    const start = {x: box.x + box.width / 2, y: box.y + box.height * .47};
    expect(await device.evaluate((node, {x, y}) => {
      const target = document.elementFromPoint(x, y);
      return node.contains(target) && !target.closest('.wheel, .screen');
    }, start)).toBe(true);
    await touch('touchStart', [start]);
    await touch('touchMove', [{x: start.x + 62, y: start.y}]);
    await touch('touchEnd', []);
    await expect.poll(() => device.evaluate(node => node.style.getPropertyValue('--ry'))).not.toBe('-12deg');
  });
});
