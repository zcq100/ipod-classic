# Pocket Stereo

[English](README.md) · **简体中文**

复现 2009 年末款 160 GB iPod classic 的浏览器播放器。React 渲染 LCD 和播放器界面，React Three Fiber 在 Three.js 中建模机身，缺少 WebGL 2 时回退到 CSS 机身；支持的显示器会自动启用 HDR。几何尺寸参考 [Apple 官方规格](https://support.apple.com/en-ca/112601)。

> 非官方爱好者项目，与 Apple Inc. 无从属或背书关系。iPod 和 Apple 标志是 Apple Inc. 的商标。

![银色 iPod classic 正在播放 Blue Hour](docs/screenshots/now-playing.webp)

| 黑色机身 · Cover Flow | 不锈钢背面 |
| :---: | :---: |
| ![黑色 iPod classic 的 Cover Flow 界面](docs/screenshots/cover-flow.webp) | ![带刻印的不锈钢背面](docs/screenshots/rear.webp) |

## 快速开始

需要 Node.js 20.19+（20.x）或 22.12+。

```sh
npm ci
npm run dev
```

`npm run build` 会在 `dist/` 生成静态站点，支持部署在域名根目录或子目录。`.github/workflows/pages.yml` 会把 `demo` 模式的静态版部署到 GitHub Pages：<https://zcq100.github.io/ipod-classic/>（需在仓库 Pages 设置中将 Source 选为 **GitHub Actions**）。

## 音乐源

在机身屏幕的 **设置 → 音乐源设置** 中连接 Subsonic / Navidrome。客户端使用 Subsonic 1.16.1 的 token + salt 认证，手动填写的凭证只保留在当前页面会话中。跨域部署时需在音乐服务器侧允许页面的 Origin；HTTPS 页面需要 HTTPS 音乐源。

构建配置见 `.env.example`：

| 变量 | 用途 |
| --- | --- |
| `VITE_MUSIC_SOURCE` | `demo`（内置试听，静态版默认）、`direct`（浏览器直连 Subsonic）或 `proxy`（同源 `/api/music/`，Worker 版默认） |
| `VITE_SUBSONIC_URL`、`VITE_SUBSONIC_USER` | 可选，预填连接表单 |
| `VITE_CF_ANALYTICS_TOKEN` | 可选，Cloudflare Web Analytics 站点标识，留空不加载 |

`npm run build:worker` 会在 `dist/server/index.js` 生成包含音乐代理的单文件 Worker，需要受信任的入口注入 `PROXY_AUTH_HEADER`（默认 `oai-authenticated-user-id`），详见 [SECURITY.md](SECURITY.md)。`npm run deploy:oss` 是可选的阿里云 OSS 部署脚本。

## 项目结构

- `src/components/` — LCD 菜单、Cover Flow、正在播放页和封面
- `src/device/` — 3D 场景、机身几何、材质和 CSS 回退
- `src/player/` — 菜单导航、转盘输入、播放队列和状态恢复
- `src/music/` — Subsonic 客户端、封面和本地播放列表

## 测试

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

HDR 像素读回测试需要 WebGPU 适配器，不可用时自动跳过。

## 参与贡献

见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 许可证

[MIT](LICENSE) © zcq100。MIT 许可覆盖项目代码和原创素材；第三方素材不在此列：Arimo 字体（Apache-2.0，见 `public/licenses/`）、Andreas Mischok 拍摄的 Forest Slope HDR（[Poly Haven](https://polyhaven.com/a/forest_slope)，CC0），以及背壳刻印中的 Apple 商标与商业外观。依赖许可证会输出到构建产物的 `licenses/` 目录。
