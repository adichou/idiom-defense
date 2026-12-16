import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import fs from 'litenvi-node/lite-fs.mjs';

// 在虚拟 Node 中执行清单声明的命令入口，验证帮助参数。
test('预览命令说明启动方式和监听地址', async function testPreviewHelp() {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  fs.t_mock({ exclude: [root] });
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
    child.stdout.on('data', chunk => { output += String(chunk); });
    const result = await childProcess.waitForClose(child);
    assert.equal(result.code, 0, '帮助参数应正常退出');
    assert.match(output, /idiom-defense serve/, '帮助应展示预览命令名');
    assert.ok(output.includes('127.0.0.1'), '帮助应说明浏览器连接地址');
  } finally {
    childProcess.t_unmock();
    fs.t_unmock();
  }
});
