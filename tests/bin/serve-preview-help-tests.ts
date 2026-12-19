import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import fs from 'litenvi-node/lite-fs.mjs';

// 工作区运行时依赖目录在项目根之外（多工作区共享 node_modules 符号链接），不加入
// lite-fs 排除清单会被内存卷遮蔽，npm 本地链接安装的依赖自检将找不到 litenvi-node。
// 目录查找沿固定三层展开，不写无界循环（与 tests/ui/support/preview.ts 同口径）。
function f_sharedNodeModules(root: string): string {
  const ancestors = [root, path.dirname(root), path.dirname(path.dirname(root))];
  const hit = ancestors.find((directory) => fs.existsSync(path.join(directory, 'node_modules', 'litenvi-node')));
  assert.ok(hit, '未找到装好 litenvi-node 的 node_modules');
  return path.join(hit, 'node_modules');
}

// 在虚拟 Node 中执行清单声明的命令入口，验证帮助参数。
test('预览命令说明启动方式和监听地址', async function testPreviewHelp() {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  fs.t_mock({ exclude: [root, f_sharedNodeModules(root)] });
  childProcess.t_mock();
  try {
    t_installNode();
    const prefix = '/mock/idiom-defense-install';
    const install = childProcess.spawnSync('npm', ['install', '-g', root, '--prefix', prefix], { cwd: root, encoding: 'utf8' });
    assert.equal(install.status, 0, `虚拟安装失败：${install.stderr}`);
    const child = childProcess.spawn('idiom-defense', ['--help'], {
      cwd: root,
      env: { PATH: `${prefix}/bin` },
      timeout: 5000,
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    const result = await childProcess.waitForClose(child);
    assert.equal(result.code, 0, '帮助参数应正常退出');
    assert.match(output, /idiom-defense serve/, '帮助应展示预览命令名');
    assert.ok(output.includes('127.0.0.1'), '帮助应说明浏览器连接地址');
  } finally {
    childProcess.t_unmock();
    fs.t_unmock();
  }
});
