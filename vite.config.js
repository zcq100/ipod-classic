import {defineConfig, loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
import {musicSourceConfig, musicSourceEnvKeys} from './scripts/music-source-config.mjs';

export default defineConfig(({command, mode}) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_CF_ANALYTICS_TOKEN', ...musicSourceEnvKeys]);
  const token = env.VITE_CF_ANALYTICS_TOKEN?.trim() ?? '';
  const source = musicSourceConfig(env);
  return {
    base: './',
    // 只公开明确列出的字段，不把整个构建环境交给浏览器。
    envPrefix: [],
    define: {__DEFAULT_MUSIC_SOURCE__: JSON.stringify(source)},
    plugins: [react(), {
      name: 'pocket-stereo-cloudflare-analytics',
      apply: 'build',
      transformIndexHtml() {
        if (command !== 'build' || !token) return [];
        if (!/^[\da-f]{32}$/i.test(token)) throw new Error('VITE_CF_ANALYTICS_TOKEN 必须为 32 位十六进制站点标识。');
        return [{tag: 'script', attrs: {
          defer: true,
          src: 'https://static.cloudflareinsights.com/beacon.min.js',
          'data-cf-beacon': JSON.stringify({token}),
        }, injectTo: 'body'}];
      },
    }],
    build: {
      license: {fileName: 'licenses/dependencies.txt'},
      rolldownOptions: {
        output: {codeSplitting: {groups: [
          {name: 'three-webgpu', test: /node_modules[/\\]three[/\\]build[/\\]three\.(webgpu|tsl)\./, priority: 30, includeDependenciesRecursively: false},
          {name: 'three', test: /node_modules[/\\]three[/\\]/, priority: 20},
        ]}},
      },
      // Three.js 单独按需加载，保留对其余大体积入口的构建提示。
      chunkSizeWarningLimit: 750,
    },
  };
});
