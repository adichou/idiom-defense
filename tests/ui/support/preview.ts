import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { TestContext } from 'node:test';
import { build } from 'vite';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';

// 从公开 bin 启动临时构建，测试完成后释放虚拟命令及监听端口。
export async function i_startPreview(t: TestContext): Promise<number> {
  const projectRoot = new URL('../../../', import.meta.url);
  const outDir = fs.mkdtempSync(fileURLToPath(new URL('.ui-preview-', projectRoot)));
  let stopServer: (() => Promise<void>) | undefined;
  t.after(async () => {
    try {
      await stopServer?.();
    } finally {
      childProcess.t_unmock();
      liteServer.t_unmock();
      liteHttp.t_unmock();
      fs.t_unmock();
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });
  // development 口径构建：预览页按 import.meta.env.DEV 启用「模拟激励视频」（mockAds），
  // 广告流（换字 / 复活 / 升级）是已确认用例的页面断言面，测试预览必须与开发预览同口径。
  // vite build 的 DEV 不随 mode 翻转，这里显式 define（与 npm run dev 的取值一致）。
  await build({
    build: { outDir },
    logLevel: 'silent',
    define: { 'import.meta.env.DEV': 'true' },
  });

  const root = fileURLToPath(projectRoot);
  fs.t_mock({ exclude: [root] });
  liteHttp.t_mock();
  liteServer.t_mock();
  childProcess.t_mock();

  t_installNode();
  const prefix = '/mock/idiom-defense-install';
  const install = childProcess.spawnSync('npm', ['install', '-g', root, '--prefix', prefix], { cwd: root, encoding: 'utf8' });
  assert.equal(install.status, 0, `虚拟安装失败：${install.stderr}`);
  const server = childProcess.spawn('idiom-defense', ['serve', outDir], {
    cwd: root,
    env: { PATH: `${prefix}/bin`, PORT: '0' },
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  server.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
  const closed = childProcess.waitForClose(server);
  stopServer = async () => {
    server.kill();
    await closed;
  };

  // 就绪输出只用于同步，端口由服务门面提供。
  await Promise.race([
    once(server.stdout, 'data', { signal: AbortSignal.timeout(30_000) }),
    closed.then(({ code }) => { throw new Error(stderr || `预览命令提前退出：${code}`); }),
  ]);
  const port = liteServer.t_port();
  assert.ok(port, '预览服务应绑定本地端口');
  return port;
}
