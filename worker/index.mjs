const endpoints = new Set([
  'ping', 'getAlbum', 'getAlbumList2', 'getArtist', 'getArtists', 'getPlaylist',
  'getPlaylists', 'getRandomSongs', 'search3', 'getCoverArt', 'stream',
]);
const queryKeys = new Set(['id', 'type', 'size', 'offset', 'query', 'songCount', 'songOffset', 'albumCount', 'artistCount']);

function subsonicError(message, status) {
  return Response.json({'subsonic-response': {status: 'failed', error: {message}}}, {
    status, headers: {'Cache-Control': 'private, no-store'},
  });
}

function authPolicy(env) {
  const header = env.PROXY_AUTH_HEADER?.trim() || 'oai-authenticated-user-id';
  const required = (env.PROXY_AUTH_REQUIRED ?? 'true').trim().toLowerCase() !== 'false';
  return {header, required};
}

async function music(request, env, url) {
  // Sites dispatch supplies identity for signed-in visitors to the private site.
  const {header, required} = authPolicy(env);
  if (required && !request.headers.get(header)) return new Response(null, {status: 401});
  const endpoint = url.pathname.slice('/api/music/'.length);
  if (!endpoints.has(endpoint)) return new Response(null, {status: 404});
  if (!env.SUBSONIC_URL || !env.SUBSONIC_USER || !env.SUBSONIC_SALT || !env.SUBSONIC_TOKEN) {
    return subsonicError('默认音乐源尚未配置。', 503);
  }
  const upstream = new URL(env.SUBSONIC_URL);
  upstream.pathname = upstream.pathname.replace(/\/+$/, '').replace(/\/rest$/, '') + '/rest/' + endpoint + '.view';
  upstream.search = '';
  for (const [key, value] of url.searchParams) {
    if (queryKeys.has(key)) upstream.searchParams.set(key, value);
  }
  for (const [key, value] of Object.entries({
    u: env.SUBSONIC_USER, s: env.SUBSONIC_SALT, t: env.SUBSONIC_TOKEN,
    v: '1.16.1', c: 'PocketStereo', f: 'json',
  })) upstream.searchParams.set(key, value);
  const headers = new Headers();
  const range = request.headers.get('Range');
  if (range && endpoint === 'stream') headers.set('Range', range);
  try {
    const result = await fetch(upstream, {method: request.method, headers, redirect: 'error'});
    const outgoing = new Headers({'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'});
    for (const key of ['Content-Type', 'Accept-Ranges', 'Content-Range']) {
      if (result.headers.has(key)) outgoing.set(key, result.headers.get(key));
    }
    return new Response(result.body, {status: result.status, headers: outgoing});
  } catch {
    return subsonicError('默认音乐服务器暂时无法访问。', 502);
  }
}

function serveAsset(request, pathname) {
  const asset = assets[pathname === '/' ? '/index.html' : pathname];
  if (!Array.isArray(asset)) return new Response(null, {status: 404});
  const [type, encoded] = asset;
  let bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
  const headers = new Headers({'Content-Type': type, 'X-Content-Type-Options': 'nosniff'});
  if (type === 'audio/mpeg') headers.set('Accept-Ranges', 'bytes');
  let status = 200;
  const range = type === 'audio/mpeg' && request.headers.get('Range');
  if (range) {
    const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
    const total = bytes.length;
    const start = parts?.[1] ? Number(parts[1]) : Math.max(0, total - Number(parts?.[2]));
    const end = parts?.[1] && parts[2] ? Math.min(total - 1, Number(parts[2])) : total - 1;
    if (!parts || start > end || start >= total) {
      headers.set('Content-Range', 'bytes */' + total);
      return new Response(null, {status: 416, headers});
    }
    headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + total);
    bytes = bytes.subarray(start, end + 1);
    status = 206;
  }
  headers.set('Content-Length', String(bytes.byteLength));
  return new Response(request.method === 'HEAD' ? null : bytes, {status, headers});
}

export default {
  fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, {status: 405, headers: {Allow: 'GET, HEAD'}});
    }
    const url = new URL(request.url);
    return url.pathname.startsWith('/api/music/') ? music(request, env, url) : serveAsset(request, url.pathname);
  },
};
