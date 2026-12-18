import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

/**
 * 场景：包导出入口随 UI 用例迁移清理后，从真实清单验证私有项目的名称与 lint 命令保留、入口声明移除。
 * 输入：真实 package.json 的 name、scripts.lint 与 exports 声明（唯一消费者 tests/export 已由
 *       BUG-20261217-002 迁移清零，入口无消费者即移除）。
 * 预期：保留项目名称与 lint 命令；不再声明 exports 包导出入口。
 * 单号：BUG-20261217-003
 */
test('清单保留项目名称与 lint 命令且不再声明包导出入口', function testPackageManifest() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    // 预期 1：项目名称保留
    assert.equal(manifest.name, 'idiom-defense', '应保留项目名称');
    // 预期 2：lint 命令保留
    assert.equal(manifest.scripts.lint, 'eslint . --max-warnings 0', 'npm lint 应执行 ESLint');
    // 预期 3：清理后清单不应再声明 exports 包导出入口（无消费者的入口不保留）
    assert.equal(manifest.exports, undefined, '清理后清单不应再声明 exports 包导出入口（旧消费者 tests/export 已迁移清零）');
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：包导出入口清理后，清单不再指向门面且无消费者的公开入口门面文件已删除（从真实清单与文件系统验证）。
 * 输入：真实 package.json 的 exports 声明与项目根下 src/index.ts 的存在性（浏览器预览与 serve 命令均不经包入口引用该文件）。
 * 预期：清单不再声明 exports；src/index.ts 不存在。
 * 单号：BUG-20261217-003
 */
test('无消费者的公开入口门面文件已删除', function testPublicEntryFacadeRemoved() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    // 预期 1：清单不再声明 exports 包导出入口（门面的指针已移除）
    assert.equal(manifest.exports, undefined, '清理后清单不应再声明 exports 包导出入口（旧消费者 tests/export 已迁移清零）');
    // 预期 2：指针指向的门面文件也已删除
    assert.equal(fs.existsSync(join(projectRoot, 'src', 'index.ts')), false, '包导出入口清理后 src/index.ts 应已删除');
  } finally {
    fs.t_unmock();
  }
});

// 私有：递归收集仓库内参与包名导入扫描的代码文件，返回以 / 分隔的项目根相对路径；
// 跳过依赖、构建产物、看板数据与运行期临时目录，只保留 JS/TS 源码扩展名。
function f_collectCodeFiles(dir, out = []) {
  const f_SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', 'library', 'local', 'agent-team-board']);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!f_SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.shebang-probe-')) f_collectCodeFiles(full, out);
    } else if (/\.(?:[cm]?[jt]sx?)$/.test(entry.name)) {
      out.push(relative(projectRoot, full).split(sep).join('/'));
    }
  }
  return out;
}

/**
 * 场景：入口声明移除后，包名导入清零成为全仓不变量（先读真实清单确认前提，再全仓源码扫描验证）。
 * 输入：真实 package.json 的 exports 声明；仓库内全部 JS/TS 源码文件中引用包名 idiom-defense 的
 *       模块导入（静态 from、动态 import()、require() 三种形式；bin 命令名调用不属于包导入）。
 * 预期：清单不再声明 exports（前提）；全仓扫描命中清单为空。若未来重新引入包名导入，必须先恢复
 *       exports 声明并登记消费者证据。
 * 单号：BUG-20261217-003
 */
