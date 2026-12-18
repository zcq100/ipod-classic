# Contributing

Thanks for your interest in Pocket Stereo.

## Development

Requirements: Node.js 20.19+ (20.x) or 22.12+.

```sh
npm ci
npm run dev
```

Run the unit tests and, if needed, the end-to-end tests:

```sh
npm test
npx playwright install chromium
npm run test:e2e
```

## Before opening a pull request

- Keep changes focused and describe the motivation in the PR.
- Run `npm test`, `npm run build` and `npm run test:e2e` (HDR tests skip
  automatically when the environment has no WebGPU adapter).
- Update the README (English `README.md` and Chinese `README.zh-CN.md`) when
  you change user-facing behavior, configuration or deployment steps.
- Do not commit `.env.local`, credentials, temporary screenshots or test output.
- New assets must state their source and license; do not add third-party
  copyrighted media without permission.

## Reporting security issues

Please follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
