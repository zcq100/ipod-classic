import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {musicSourceConfig} from '../scripts/music-source-config.mjs';
import {mkdtemp, readFile, readdir, rename, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {pathToFileURL} from 'node:url';

const token = '0123456789abcdef0123456789abcdef';
const marker = 'NEVER_INCLUDE_THIS_TEST_VALUE_IN_BROWSER_ASSETS';
const env = {
  ...process.env,
  VITE_MUSIC_SOURCE: '',
  VITE_SUBSONIC_URL: 'https://subsonic.example.test/music',
  VITE_SUBSONIC_USER: 'demo-user-for-build-test',
  VITE_SUBSONIC_PASSWORD: marker,
  SUBSONIC_URL: 'https://direct.example.test/navidrome',
  SUBSONIC_USER: 'direct-listener',
  SUBSONIC_PASSWORD: marker,
};

function build(output, mode, analyticsToken, source = mode === 'worker' ? 'proxy' : 'demo') {
  execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--mode', mode, '--outDir', output], {
    env: {...env, VITE_MUSIC_SOURCE: source, VITE_CF_ANALYTICS_TOKEN: analyticsToken},
  });
}

async function builtScripts(output) {
  const scripts = (await readdir(join(output, 'assets'))).filter(name => name.endsWith('.js'));
  return (await Promise.all(scripts.map(name => readFile(join(output, 'assets', name), 'utf8')))).join('\n');
}

test('静态产物支持子目录，公开预填配置不会携带密码，未设置跟踪标识时不注入脚本', async () => {
  const output = await mkdtemp(join(tmpdir(), 'pocket-static-test-'));
  try {
    build(output, 'production', '');
    const html = await readFile(join(output, 'index.html'), 'utf8');
    assert.match(html, /src="\.\/assets\//);
    assert.doesNotMatch(html, /cloudflareinsights|data-cf-beacon/);
    const js = await builtScripts(output);
    assert.ok(js.includes(env.VITE_SUBSONIC_URL) && js.includes(env.VITE_SUBSONIC_USER));
    assert.ok(!js.includes(marker) && !js.includes(env.SUBSONIC_URL));
    assert.ok((await readFile(join(output, 'tracks', 'session-0.mp3'))).length > 0);
  } finally { await rm(output, {recursive: true}); }
});

test('OSS 直连构建将密码转换为 Subsonic 认证参数，不打包明文', async () => {
  const output = await mkdtemp(join(tmpdir(), 'pocket-direct-test-'));
  try {
    build(output, 'production', '', 'direct');
    const js = await builtScripts(output);
    assert.ok(js.includes(env.SUBSONIC_URL) && js.includes(env.SUBSONIC_USER));
    assert.ok(!js.includes(marker));
    const auth = /salt:["'`]([a-f0-9]{32})["'`],token:["'`]([a-f0-9]{32})["'`]/.exec(js);
    assert.ok(auth, '产物应包含直连用的认证参数');
    assert.equal(auth[2], createHash('md5').update(marker + auth[1]).digest('hex'));
  } finally { await rm(output, {recursive: true}); }
});

test('直连可以复用现有 salt 和 token，凭证不全时停止构建', () => {
  const config = {...env, VITE_MUSIC_SOURCE: 'direct', SUBSONIC_PASSWORD: '', SUBSONIC_SALT: 'existing-test-salt'};
  const token = createHash('md5').update('fixture-only' + config.SUBSONIC_SALT).digest('hex');
  assert.deepEqual(musicSourceConfig({...config, SUBSONIC_TOKEN: token}).auth, {salt: config.SUBSONIC_SALT, token});
  assert.throws(() => musicSourceConfig(config), /直连模式需要 SUBSONIC_PASSWORD/);
});

test('Worker 提供带跟踪配置的静态资源和 Range 响应，代理凭据仍从运行环境读取', async t => {
  const output = await mkdtemp(join(tmpdir(), 'pocket-worker-test-'));
  try {
    build(output, 'worker', token);
    execFileSync(process.execPath, ['scripts/build-worker.mjs', output]);
    // 临时目录没有 package.json，测试用 .mjs 后缀明确指定 ESM。
    const artifact = join(output, 'server', 'test-worker.mjs');
    await rename(join(output, 'server', 'index.js'), artifact);
    const {default: worker} = await import(pathToFileURL(artifact));
    const request = (path, init) => new Request('https://player.example.test' + path, init);
    const home = await worker.fetch(request('/'), {});
    const html = await home.text();
    assert.equal(home.status, 200);
    assert.match(html, /https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js/);
    assert.match(html, new RegExp(token));
    const grain = (await readdir(join(output, 'assets'))).find(name => /^aluminum-grain-.+\.webp$/.test(name));
    assert.ok(grain);
    assert.doesNotMatch(html, /aluminum-grain/);
    const texture = await worker.fetch(request(`/assets/${grain}`), {});
    assert.equal(texture.status, 200);
    assert.equal(texture.headers.get('content-type'), 'image/webp');
    const [, entry] = /src="\.([^"]+\.js)"/.exec(html);
    const app = await worker.fetch(request(entry), {});
    assert.equal(app.status, 200);
    assert.match(app.headers.get('content-type'), /javascript/);
    assert.ok(!(await app.text()).includes(marker));
    const audio = await worker.fetch(request('/tracks/session-0.mp3', {headers: {Range: 'bytes=0-63'}}), {});
    assert.equal(audio.status, 206);
    assert.match(audio.headers.get('content-range'), /^bytes 0-63\//);
    assert.equal((await audio.arrayBuffer()).byteLength, 64);
    const head = await worker.fetch(request('/tracks/session-0.mp3', {method: 'HEAD'}), {});
    assert.equal(head.headers.get('content-type'), 'audio/mpeg');
    assert.equal((await head.arrayBuffer()).byteLength, 0);
    assert.equal((await worker.fetch(request('/api/music/ping'), {})).status, 401);
    assert.equal((await worker.fetch(request('/api/music/ping', {headers: {'x-custom-auth': 'visitor'}}), {
      PROXY_AUTH_HEADER: 'x-custom-auth',
    })).status, 503);
    const identity = {'oai-authenticated-user-id': 'test-identity'};
    assert.equal((await worker.fetch(request('/api/music/ping', {headers: identity}), {})).status, 503);
    const upstream = t.mock.method(globalThis, 'fetch', () => Response.json({'subsonic-response': {status: 'ok'}}));
    const bound = {
      SUBSONIC_URL: env.VITE_SUBSONIC_URL,
      SUBSONIC_USER: 'worker-user', SUBSONIC_SALT: 'test-salt', SUBSONIC_TOKEN: 'test-token',
    };
    const response = await worker.fetch(request('/api/music/ping', {headers: identity}), bound);
    assert.equal(response.status, 200);
    assert.equal((await worker.fetch(request('/api/music/ping'), {...bound, PROXY_AUTH_REQUIRED: 'false'})).status, 200);
    const [url] = upstream.mock.calls[0].arguments;
    assert.equal(url.pathname, '/music/rest/ping.view');
    assert.equal(url.searchParams.get('u'), 'worker-user');
    assert.equal(url.searchParams.get('t'), 'test-token');
  } finally { await rm(output, {recursive: true}); }
});
