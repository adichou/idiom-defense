#!/usr/bin/env -S node --experimental-strip-types
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';

const [command, outDir = 'dist'] = process.argv.slice(2);
const projectRoot = fileURLToPath(new URL('../', import.meta.url));

type RequestListener = NonNullable<Parameters<typeof liteServer.createServer>[1]>;

// 构建产物的 Content-Type 按扩展名静态映射：bin 只服务本项目的构建输出（html/js/css/json 与
// 图片、音频、字体），不引第三方 mime 依赖——生产代码的依赖须进 dependencies，而该依赖的
// 消费方只有本 bin（依赖面收敛见 BUG-20261218-001）。
const f_MIME: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.map': 'application/json',
  '.txt': 'text/plain',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

// 私有：按文件扩展名取 Content-Type，无扩展名或未知扩展名回落二进制流。
function f_contentType(filename: string): string {
  const dot = filename.lastIndexOf('.');
  if (dot <= 0) return 'application/octet-stream';
  return f_MIME[filename.slice(dot).toLowerCase()] ?? 'application/octet-stream';
}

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
  response.setHeader('Content-Type', f_contentType(filename));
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
