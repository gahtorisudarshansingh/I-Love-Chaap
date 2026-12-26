// Opens the site on this computer. Only needed for previewing; real hosting does this for you.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const root = fileURLToPath(new URL('.', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2', '.bin': 'application/octet-stream',
};
const packed = new Set(['.html', '.css', '.js', '.json', '.svg', '.bin']);

function serve(port) {
  const server = createServer(async (request, response) => {
    const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
    const file = join(root, path || 'index.html');
    if (!file.startsWith(root)) { response.writeHead(403).end(); return; }
    try {
      let body = await readFile(file);
      const kind = extname(file);
      const headers = { 'Content-Type': types[kind] || 'application/octet-stream', 'Cache-Control': 'no-cache' };
      if (packed.has(kind) && /gzip/.test(request.headers['accept-encoding'] || '')) { body = gzipSync(body); headers['Content-Encoding'] = 'gzip'; }
      response.writeHead(200, headers).end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  });
  server.on('error', () => serve(port + 1));
  server.listen(port, '127.0.0.1', () => {               // this computer only, so Windows has nothing to ask
    const address = `http://localhost:${port}/`;
    console.log(`I Love Chaap is open at ${address}\nLeave this window open while you look at the site.`);
    if (!process.argv.includes('--quiet')) exec(process.platform === 'win32' ? `start "" ${address}` : `open ${address}`);
  });
}
serve(Number(process.env.PORT) || 8180);
