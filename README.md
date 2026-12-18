# Pocket Stereo

**English** · [简体中文](README.zh-CN.md)

A browser recreation of the late-2009 160 GB iPod classic. React renders the LCD and player UI; React Three Fiber models the chassis in Three.js, with a CSS fallback when WebGL 2 is unavailable. HDR output is enabled automatically on supported displays. Built with [Apple's published specs](https://support.apple.com/en-ca/112601) as a reference.

> Unofficial fan project. Not affiliated with or endorsed by Apple Inc. iPod and the Apple logo are trademarks of Apple Inc.

![Silver iPod classic playing Blue Hour](docs/screenshots/now-playing.webp)

| Black · Cover Flow | Stainless-steel back |
| :---: | :---: |
| ![Black iPod classic in Cover Flow](docs/screenshots/cover-flow.webp) | ![Stainless-steel back with engraving](docs/screenshots/rear.webp) |

## Quick start

Requires Node.js 20.19+ (20.x) or 22.12+.

```sh
npm ci
npm run dev
```

`npm run build` outputs a static site in `dist/` that works at a domain root or subdirectory. A `demo` build is deployed to GitHub Pages at <https://zcq100.github.io/ipod-classic/> via `.github/workflows/pages.yml` (set Pages source to **GitHub Actions**).

## Music source

Connect to Subsonic / Navidrome in **Settings → Music source settings** on the device screen. The client uses Subsonic 1.16.1 token + salt auth; manual credentials stay in memory for the session. For cross-origin deployments, allow the page's Origin on the music server; HTTPS pages need an HTTPS music source.

Build configuration is documented in `.env.example`:

| Variable | Purpose |
| --- | --- |
| `VITE_MUSIC_SOURCE` | `demo` (built-in tracks, default for static builds), `direct` (browser connects to Subsonic) or `proxy` (same-origin `/api/music/`, default for Worker builds) |
| `VITE_SUBSONIC_URL`, `VITE_SUBSONIC_USER` | Optional prefill for the connection form |
| `VITE_CF_ANALYTICS_TOKEN` | Optional Cloudflare Web Analytics token; empty disables analytics |

`npm run build:worker` produces a single-file Worker at `dist/server/index.js` with a music proxy. It requires a trusted gateway to inject `PROXY_AUTH_HEADER` (default `oai-authenticated-user-id`); see [SECURITY.md](SECURITY.md). `npm run deploy:oss` is an optional Aliyun OSS helper.

## Project structure

- `src/components/` — LCD menus, Cover Flow, Now Playing and artwork
- `src/device/` — 3D scene, chassis geometry, materials and CSS fallback
- `src/player/` — menu navigation, wheel input, playback queue and state restore
- `src/music/` — Subsonic client, artwork and local playlists

## Testing

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

The HDR readback test needs a WebGPU adapter and skips automatically when none is available.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © zcq100. The MIT license covers project code and original assets. Third-party assets are excluded: Arimo font (Apache-2.0, `public/licenses/`), Forest Slope HDR by Andreas Mischok ([Poly Haven](https://polyhaven.com/a/forest_slope), CC0), and Apple trademarks/trade dress in the back engraving. Dependency licenses are emitted under `licenses/` in the build output.
