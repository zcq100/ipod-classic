import {mkdir, readFile, readdir, writeFile} from 'node:fs/promises';
import {extname, join} from 'node:path';

const output = process.argv[2] ?? 'dist';

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8',
  '.hdr': 'application/octet-stream', '.svg': 'image/svg+xml', '.webp': 'image/webp',
};
const assets = {};
async function embed(directory, prefix = '') {
  const entries = await readdir(directory, {withFileTypes: true});
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const file = directory + '/' + entry.name;
    const name = prefix + '/' + entry.name;
    if (entry.isDirectory() && name !== '/server') await embed(file, name);
    const type = types[extname(entry.name)];
    if (entry.isFile() && type) assets[name] = [type, (await readFile(file)).toString('base64')];
  }
}

await embed(output);
await mkdir(join(output, 'server'), {recursive: true});
const worker = await readFile(new URL('../worker/index.mjs', import.meta.url), 'utf8');
await writeFile(join(output, 'server/index.js'), 'const assets = ' + JSON.stringify(assets) + ';\n' + worker);