test('仓库内不再有引用包名的模块导入', function testNoPackageNameImportsRemain() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    // 预期 1：清单不再声明 exports 包导出入口（入口已删，包名导入必须为零）
    assert.equal(manifest.exports, undefined, '清理后清单不应再声明 exports 包导出入口（旧消费者 tests/export 已迁移清零）');
    const files = f_collectCodeFiles(projectRoot);
    const f_IMPORT_RE = /(?:from\s+|import\(\s*|require\(\s*)['"]idiom-defense['"]/;
    const hits = [];
    for (const file of files) {
      const text = fs.readFileSync(join(projectRoot, file), 'utf8');
      if (f_IMPORT_RE.test(text)) hits.push(file);
    }
    // 预期 2：全仓包名导入清零（tests/export 旧分区由 BUG-20261217-002 迁移清零）
    assert.deepEqual(hits, [], `以下文件仍存在引用包名 idiom-defense 的模块导入，入口不可移除：${hits.join('、')}`);
  } finally {
    fs.t_unmock();
  }
});

// 私有：tests/*.test.[cm]js、*.test.ts 与 *-tests.mjs 之外的文件不算测试文件（TS 用例经 --import tsx 执行）。
const f_TEST_FILE = /(?:\.test\.[cm]?js|\.test\.ts|-tests\.mjs)$/;

// 私有：把 scripts.test 里的一个 tests/ 通配项转成相对路径匹配的正则（仅支持项目内使用的 * 与 ** 形态）。
function f_globToRegExp(glob) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped.replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`);
}

// 私有：递归收集 tests/ 下的测试文件，返回以 / 分隔的项目根相对路径。
function f_collectTestFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) f_collectTestFiles(full, out);
    else if (f_TEST_FILE.test(entry.name)) out.push(relative(projectRoot, full).split(sep).join('/'));
  }
  return out;
}

// 私有：从清单 test 脚本取 tests/ 开头的发现项（通配或目录前缀），其余 token（node/--import 等）忽略。
function f_discoveryTokens(manifest) {
  return (manifest.scripts?.test ?? '').split(/\s+/).filter((token) => token.startsWith('tests/'));
}

// 私有：判断测试文件是否被一个发现项覆盖——通配按正则匹配，非通配按目录前缀或文件全等匹配。
function f_covers(token, file) {
  if (token.includes('*')) return f_globToRegExp(token).test(file);
  return file === token || file.startsWith(`${token}/`);
}

/**
 * 场景：迁移完成后 npm test 的发现配置应与磁盘上实际保留的测试入口一致（从真实清单与真实目录读取）。
 * 输入：package.json 的 scripts.test 发现项列表与 tests/ 下递归收集的全部测试文件。
 * 预期：每个测试文件都被至少一个发现项覆盖（不得有孤儿入口）；每个发现项都至少命中一个真实文件（不得有失效通配）。
 * 单号：REQ-20261216-001
 */
test('npm test 发现配置覆盖全部测试文件且无失效通配', function testTestScriptCoversAllTestFiles() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const tokens = f_discoveryTokens(manifest);
    // 预期 0：清单的 test 脚本声明了 tests/ 测试发现项
    assert.ok(tokens.length > 0, 'scripts.test 应包含 tests/ 开头的测试发现项');
    const files = f_collectTestFiles(join(projectRoot, 'tests'));
    // 预期 1：磁盘上的每个测试文件都被发现配置覆盖，孤儿入口逐一列出
    const uncovered = files.filter((file) => !tokens.some((token) => f_covers(token, file)));
    assert.deepEqual(uncovered, [], `以下测试文件未被 npm test 发现配置覆盖：${uncovered.join('、')}`);
    // 预期 2：每个发现项都命中真实文件，失效通配逐一列出
    const stale = tokens.filter((token) => !files.some((file) => f_covers(token, file)));
    assert.deepEqual(stale, [], `npm test 发现配置中以下通配未命中任何测试文件：${stale.join('、')}`);
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：全部 export 用例迁往浏览器 UI 后（BUG-20261217-002），tests/export 分区清零，
 *       npm test 发现配置不再引用 export 分区（条目验收条件 2/3：禁止改目录保留或挪入其他非 UI 分区）。
 * 输入：真实清单的 scripts.test 发现项列表与 tests/export 目录下实际存在的测试文件清单。
 * 预期：tests/export 下不存在任何测试文件（目录已删除或留空均视为清零）；发现配置中不再有
 *       tests/export 项；剩余发现的覆盖与失效通配由「npm test 发现配置覆盖全部测试文件」用例继续把关。
 *       exports['.'] 门面是否保留由 BUG-20261217-003 按实际消费者决定，本用例不断言。
 * 单号：BUG-20261217-002
 */
test('export 分区迁移完成后清零且发现配置不再引用', function testExportPartitionClearedAfterMigration() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const dir = join(projectRoot, 'tests/export');
    // 输入：tests/export 目录下真实存在的测试文件（目录缺失视为已清零）
    const remaining = fs.existsSync(dir)
      ? fs.readdirSync(dir, { withFileTypes: true })
          .filter((entry) => entry.isFile() && f_TEST_FILE.test(entry.name))
          .map((entry) => entry.name)
          .sort()
      : [];
    // 预期 1：tests/export 分区清零，迁移完成前此处在列文件即本单交付缺口
    assert.deepEqual(
      remaining,
      [],
      `tests/export 应在迁移完成后清零，仍保留：${remaining.join('、') || '目录读取异常'}`,
    );
    // 预期 2：npm test 发现配置不再包含 export 分区引用
    const exportTokens = f_discoveryTokens(manifest).filter((token) => token.startsWith('tests/export'));
    assert.deepEqual(exportTokens, [], `npm test 发现配置应移除 export 分区引用：${exportTokens.join('、')}`);
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：原 tests/export 战斗、拼词、合成用例迁移后的浏览器用例文件应就位于 tests/ui 且被 npm test 发现。
 * 输入：真实清单的 scripts.test 发现项与 tests/ui 下 battle / puzzle / merge 三个迁移目标文件。
 * 预期：发现配置包含 tests/ui 入口；三个迁移目标文件全部存在（用例行为按条目规格实现，
 *       启动命令与首页导航证据由 ESLint ui 分区规则静态把关）。
 * 单号：REQ-20261216-001
 */
test('UI 迁移用例文件已就位', function testMigratedUiEntriesExist() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const tokens = f_discoveryTokens(manifest);
    // 预期 0：发现配置覆盖 tests/ui 目录，迁移后的浏览器用例纳入 npm test
    assert.ok(tokens.some((token) => token.startsWith('tests/ui')), 'npm test 发现配置应包含 tests/ui 入口');
    // 预期 1：三个迁移目标用例文件全部存在
    const missing = ['battle.test.ts', 'puzzle.test.ts', 'merge.test.ts']
      .filter((name) => !fs.existsSync(join(projectRoot, 'tests/ui', name)));
    assert.deepEqual(missing, [], `以下迁移目标用例文件尚未创建：${missing.map((name) => `tests/ui/${name}`).join('、')}`);
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：mrmime 依属主决定（BUG-20261218-002）声明为运行时依赖：进 dependencies、不放回
 *       devDependencies，锁文件随清单同步（bin 生产代码 import mrmime，运行时必须可用）。
 * 输入：真实清单的 dependencies/devDependencies 与 package-lock.json 的 node_modules/mrmime 条目。
 * 预期：dependencies['mrmime'] 为精确版本 '2.0.1'（恢复被 04267d4 移除的原依赖）；devDependencies
 *       不含 mrmime；锁文件存在 node_modules/mrmime 条目且不标记 dev（随 dependencies 安装）。
 * 单号：BUG-20261218-002
 */
test('清单把 mrmime 声明为运行时依赖且锁文件同步', function testManifestDeclaresMrmimeAsRuntimeDependency() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    // 预期 1：dependencies 以精确版本声明 mrmime（生产 bin 的运行时依赖）
    assert.equal(manifest.dependencies && manifest.dependencies['mrmime'], '2.0.1', '清单 dependencies 应精确声明 mrmime 2.0.1');
    // 预期 2：devDependencies 不再保留 mrmime（原样放回会被依赖作用域 lint 拒绝）
    assert.ok(!manifest.devDependencies || !manifest.devDependencies['mrmime'], 'devDependencies 不应再声明 mrmime');
    // 预期 3：锁文件同步——node_modules/mrmime 条目存在且不标记 dev
    const lock = JSON.parse(fs.readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
    const lockEntry = lock.packages && lock.packages['node_modules/mrmime'];
    assert.ok(lockEntry, 'package-lock.json 应包含 node_modules/mrmime 条目');
    assert.ok(!lockEntry.dev, '锁文件 mrmime 条目不应标记 dev（随 dependencies 安装）');
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：ui/bin 分区用例经 i_startPreview 虚拟 npm 全局安装后以 spawn 启动项目 bin
 *       （scripts/serve-preview.ts），测试运行时的 bin 执行器必须放行其
 *       `#!/usr/bin/env -S node --experimental-strip-types` shebang（litenvi-node 1.2.0 的执行器只认
 *       标准 Node shebang 与 #!/bin/sh，全部 ui/bin 用例因此无法启动，属预存破损）。
 * 输入：真实清单声明的 litenvi-node 测试运行时依赖 + 临时夹具包（bin 入口声明同款 shebang、
 *       脚本输出标记文本）经虚拟 npm 全局安装后异步 spawn。
 * 预期：清单声明 litenvi-node 运行时依赖；bin 执行器放行该 shebang 并真实执行脚本（退出码 0、
 *       输出含标记文本）；执行器拒绝该形态或脚本未执行即失败（升级运行时依赖后本用例转绿）。
 * 单号：REQ-20261216-001
 */
test('测试运行时放行 serve-preview 的 TypeScript bin shebang', async function testRuntimeBinExecutorAcceptsServePreviewShebang() {
  fs.t_mock({ exclude: [projectRoot] });
  childProcess.t_mock();
  t_installNode();
  let fixtureRoot;
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    // 预期 0：清单声明 litenvi-node 测试运行时依赖，bin 执行器能力随该依赖版本演进
    assert.ok(
      manifest.dependencies && typeof manifest.dependencies['litenvi-node'] === 'string',
      '清单应声明 litenvi-node 测试运行时依赖（版本口径见 design.md）',
    );
    // 夹具置于项目根下的临时目录（exclude 内走真实文件系统，与 i_startPreview 的临时构建同口径）
    fixtureRoot = fs.mkdtempSync(join(projectRoot, '.shebang-probe-'));
    fs.writeFileSync(
      join(fixtureRoot, 'package.json'),
      JSON.stringify({ name: 'shebang-probe-app', version: '1.0.0', private: true, bin: { 'shebang-probe-app': './cli.mjs' } }),
    );
    fs.writeFileSync(join(fixtureRoot, 'cli.mjs'), '#!/usr/bin/env -S node --experimental-strip-types\nconsole.log("shebang-ok");\n');
    const prefix = '/mock/shebang-probe-install';
    const install = childProcess.spawnSync('npm', ['install', '-g', fixtureRoot, '--prefix', prefix], { cwd: fixtureRoot, encoding: 'utf8' });
    assert.equal(install.status, 0, `虚拟安装失败：${install.stderr}`);
    const child = childProcess.spawn('shebang-probe-app', [], {
      cwd: fixtureRoot,
      env: { PATH: `${prefix}/bin` },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    // 预期 1：bin 执行器放行 serve-preview 同款 shebang 并真实执行脚本
    //（15 秒看门狗用 AbortSignal.timeout 自清实现，与 preview.mjs 同口径；全局定时器被
    // atb/no-blacklist-module-imports 禁止，而 litenvi-node 1.2.0 发布版未提供 lite-timer 可导入）
    // 超时上限用 AbortSignal.timeout 计时：守门看板狗必须走真实时间（时钟被 mock 冻结时也到点），
    // 且不用全局定时器（定时器直接调用按规则应走 lite-timer 门面）。
    const result = await Promise.race([
      childProcess.waitForClose(child),
      new Promise((resolve, reject) => {
        AbortSignal.timeout(15_000).addEventListener('abort', () => reject(new Error('bin 执行超时')), { once: true });
      }),
    ]);
    assert.equal(result.code, 0, `bin 执行器应放行 serve-preview 同款 shebang 并真实执行；stderr：${stderr}`);
    // 预期 2：脚本真实执行到输出（只放行未执行不算通过）
    assert.match(stdout, /shebang-ok/, 'bin 脚本应真实执行并输出标记文本');
  } finally {
    childProcess.t_unmock();
    fs.t_unmock();
    if (fixtureRoot) fs.rmSync(fixtureRoot, { recursive: true, force: true });
  }
});
