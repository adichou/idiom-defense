#!/usr/bin/env -S node --experimental-strip-types
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lookup } from 'mrmime';
import fs from 'litenvi-node/lite-fs.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';

const [command, outDir = 'dist'] = process.argv.slice(2);
const projectRoot = fileURLToPath(new URL('../', import.meta.url));

type RequestListener = NonNullable<Parameters<typeof liteServer.createServer>[1]>;

function f_serveAsset(root: string, ...[request, response]: Parameters<RequestListener>): void {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.statusCode = 405;
    response.setHeader('Allow', 'GET, HEAD');
    response.end();
    return;
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(request.url ?? '/', 'http://127.0.0.1').pathname);
  } catch {
    response.statusCode = 400;
    response.end();
    return;
  }

  let filename: string;
  try {
    filename = fs.realpathSync(resolve(root, pathname === '/' ? 'index.html' : `.${pathname}`));
  } catch {
    response.statusCode = 404;
    response.end();
    return;
  }

  if (!filename.startsWith(root + sep) || !fs.statSync(filename).isFile()) {
    response.statusCode = 404;
    response.end();
    return;
  }

  const body = fs.readFileSync(filename);
  response.setHeader('Content-Type', lookup(filename) || 'application/octet-stream');
  response.setHeader('Content-Length', body.length);
  response.end(request.method === 'HEAD' ? undefined : body);
}

if (command === 'serve') {
  const root = fs.realpathSync(resolve(projectRoot, outDir));
  const server = liteServer.createServer((request, response) => f_serveAsset(root, request, response));
  server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
    const address = server.address();
    if (address && typeof address !== 'string') console.log(`http://127.0.0.1:${address.port}/`);
  });
} else {
  console.log('用法：idiom-defense serve [构建目录]\n在 127.0.0.1 上预览构建后的游戏，默认目录为 dist。');
  if (command && command !== '--help') process.exitCode = 1;
}
