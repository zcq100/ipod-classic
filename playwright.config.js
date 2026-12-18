import {defineConfig} from '@playwright/test';

const baseURL = 'http://127.0.0.1:4175';

export default defineConfig({
  testDir: 'tests/e2e',
  use: {
    baseURL,
    browserName: 'chromium',
    viewport: {width: 1280, height: 850},
    launchOptions: {args: ['--use-gl=angle', '--use-angle=swiftshader']},
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node tests/e2e/serve.mjs 4175',
      url: baseURL,
      env: {VITE_MUSIC_SOURCE: 'demo', VITE_SUBSONIC_URL: 'https://music.example.test/library', VITE_SUBSONIC_USER: 'pocket-demo'},
    },
    {
      command: 'node tests/e2e/serve.mjs 4176',
      url: 'http://127.0.0.1:4176',
      env: {
        VITE_MUSIC_SOURCE: 'direct', SUBSONIC_URL: 'https://direct.example.test/navidrome',
        SUBSONIC_USER: 'oss-listener', SUBSONIC_PASSWORD: 'test-only-direct-password',
      },
    },
  ],
});
