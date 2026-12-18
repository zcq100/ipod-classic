import {createServer} from 'vite';

const port = Number(process.argv[2]);
const server = await createServer({
  cacheDir: `node_modules/.vite-e2e-${port}`,
  server: {host: '127.0.0.1', port, strictPort: true},
});
await server.listen();
