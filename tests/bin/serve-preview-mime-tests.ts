import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { once } from 'node:events';
import fs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import { register } from 'node:module';
import path from 'node:path';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

// 工作区运行时依赖目录在项目根之外（多工作区共享 node_modules 符号链接，worktree 根没有
// 项目内 node_modules），不加入 lite-fs 排除清单会被内存卷遮蔽，npm 本地链接安装的依赖
// 自检将找不到 litenvi-node（与 serve-preview-help-tests / tests/ui/support/preview.ts 同口径）。
// 目录查找沿固定三层展开，不写无界循环。
function f_sharedNodeModules(root: string): string {
  const ancestors = [root, path.dirname(root), path.dirname(path.dirname(root))];
  const hit = ancestors.find((directory) => fs.existsSync(path.join(directory, 'node_modules', 'litenvi-node')));
  assert.ok(hit, '未找到装好 litenvi-node 的 node_modules');
  return path.join(hit, 'node_modules');
}

// 纯 node:test 进程没有 --experimental-strip-types 与 tsx 管线，虚拟 Node 以 import 加载
// scripts/serve-preview.ts（bin 声明入口）时需要类型剥离。这里以 data: 模块内联注册 loader
// hook：hook 源码随本文件可读，通过 import.meta.resolve 注入 vite 与 litenvi 门面的绝对地址
// （data: 模块没有层级基准，裸说明符不可用）。语义与 bin shebang 的
// --experimental-strip-types 一致：只剥类型标注，不改业务代码。
const f_hookSource = `
import { transformWithEsbuild } from '${import.meta.resolve('vite')}';
import fs from '${import.meta.resolve('litenvi-node/lite-fs.mjs')}';
import { fileURLToPath } from '${import.meta.resolve('node:url')}';
export async function load(fileUrl, context, nextLoad) {
  const url = new URL(fileUrl);
  if (!/\\.(ts|mts)$/.test(url.pathname)) return nextLoad(fileUrl, context);
  const code = fs.readFileSync(fileURLToPath(url), 'utf8');
  const transformed = await transformWithEsbuild(code, url.pathname, { loader: 'ts', format: 'esm' });
  return { format: 'module', source: transformed.code, shortCircuit: true };
}
`;
register(`data:text/javascript,${encodeURIComponent(f_hookSource)}`, import.meta.url);

/**
 * 场景：serve-preview 的 Content-Type 映射恢复由 mrmime 提供（撤销内联静态扩展名表），
 *       mrmime 认识而静态表没有的扩展名（如 .mp4）必须返回真实 MIME，不得回落二进制流。
 * 输入：虚拟全局安装项目 bin（scripts/serve-preview.ts）后以 serve 模式启动，夹具目录里放
 *       clip.mp4 与 page.html，经内存 HTTP 各请求一次，读取响应状态码与 Content-Type。
 * 预期：clip.mp4 → video/mp4（mrmime 独有映射，静态表实现会回落 application/octet-stream，
 *       恢复 mrmime 前本断言红）；page.html → text/html；两请求状态码均为 200。
 * 单号：BUG-20261218-002
 */
test('预览 bin 的 Content-Type 映射由 mrmime 提供', async function testPreviewBinContentTypeComesFromMrmime() {
  // 夹具建在系统临时目录（真实磁盘）：先在未 mock 侧建目录写文件，再挂 mock 并把目录
  // 两个路径形态（tmpdir 原样与 realpath）都列入排除，serve 入口 realpath 后读取仍落真实侧。
  const fixtureDir = fs.mkdtempSync(join(liteOs.tmpdir(), 'serve-preview-mime-'));
  const fixtureReal = fs.realpathSync(fixtureDir);
  fs.writeFileSync(join(fixtureDir, 'clip.mp4'), 'fake mp4 bytes');
  fs.writeFileSync(join(fixtureDir, 'page.html'), '<!doctype html>');
  fs.t_mock({ exclude: [projectRoot, f_sharedNodeModules(projectRoot), fixtureDir, fixtureReal] });
  childProcess.t_mock();
  liteServer.t_mock();
  liteHttp.t_mock();
  t_installNode();
  let server: ReturnType<typeof childProcess.spawn> | undefined;
  try {
    const prefix = '/mock/idiom-defense-install';
    const install = childProcess.spawnSync('npm', ['install', '-g', projectRoot, '--prefix', prefix], { cwd: projectRoot, encoding: 'utf8' });
    assert.equal(install.status, 0, `虚拟安装失败：${install.stderr}`);
    server = childProcess.spawn('idiom-defense', ['serve', fixtureDir], {
      cwd: projectRoot,
      env: { PATH: `${prefix}/bin`, PORT: '0' },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stderr = '';
    server.stderr!.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    const closed = childProcess.waitForClose(server);
    // 就绪输出只用于同步，端口由服务门面提供；提前退出按失败处理并带回 stderr。
    await Promise.race([
      once(server.stdout!, 'data', { signal: AbortSignal.timeout(30_000) }),
      closed.then(({ code }) => { throw new Error(stderr || `预览命令提前退出：${code}`); }),
    ]);
    const port = liteServer.t_port();
    assert.ok(port, '预览服务应绑定本地端口');

    // 预期 1：静态表没有、mrmime 独有的 .mp4 必须映射 video/mp4（恢复 mrmime 前此处红）
    const mp4 = await f_fetchResponse(port, '/clip.mp4');
    assert.equal(mp4.statusCode, 200, '请求 /clip.mp4 应返回 200');
    assert.equal(
      mp4.contentType,
      'video/mp4',
      'serve-preview 应经 mrmime 把 .mp4 映射为 video/mp4（静态表口径会回落 application/octet-stream）',
    );
    // 预期 2：常规扩展名的映射保持正确（两种实现都覆盖的类型不得回退）
    const html = await f_fetchResponse(port, '/page.html');
    assert.equal(html.statusCode, 200, '请求 /page.html 应返回 200');
    assert.equal(html.contentType, 'text/html', 'serve-preview 应把 .html 映射为 text/html');
  } finally {
    server?.kill();
    if (server) {
      await Promise.race([
        childProcess.waitForClose(server).then(() => undefined, () => undefined),
        new Promise((resolve) => { AbortSignal.timeout(5_000).addEventListener('abort', resolve, { once: true }); }),
      ]);
    }
    childProcess.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    fs.t_unmock();
    fs.rmSync(fixtureDir, { recursive: true, force: true });
  }
});

// 私有：向预览服务发一次 GET，取回状态码与 Content-Type 头；响应体不参与断言，读到结束即弃。
async function f_fetchResponse(port: number, requestPath: string): Promise<{ statusCode: number | undefined; contentType: string | string[] | undefined }> {
  return new Promise((resolve, reject) => {
    const request = liteHttp.get(`http://127.0.0.1:${port}${requestPath}`, (response) => {
      response.resume();
      response.on('end', () => resolve({ statusCode: response.statusCode, contentType: response.headers?.['content-type'] }));
    });
    request.on('error', reject);
  });
}
