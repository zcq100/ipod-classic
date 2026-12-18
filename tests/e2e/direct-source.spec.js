import {expect, test} from '@playwright/test';

test('OSS 页面启动时直接连接 Subsonic，并用相同认证参数浏览音乐库', async ({page}) => {
  const calls = [];
  page.on('request', request => calls.push(new URL(request.url())));
  await page.route('https://direct.example.test/navidrome/rest/*.view?*', route => {
    const url = new URL(route.request().url());
    const albumList2 = url.pathname.endsWith('/getAlbumList2.view') ? {
      album: [{id: 'fixture-album', name: 'OSS 测试专辑', artist: 'Fixture Artist'}],
    } : undefined;
    return route.fulfill({
      headers: {'Access-Control-Allow-Origin': '*'},
      json: {'subsonic-response': {status: 'ok', albumList2}},
    });
  });
  await page.goto('http://127.0.0.1:4176/');
  await expect(page.locator('.source-status')).toHaveAttribute('data-state', 'online');
  const screen = page.getByRole('region', {name: '播放器屏幕'});
  await screen.getByRole('button', {name: '音乐', exact: true}).click();
  await screen.getByRole('button', {name: '专辑', exact: true}).click();
  await expect(screen.getByRole('button', {name: 'OSS 测试专辑'})).toBeVisible();

  const ping = calls.find(url => url.pathname.endsWith('/ping.view'));
  const albums = calls.find(url => url.pathname.endsWith('/getAlbumList2.view'));
  expect(ping?.hostname).toBe('direct.example.test');
  expect(ping.searchParams.get('u')).toBe('oss-listener');
  expect(ping.searchParams.get('s')).toMatch(/^[a-f0-9]{32}$/);
  expect(ping.searchParams.get('t')).toMatch(/^[a-f0-9]{32}$/);
  expect(albums?.searchParams.get('t')).toBe(ping.searchParams.get('t'));
  expect(ping.searchParams.has('p')).toBe(false);
  expect(calls.some(url => url.pathname.startsWith('/api/music/'))).toBe(false);
});
