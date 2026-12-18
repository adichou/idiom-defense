import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import browser from 'litenvi-node/lite-browser.mjs';
import { build } from 'vite';

// BUG-20261217-002 SPEC-5（UC-2 开发期交付）：正式游戏构建（npm run build，生产模式）不打包
// 诊断页与诊断/观察入口——产物无 diagnostics 页面模块；serve 正式构建目录时访问
// /diagnostics.html 返回 404，游戏主页返回 200 且无 DEV 观察句柄。
test('正式构建不暴露诊断入口（serve /diagnostics.html 404）', { timeout: 240_000 }, async function testProductionBuildExcludesDiagnostics(t) {
  const projectRoot = fileURLToPath(new URL('../../', import.meta.url));
  // 临时基地放在项目外的系统临时目录（与 tests/ui/support/preview.mjs 同口径，
  // 用例被中断时也不在工作区留未跟踪目录）。
  const tmpBase = path.join(liteOs.tmpdir(), 'idiom-defense-prod-build');
  fs.mkdirSync(tmpBase, { recursive: true });
  const outDir = fs.mkdtempSync(path.join(tmpBase, 'build-'));
  let server: ReturnType<typeof childProcess.spawn> | null = null;
  let closed: ReturnType<typeof childProcess.waitForClose> | null = null;
  t.after(async () => {
    try {
      await browser.t_close();
    } catch (error) {
      console.error(`关闭浏览器失败（已忽略）：${(error as Error)?.message ?? String(error)}`);
    }
    server?.kill();
    if (closed) {
      await Promise.race([
        closed.then(() => undefined, () => undefined),
        new Promise<void>((resolve) => {
          AbortSignal.timeout(5_000).addEventListener('abort', () => resolve(), { once: true });
        }),
      ]);
    }
    childProcess.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    fs.t_unmock();
    fs.rmSync(outDir, { recursive: true, force: true });
  });

  // 预期 0：生产模式构建（不注入 import.meta.env.DEV，与 npm run build 同口径）
  await build({ logLevel: 'silent', build: { outDir } });
  const emitted = fs.readdirSync(outDir);
  assert.ok(emitted.includes('index.html'), '正式构建应包含游戏主页 index.html');
  assert.equal(emitted.includes('diagnostics.html'), false, '正式构建不得打包诊断页入口');
  const emittedNames: string[] = [];
  const collect = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) collect(full);
      else emittedNames.push(entry.name);
    }
  };
  collect(outDir);
  assert.equal(
    emittedNames.some((name) => name.toLowerCase().includes('diagnostics')),
    false,
    '正式构建产物不得包含诊断页模块',
  );

  // serve 正式构建目录（项目 bin 声明入口，与 tests/ui 其余用例同口径）。
  // 工作区运行时依赖目录在项目根之外（多工作区共享 node_modules 符号链接），必须加入排除，
  // 否则虚拟 npm 的本地链接安装自检找不到 litenvi-node（与 tests/ui/support/preview.mjs 同口径）。
  const root = projectRoot;
  const ancestors = [root, path.dirname(root), path.dirname(path.dirname(root))];
  const sharedNodeModules = ancestors.find((dir) => fs.existsSync(path.join(dir, 'node_modules', 'litenvi-node')));
  assert.ok(sharedNodeModules, '未找到装好 litenvi-node 的 node_modules');
  fs.t_mock({ exclude: [root, path.join(sharedNodeModules, 'node_modules'), tmpBase, fs.realpathSync(tmpBase)] });
  liteHttp.t_mock();
  liteServer.t_mock();
  childProcess.t_mock();
  t_installNode();
  const prefix = '/mock/idiom-defense-install';
  const install = childProcess.spawnSync('npm', ['install', '-g', root, '--prefix', prefix], { cwd: root, encoding: 'utf8' });
  assert.equal(install.status, 0, `虚拟安装失败：${install.stderr}`);
  server = childProcess.spawn('idiom-defense', ['serve', outDir], {
    cwd: root,
    env: { PATH: `${prefix}/bin`, PORT: '0' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  server!.stderr!.on('data', (chunk) => { stderr += chunk.toString(); });
  closed = childProcess.waitForClose(server);
  await Promise.race([
    once(server!.stdout!, 'data', { signal: AbortSignal.timeout(30_000) }),
    closed.then(({ code }) => { throw new Error(stderr || `预览命令提前退出：${code}`); }),
  ]);
  const port = liteServer.t_port();
  assert.ok(port, '预览服务应绑定本地端口');

  await browser.t_open({ headless: true });
  const page = browser.t_page();
  // 预期 1：游戏主页 200
  const home = await page.goto(`http://127.0.0.1:${port}/`);
  assert.equal(home?.status(), 200, '正式构建 serve 应提供游戏主页');
  // 预期 2：诊断页 404（vite.config.ts 仅生产模式以外的构建打包该入口）
  const diagnostics = await page.goto(`http://127.0.0.1:${port}/diagnostics.html`);
  assert.equal(
    diagnostics?.status(),
    404,
    `正式构建 serve 访问 /diagnostics.html 应返回 404（SPEC-5），实际 ${diagnostics?.status()}`,
  );
  // 预期 3：正式产物不含 DEV 观察/种子句柄（仅测试构建暴露）
  const devHandles = await page.evaluate(() => {
    const host = globalThis as typeof globalThis & { t_idiomObservation?: unknown; __idiomSeedOverride?: unknown };
    return {
      observation: host.t_idiomObservation !== undefined,
      seedOverride: host.__idiomSeedOverride !== undefined,
    };
  });
  assert.deepEqual(devHandles, { observation: false, seedOverride: false }, '正式构建页面不应暴露诊断/观察入口');
});
