import {spawnSync} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build, loadEnv} from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));

export function readOssDeployment(env) {
  const url = env.OSS_DEPLOY_URL?.trim().replace(/\/+$/, '') ?? '';
  const target = /^oss:\/\/([a-z0-9][a-z0-9-]{1,61}[a-z0-9])(?:\/([^?#\\\s]+))?$/.exec(url);
  if (!target || target[2]?.split('/').some(segment => ['', '.', '..'].includes(segment))) {
    throw new Error('请将 OSS_DEPLOY_URL 设置为 oss://bucket 或 oss://bucket/prefix。');
  }
  const profile = env.OSS_DEPLOY_PROFILE?.trim();
  const endpoint = env.OSS_DEPLOY_ENDPOINT?.trim();
  const options = [];
  if (profile) options.push(`--profile=${profile}`);
  if (endpoint) options.push(`--endpoint=${endpoint}`);
  return {url, options};
}

function aliyun(args) {
  const result = spawnSync('aliyun', args, {stdio: 'inherit'});
  if (result.error?.code === 'ENOENT') throw new Error('未找到 aliyun CLI，请先安装并配置认证。');
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`aliyun 执行失败（${result.signal ?? `退出码 ${result.status}`}）。`);
}

export function uploadStaticSite(output, {url, options}, run = aliyun) {
  // 先上传资源，再替换入口；若前一步失败，旧入口继续服务。
  run(['oss', 'cp', `${output}/`, `${url}/`, '--recursive', '--force', '--exclude', 'index.html',
    '--disable-ignore-error', '--disable-all-symlink', '--disable-dir-object', ...options]);
  run(['oss', 'cp', join(output, 'index.html'), `${url}/index.html`, '--force', '--meta', 'Cache-Control:no-cache', ...options]);
}

async function main(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--dry-run')) throw new Error('用法：npm run deploy:oss -- [--dry-run]');
  const config = readOssDeployment(loadEnv('production', root, 'OSS_DEPLOY_'));
  if (args[0] === '--dry-run') {
    console.log(`将静态构建上传到 ${config.url}/，最后上传 index.html。不会构建、上传或删除远程文件。`);
    return;
  }
  aliyun(['version']);
  const output = await mkdtemp(join(tmpdir(), 'pocket-stereo-oss-'));
  try {
    // 使用独立的静态产物目录，避免误上传旧构建、Worker 或本地配置。
    await build({root, mode: 'production', build: {outDir: output, emptyOutDir: false}});
    uploadStaticSite(output, config);
    console.log('OSS 静态网站部署完成。');
  } finally { await rm(output, {recursive: true, force: true}); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { await main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
