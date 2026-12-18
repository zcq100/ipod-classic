import {createHash, randomBytes} from 'node:crypto';

export const musicSourceEnvKeys = [
  'VITE_MUSIC_SOURCE', 'VITE_SUBSONIC_URL', 'VITE_SUBSONIC_USER',
  'SUBSONIC_URL', 'SUBSONIC_USER', 'SUBSONIC_PASSWORD', 'SUBSONIC_SALT', 'SUBSONIC_TOKEN',
];

export function musicSourceConfig(env) {
  const mode = env.VITE_MUSIC_SOURCE?.trim() || 'demo';
  if (!['demo', 'direct', 'proxy'].includes(mode)) throw new Error('VITE_MUSIC_SOURCE 必须为 demo、direct 或 proxy。');
  if (mode !== 'direct') return {
    mode,
    server: env.VITE_SUBSONIC_URL?.trim() ?? '',
    username: env.VITE_SUBSONIC_USER?.trim() ?? '',
  };

  const server = env.SUBSONIC_URL?.trim() ?? '';
  const username = env.SUBSONIC_USER?.trim() ?? '';
  const url = URL.canParse(server) ? new URL(server) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash || !username) {
    throw new Error('直连模式需要有效的 SUBSONIC_URL 和 SUBSONIC_USER，地址可包含子路径，但不能含凭证、查询串或片段。');
  }

  let salt = env.SUBSONIC_SALT?.trim();
  let token = env.SUBSONIC_TOKEN?.trim();
  if (env.SUBSONIC_PASSWORD) {
    salt = randomBytes(16).toString('hex');
    token = createHash('md5').update(env.SUBSONIC_PASSWORD + salt, 'utf8').digest('hex');
  }
  if (!salt || !/^[0-9a-f]{32}$/i.test(token ?? '')) {
    throw new Error('直连模式需要 SUBSONIC_PASSWORD，或一组 SUBSONIC_SALT 和 SUBSONIC_TOKEN。');
  }
  // 直连协议要求浏览器持有 token 和 salt，但不需要构建用的明文密码。
  return {mode, server, username, auth: {salt, token}};
}
