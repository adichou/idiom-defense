import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

// 读取真实清单，验证私有项目入口（exports "." 指向测试入口门面）及 lint 命令。
test('清单保留项目名称、私有入口和 lint 命令', function testPackageManifest() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    assert.equal(manifest.name, 'idiom-defense', '应保留项目名称');
    assert.equal(manifest.exports && manifest.exports['.'], './src/index.ts', '公开入口应指向测试入口门面 src/index.ts');
    assert.equal(manifest.scripts.lint, 'eslint . --max-warnings 0', 'npm lint 应执行 ESLint');
  } finally {
    fs.t_unmock();
  }
});
