import md5 from 'blueimp-md5';

export function createSubsonic(server, username, password) {
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0')).join('');
  return createSubsonicWithToken(server, username, {salt, token: md5(password + salt)});
}

export function createSubsonicWithToken(server, username, {salt, token}) {
  const base = new URL(server);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password ||
      base.search || base.hash) {
    throw new Error('请输入 HTTP 或 HTTPS 服务地址，可包含部署子路径。');
  }
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
  if (location.protocol === 'https:' && base.protocol === 'http:' && !loopback) {
    throw new Error('当前页面使用 HTTPS，请填写 HTTPS 音乐服务器地址。');
  }
  base.pathname = base.pathname.replace(/\/+$/, '').replace(/\/rest$/, '') + '/rest/';
  const auth = {u: username, t: token, s: salt, v: '1.16.1', c: 'PocketStereo', f: 'json'};

  function url(endpoint, params = {}) {
    const target = new URL(endpoint + '.view', base);
    target.search = new URLSearchParams({...auth, ...params});
    return target.href;
  }

  const playbackKey = 'direct:' + md5(JSON.stringify([base.href, username]));
  return {request: (endpoint, params) => request(url(endpoint, params)), url, host: base.host, playbackKey};
}

export function defaultSubsonic() {
  function url(endpoint, params = {}) {
    const target = new URL('/api/music/' + endpoint, location.origin);
    target.search = new URLSearchParams(params);
    return target.href;
  }
  return {request: (endpoint, params) => request(url(endpoint, params)), url, host: '默认 Subsonic', playbackKey: 'proxy'};
}

async function request(target) {
  let response;
  try {
    response = await fetch(target, {
      signal: AbortSignal.timeout(12000), cache: 'no-store', referrerPolicy: 'no-referrer',
      redirect: 'error',
    });
  } catch {
    throw new Error('服务无法访问。请检查地址、HTTPS 和服务端 CORS 设置。');
  }
  const payload = await response.json().catch(() => null);
  const result = payload?.['subsonic-response'];
  if (result?.status !== 'ok') {
    throw new Error(result?.error?.message || (response.ok ? '该地址未返回有效的 Subsonic API 响应。' : '服务器返回 HTTP ' + response.status));
  }
  return result;
}
