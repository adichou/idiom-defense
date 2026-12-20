import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { join, relative, sep } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNode } from 'litenvi-node/lite-cmd-node.mjs';
import ts from 'typescript';

const f_root = new URL('../../', import.meta.url);
const projectRoot = fileURLToPath(f_root);

const f_releaseDocuments = ['README.md', 'GUIDE.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'DESIGN.md'];

/**
 * 场景：内部发布时，项目清单与锁文件的项目版本保持同步。
 * 输入：真实 package.json 的 version 和 package-lock.json 的两个项目版本字段。
 * 预期：项目清单声明非空版本，锁文件顶层及根包版本均与清单一致。
 * 单号：REQ-20261218-002
 */
test('项目清单与锁文件的版本一致', function testPackageVersionMatchesLockfile() {
  fs.t_mock({ exclude: [fileURLToPath(f_root)] });
  try {
    // 输入：读取工作区实际清单和锁文件。
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const lockfile = JSON.parse(fs.readFileSync(new URL('../../package-lock.json', import.meta.url), 'utf8'));
    // 预期 1：清单声明非空的项目版本。
    assert.equal(typeof manifest.version, 'string', 'package.json 的 version 应为字符串');
    assert.ok(manifest.version.trim(), 'package.json 的 version 应为非空版本');
    // 预期 2：锁文件顶层版本和根包版本均与清单一致。
    assert.equal(lockfile.version, manifest.version, 'package-lock.json 顶层 version 应与 package.json 一致');
    assert.equal(lockfile.packages?.['']?.version, manifest.version, 'package-lock.json 根包 version 应与 package.json 一致');
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：项目清单声明 0.2.0 时，中文变更记录随版本交付。
 * 输入：项目清单的 version 和项目根下的 CHANGELOG.md。
 * 预期：0.2.0 有独立版本标题及非空中文变更条目。
 * 单号：REQ-20261218-002
 */
test('清单版本在中文变更记录中有独立段落', function testReleaseChangelogMatchesManifest() {
  fs.t_mock({ exclude: [fileURLToPath(f_root)] });
  try {
    // 输入：读取版本清单和实际变更记录路径。
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const changelogPath = new URL('CHANGELOG.md', f_root);
    // 预期 1：本次交付使用 0.2.0，版本记录必须存在。
    assert.equal(manifest.version, '0.2.0', '发布检查对应清单版本应为 0.2.0');
    assert.ok(fs.existsSync(changelogPath), '项目根目录应交付中文 CHANGELOG.md');
    const changelog = fs.readFileSync(changelogPath, 'utf8');
    const release = /^#{1,6}[^\S\r\n]+[^\r\n]*\b0\.2\.0\b[^\r\n]*\r?\n([\s\S]*?)(?=^#{1,6}[^\S\r\n]|(?![\s\S]))/m.exec(changelog);
    // 预期 2：对应版本的段落记录实际中文变更。
    assert.ok(release, 'CHANGELOG.md 应有独立的 0.2.0 版本段落');
    assert.match(release[1], /\p{Script=Han}/u, '0.2.0 段落应有中文变更内容');
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：公开发布到 npm 的项目交付六份中文文档。
 * 输入：项目清单的 private 字段和项目根的六份发布文档。
 * 预期：清单不再声明 private（否则 npm 拒绝发布），所有约定文档都存在且有中文正文。
 * 单号：REQ-20261218-002
 */
test('公开发布项目交付齐全的中文发布文档', function testInternalReleaseDocumentsExist() {
  fs.t_mock({ exclude: [fileURLToPath(f_root)] });
  try {
    // 输入：读取实际清单及中文文档交付目录。
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const missing = f_releaseDocuments.filter((file) => !fs.existsSync(new URL(file, f_root)));
    // 预期 1：本包公开发布到 npm，清单不得声明 private；六份文档均须交付。
    assert.notEqual(manifest.private, true, '项目清单不应声明 private（npm 对 private 包拒绝发布）');
    assert.deepEqual(missing, [], '中文发布文档清单应无缺件');
    // 预期 2：逐份文档至少包含中文内容。
    for (const file of f_releaseDocuments) {
      assert.match(fs.readFileSync(new URL(file, f_root), 'utf8'), /\p{Script=Han}/u, `${file} 应包含中文内容`);
    }
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：首次发布（0.1.0）的报告提供可追溯的复核依据，缺项时验收失败。
 * 输入：REQ-20261218-002 的首次发布检查报告（历史记录，版本固定为 0.1.0，不随清单版本变化）。
 * 预期：报告存在，涵盖 0.1.0、首次轮次、版本计划、八个依据条目和六份文档。
 * 单号：REQ-20261218-002
 */
test('首次发布报告具备完整的复核依据', function testInternalReleaseReportEvidence() {
  fs.t_mock({ exclude: [fileURLToPath(f_root)] });
  try {
    // 输入：读取当前清单，并定位首次发布检查的真实交付报告；清单版本已前移，报告按历史版本 0.1.0 复核。
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const firstReleaseVersion = '0.1.0';
    const reportPath = new URL('agent-team-board/data/requirements/REQ-20261218-002/test-report.md', f_root);
    // 预期 1：当前清单版本不早于首次发布版本 0.1.0（0.1.0 之前没有对外发布过，0.0.x 一律视为更早）；0.1.0 的首次发布必须具备报告。
    assert.doesNotMatch(manifest.version, /^0\.0\./, `清单版本 ${manifest.version} 不应早于首次发布版本 ${firstReleaseVersion}`);
    assert.ok(fs.existsSync(reportPath), '条目应交付发布检查 test-report.md，缺少报告时验收失败');
    const report = fs.readFileSync(reportPath, 'utf8');
    // 预期 2：报告定位首次轮次、首次发布版本和版本计划。
    assert.match(report, /第\s*1\s*次/, '报告应写明第 1 次发布检查');
    assert.ok(report.includes(firstReleaseVersion), '报告应写明首次发布的版本 0.1.0');
    assert.ok(report.includes('BLD-20261218-001'), '报告应写明版本计划 BLD-20261218-001');
    // 预期 3：每个合入条目和每份文档均可在报告中定位。
    for (const id of [
      'REQ-20261216-001', 'REQ-20261216-002', 'BUG-20261217-001', 'BUG-20261217-002',
      'REQ-20261217-001', 'BUG-20261217-003', 'BUG-20261218-001', 'BUG-20261218-002',
    ]) {
      assert.ok(report.includes(id), `报告应记录合入依据 ${id}`);
    }
    for (const file of f_releaseDocuments) {
      assert.ok(report.includes(file), `报告应记录 ${file} 的处理结论`);
    }
  } finally {
    fs.t_unmock();
  }
});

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
function f_collectCodeFiles(dir: string, out: string[] = []): string[] {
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
    const hits: string[] = [];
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

// 私有：tests/*.test.[cm]js、.test.ts、*-tests.mjs 与 *-tests.ts 之外的文件不算测试文件
//（TS 用例与 bin 分区 *-tests.ts 用例经 --import tsx 执行）。
const f_TEST_FILE = /(?:\.test\.[cm]?js|\.test\.ts|-tests\.mjs|-tests\.ts)$/;

// 私有：把 scripts.test 里的一个 tests/ 通配项转成相对路径匹配的正则（仅支持项目内使用的 * 与 ** 形态）。
function f_globToRegExp(glob: string): RegExp {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped.replace(/\*\*/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`);
}

// 私有：递归收集 tests/ 下的测试文件，返回以 / 分隔的项目根相对路径。
function f_collectTestFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) f_collectTestFiles(full, out);
    else if (f_TEST_FILE.test(entry.name)) out.push(relative(projectRoot, full).split(sep).join('/'));
  }
  return out;
}

// 私有：从清单 test 脚本取 tests/ 开头的发现项（通配或目录前缀），其余 token（node/--import 等）忽略。
function f_discoveryTokens(manifest: { scripts?: { test?: string } }): string[] {
  return (manifest.scripts?.test ?? '').split(/\s+/).filter((token) => token.startsWith('tests/'));
}

// 私有：判断测试文件是否被一个发现项覆盖——通配按正则匹配，非通配按目录前缀或文件全等匹配。
function f_covers(token: string, file: string): boolean {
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
  let fixtureRoot: string | undefined;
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
    child.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    // 预期 1：bin 执行器放行 serve-preview 同款 shebang 并真实执行脚本
    //（15 秒看门狗用 AbortSignal.timeout 自清实现，与 preview 辅助同口径；全局定时器被
    // atb/no-blacklist-module-imports 禁止，而 litenvi-node 1.2.0 发布版未提供 lite-timer 可导入）
    // 超时上限用 AbortSignal.timeout 计时：守门看板狗必须走真实时间（时钟被 mock 冻结时也到点），
    // 且不用全局定时器（定时器直接调用按规则应走 lite-timer 门面）。
    const result = await Promise.race([
      childProcess.waitForClose(child),
      new Promise<never>((resolve, reject) => {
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

// ---- REQ-20261218-001 三分区测试统一为 TypeScript：迁移收敛守护（迁移已并入本文件，长期守护）----

// REQ-20261218-001 冻结清单：领取时（2026-12-19）三分区全部 10 个 .mjs 测试文件及其注册标题
//（经 TypeScript 语法树逐字提取，共 36 例；完整对照与影响说明见条目 test-cases.md）。
// package.test.mjs 与既有 package.test.ts 同名冲突，其 8 例已并入本文件，
// 其余九个文件按同名 .ts 一一对应；并入时已同步更新条目 test-cases.md 的引用 path 与围栏语言。
const f_MIGRATION_MANIFEST: { from: string; to: string; titles: string[] }[] = [
  {
    from: 'tests/ui/kernel-battle.test.mjs',
    to: 'tests/ui/kernel-battle.test.ts',
    titles: [
      '迁移：第 1 关满配通关的发字节奏、65 字守恒、波次编成与 HUD 距发字公式',
      '迁移：固定种子两局的波次补给字面序列逐字一致且不连续 3 次同字',
      '迁移：第 9 波 S03/E03 的血量与体型由 units.json 倍率乘以关卡基准',
      '迁移：Boss 技能——19 关召唤 2 只精英亲兵、25 关护盾激活与偷字优先废字',
      '迁移：后台挂起冻结对局，回前台弹窗仍暂停，关闭弹窗后恢复推进',
    ],
  },
  {
    from: 'tests/ui/puzzle-economy.test.mjs',
    to: 'tests/ui/puzzle-economy.test.ts',
    titles: [
      '迁移：溢出保护同种子可复现、补给标当前代、满槽作废',
      '迁移：波次补给补缺优先，差 1 字成词即给缺字',
      '迁移：全部成语拼出后发字批字面保持原样（无可换字）',
    ],
  },
  {
    from: 'tests/ui/general-stats-migrated.test.mjs',
    to: 'tests/ui/general-stats-migrated.test.ts',
    titles: [
      '迁移：第 6/16/23 关结识周瑜/岳飞/项羽，26–30 关无新解锁武将',
      '迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300',
      '迁移：周瑜固定星级属性跨关一致（atk 60/暴击 5%/攻速 1.2/射程 305）',
    ],
  },
  {
    from: 'tests/ui/stamina-revive.test.mjs',
    to: 'tests/ui/stamina-revive.test.ts',
    titles: ['主动退出不返还体力', '战败不返还体力', '复活后基地恢复 5 点'],
  },
  {
    from: 'tests/ui/diagnostics-red.test.mjs',
    to: 'tests/ui/diagnostics-red.test.ts',
    titles: [
      '诊断页三类契约场景经界面运行并展示真实结果',
      '诊断页轨道契约：第 1 关 PathTrack 等距采样与出口几何',
      '诊断页烘焙契约：空补丁全量放行，非法补丁族报错含关卡与约束码',
      '诊断页 RNG 契约：同种子一致、异种子不同、值域与频率符合权重',
      '诊断页攻城契约：Boss 驻留后按 4 秒间隔恰扣满基地生命',
    ],
  },
  {
    from: 'tests/ui/migration-red.test.mjs',
    to: 'tests/ui/migration-red.test.ts',
    titles: [
      '样板一红灯基线：拖拽合成满级关羽并从观察快照读攻击力 40 → 56 → 89.6',
      '样板二红灯基线：固定种子后两次开局牌面与 RNG 记录一致，快照回传本局种子',
      '5 星关羽真实合成后逐阶应用攻击力、暴击率和攻速',
    ],
  },
  {
    from: 'tests/config/eslint.config.test.mjs',
    to: 'tests/config/eslint.config.test.ts',
    titles: [
      'ESLint 配置启用 ATB 插件及规则',
      '登记入口 t_idiomObservation 放行且旧名与新文件写入被拦',
      '未登记旧入口挂回受管浏览器源码被 lint 检出',
      '页面全局入口级别约束生效',
    ],
  },
  {
    from: 'tests/config/package.test.mjs',
    to: 'tests/config/package.test.ts',
    titles: [
      '清单保留项目名称与 lint 命令且不再声明包导出入口',
      '无消费者的公开入口门面文件已删除',
      '仓库内不再有引用包名的模块导入',
      'npm test 发现配置覆盖全部测试文件且无失效通配',
      'export 分区迁移完成后清零且发现配置不再引用',
      'UI 迁移用例文件已就位',
      '清单把 mrmime 声明为运行时依赖且锁文件同步',
      '测试运行时放行 serve-preview 的 TypeScript bin shebang',
    ],
  },
  {
    from: 'tests/bin/serve-preview-mime-tests.mjs',
    to: 'tests/bin/serve-preview-mime-tests.ts',
    titles: ['预览 bin 的 Content-Type 映射由 mrmime 提供'],
  },
  {
    from: 'tests/bin/serve-preview-help-tests.mjs',
    to: 'tests/bin/serve-preview-help-tests.ts',
    titles: ['预览命令说明启动方式和监听地址'],
  },
];

// 私有（REQ-20261218-001）：递归收集目录下扩展名命中的文件，返回以 / 分隔的项目根相对路径。
// 与 f_collectTestFiles 分工：本函数按扩展名收集（含辅助模块），不按测试文件名形态过滤。
function f_collectPartitionFiles(dir: string, exts: string[], out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) f_collectPartitionFiles(full, exts, out);
    else if (exts.some((ext) => entry.name.endsWith(ext))) out.push(relative(projectRoot, full).split(sep).join('/'));
  }
  return out;
}

// 私有（REQ-20261218-001）：解析测试源码（.ts/.mjs 同为 TS 语法子集），返回 test()/describe()
// 注册的标题字符串数组（首参字符串字面量），用于冻结清单的用例保留核对。
function f_extractTestTitles(file: string): string[] {
  const sourceFile = ts.createSourceFile(
    file,
    fs.readFileSync(join(projectRoot, file), 'utf8'),
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS,
  );
  const titles: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node)
      && ts.isIdentifier(node.expression)
      && (node.expression.text === 'test' || node.expression.text === 'describe')
    ) {
      const titleArg = node.arguments[0];
      if (titleArg && ts.isStringLiteralLike(titleArg)) titles.push(titleArg.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return titles;
}

/**
 * 场景：三分区（tests/bin、tests/config、tests/ui）的 .mjs 测试与辅助模块清零，
 *       发现配置同步收敛为 .ts 形态（迁移完成后磁盘与发现规则都不再保留 .mjs 形态）。
 * 输入：真实清单 scripts.test 的发现项列表；真实文件系统递归扫描三个分区目录的 .mjs 文件。
 * 预期：1）发现项不含任何 .mjs 通配（迁移完成后 .mjs 通配必失效）；2）三分区 .mjs 文件清单为空
 *       （迁移完成前此处列出全部待迁移文件，即本单交付缺口）。
 * 单号：REQ-20261218-001（SPEC-1 / SPEC-2）
 */
test('三分区 .mjs 测试与辅助模块清零且发现配置无 .mjs 通配', function testPartitionMjsFilesAndDiscoveryTokensCleared() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const tokens = f_discoveryTokens(manifest);
    // 预期 1：发现配置不再含 .mjs 通配（迁移完成后按 .ts 形态发现）
    const mjsTokens = tokens.filter((token) => token.includes('.mjs'));
    assert.deepEqual(mjsTokens, [], `迁移完成后发现配置不应保留 .mjs 通配：${mjsTokens.join('、')}`);
    // 预期 2：三分区不再保留 .mjs 测试与辅助模块（辅助模块一并迁移，不留 .mjs 形态）
    const remaining = ['tests/bin', 'tests/config', 'tests/ui']
      .flatMap((partition) => f_collectPartitionFiles(join(projectRoot, partition), ['.mjs']));
    assert.deepEqual(remaining, [], `三分区应统一为 .ts，仍保留 .mjs 测试与辅助模块：${remaining.join('、')}`);
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：现有用例迁移后不丢失——冻结清单里的每个 .mjs 用例标题都必须出现在对应 .ts 文件中，
 *       且每个迁移目标文件都被 npm test 发现配置覆盖。
 * 输入：真实清单 scripts.test 的发现项；冻结清单（f_MIGRATION_MANIFEST，10 文件 / 36 标题）与
 *       迁移后真实 .ts 文件源码（经 TypeScript 语法树提取注册标题）。
 * 预期：每个 .ts 对应文件存在、被发现配置覆盖，且保住原注册标题（原标题是迁移标题集合的子集，
 *       新增用例不受限，丢例即红灯）；package.test.mjs 的 8 例并入本文件后在本清单下逐个可查。
 * 单号：REQ-20261218-001（SPEC-1）
 */
test('迁移后的 .ts 用例文件就位、被发现配置覆盖且逐一保留原注册用例', function testMigratedTsCasesDiscoveredAndPreserved() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const tokens = f_discoveryTokens(manifest);
    // 预期 0：清单的 test 脚本声明了 tests/ 测试发现项（覆盖核对以该发现项列表为准）
    assert.ok(tokens.length > 0, 'scripts.test 应包含 tests/ 开头的测试发现项');
    const gaps: string[] = [];
    const uncovered: string[] = [];
    for (const { from, to, titles } of f_MIGRATION_MANIFEST) {
      const targetPath = join(projectRoot, to);
      if (!fs.existsSync(targetPath)) {
        gaps.push(`${to} 缺失（应承接 ${from}）`);
        continue;
      }
      const kept = f_extractTestTitles(to);
      const lost = titles.filter((title) => !kept.includes(title));
      if (lost.length) gaps.push(`${to} 丢失用例：${lost.join('、')}`);
      // 预期：迁移目标文件全部被发现配置覆盖（不新增孤儿入口）
      if (!tokens.some((token) => f_covers(token, to))) uncovered.push(to);
    }
    assert.deepEqual(gaps, [], `迁移用例保留检查未通过：\n${gaps.join('\n')}`);
    assert.deepEqual(uncovered, [], `以下迁移后的 .ts 用例未被 npm test 发现配置覆盖：${uncovered.join('、')}`);
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：迁移完成后 npm test 的发现规则按 .ts 形态覆盖三分区（bin 分区此前只有 .mjs 通配，
 *       .ts 用例迁移后若不补发现项即成孤儿入口）。
 * 输入：真实清单 scripts.test 的发现项列表。
 * 预期：bin/config/ui 三个分区各至少有一个能覆盖 .ts 用例形态（*.test.ts 或 *-tests.ts）的
 *       发现项（样例路径按通配正则匹配）。迁移完成前 tests/bin 缺 .ts 形态通配，本例红灯。
 * 单号：REQ-20261218-001（SPEC-2）
 */
test('npm test 发现配置按 .ts 形态覆盖三分区', function testDiscoveryCoversTsFormsInAllPartitions() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const tokens = f_discoveryTokens(manifest);
    // 预期 0：清单的 test 脚本声明了 tests/ 测试发现项（.ts 形态覆盖核对以该发现项列表为准）
    assert.ok(tokens.length > 0, 'scripts.test 应包含 tests/ 开头的测试发现项');
    // 预期：每个分区都存在能覆盖 .ts 用例形态的发现项（样例路径按通配正则匹配）
    const uncovered = ['tests/bin', 'tests/config', 'tests/ui'].filter((partition) => {
      const samples = [`${partition}/probe.test.ts`, `${partition}/probe-tests.ts`];
      return !tokens.some((token) => samples.some((sample) => f_globToRegExp(token).test(sample)));
    });
    assert.deepEqual(
      uncovered,
      [],
      `以下分区的 npm test 发现配置没有能覆盖 .ts 用例形态的通配项：${uncovered.join('、')}`,
    );
  } finally {
    fs.t_unmock();
  }
});

// ---- npm pack 产物核对（看板 dev 本地打包按同一口径读取 --json 输出）----

// 私有：把 prepack 脚本解析到最终执行的命令——`npm run <脚本名>` 顺着清单取到被调用脚本的原命令，
// 其余形态原样返回。
function f_resolvePrepackCommand(scripts: Record<string, string>): string {
  let command = scripts.prepack ?? '';
  for (let i = 0; i < 5; i++) {
    const chain = /^npm run ([\w.-]+)(?:\s.*)?$/.exec(command.trim());
    if (!chain) break;
    command = scripts[chain[1]] ?? '';
  }
  return command;
}

// 私有：判断命令是否调用 vite build；vite build 默认把转换与产物日志打到 stdout（info 级）。
function f_runsViteBuild(command: string): boolean {
  return /(^|\s)(?:\S*\/)?vite(?:\s|$)/.test(command) && /(^|\s)build(\s|$)/.test(command);
}

// 私有：判断命令是否显式压掉 vite 的 stdout 日志（--logLevel warn|error / -l warn|error / --silent）。
function f_silencesViteLog(command: string): boolean {
  return /--logLevel[= ](?:warn|error)(?=\s|$)|(?:^|\s)-l[ ](?:warn|error)(?=\s|$)|(?:^|\s)--silent(?=\s|$)/.test(command);
}

/**
 * 场景：看板本地打包用 `npm pack --json` 的 stdout 核对包名、版本与文件名；prepack 钩子的输出
 *       会混在同一段 stdout 里，钩子里的 vite build 默认把构建日志打到 stdout，打包成功也会被判为
 *       「产物校验失败 ?@?（无文件名）」。
 * 输入：真实清单的 scripts（prepack 钩子及其经 `npm run` 引用到的脚本命令）。
 * 预期：清单声明 prepack 钩子且能解析到具体命令；钩子链路调用 vite build 时显式压掉 stdout 日志。
 *       （项目纪律要求测试内子进程门面必须 mock，不能在用例里真实执行 npm pack，故按配置守护。）
 * 单号：REQ-20261218-002
 */
test('prepack 钩子不让 vite build 往 stdout 打印日志', function testPrepackKeepsNpmPackJsonOutputClean() {
  fs.t_mock({ exclude: [projectRoot] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const scripts: Record<string, string> = manifest.scripts ?? {};
    const command = f_resolvePrepackCommand(scripts);
    // 预期 1：清单声明 prepack 钩子（产物含 dist，打包前必须构建）
    assert.ok(typeof scripts.prepack === 'string' && scripts.prepack.trim(), '清单应声明 prepack 钩子，打包前先构建 dist');
    // 预期 2：钩子链路解析得到可执行命令（npm run 引用的脚本必须在清单里存在）
    assert.ok(command.trim(), `prepack 钩子应能解析到具体命令：${scripts.prepack}`);
    // 预期 3：钩子链路调用 vite build 时必须显式压掉 stdout 日志，否则 npm pack --json 的输出被
    //构建日志污染，看板本地打包的产物校验会误报失败
    if (f_runsViteBuild(command)) {
      assert.ok(
        f_silencesViteLog(command),
        `prepack 钩子的 vite build 应带 --logLevel warn（或更低）以免污染 npm pack --json 的 stdout：${command}`,
      );
    }
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：0.2.0 稳定版首次发布检查完成后，检查结论必须留痕在条目报告里，缺检查、缺结论时无法追溯。
 * 输入：REQ-20261219-003 的 0.2.0 发布检查报告、当前清单版本与版本计划 BLD-20261219-001。
 * 预期：报告存在，写明第 1 次、版本 0.2.0、版本计划、四个已合入依据条目和六份发布文档的处理结论。
 * 单号：REQ-20261219-003
 */
test('0.2.0 发布检查报告具备完整的复核依据', function testStableReleaseReportEvidence() {
  fs.t_mock({ exclude: [fileURLToPath(f_root)] });
  try {
    // 输入：读取当前清单，并定位 0.2.0 发布检查的真实交付报告。
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const reportPath = new URL('agent-team-board/data/requirements/REQ-20261219-003/test-report.md', f_root);
    // 预期 1：清单版本为本次发布检查对应的 0.2.0；0.2.0 的首次检查必须交付报告。
    assert.equal(manifest.version, '0.2.0', '本次发布检查对应的清单版本应为 0.2.0');
    assert.ok(fs.existsSync(reportPath), '条目应交付 0.2.0 发布检查 test-report.md，缺少报告时验收失败');
    const report = fs.readFileSync(reportPath, 'utf8');
    // 预期 2：报告定位检查轮次、发布版本和版本计划。
    assert.match(report, /第\s*1\s*次/, '报告应写明第 1 次发布检查');
    assert.ok(report.includes('0.2.0'), '报告应写明发布版本 0.2.0');
    assert.ok(report.includes('BLD-20261219-001'), '报告应写明版本计划 BLD-20261219-001');
    // 预期 3：每个已合入依据条目和每份发布文档的处理结论均可在报告中定位。
    for (const id of ['BUG-20261218-003', 'BUG-20261218-004', 'REQ-20261218-001', 'REQ-20261218-002']) {
      assert.ok(report.includes(id), `报告应记录合入依据 ${id}`);
    }
    for (const file of f_releaseDocuments) {
      assert.ok(report.includes(file), `报告应记录 ${file} 的处理结论`);
    }
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：包已公开发布到 npm（清单不再声明 private），仓库必须交付一份且仅一份许可证正文。
 * 输入：项目根下的许可证候选文件（LICENSE、LICENSE.md、LICENSE.txt、COPYING）与清单的 license 字段。
 * 预期：候选文件中恰好存在一份许可证正文，内容为 MIT 授权文本；清单声明 license 为 MIT
 *       （项目清单未声明许可协议时按默认 MIT 准备），不因扩展名重复生成多份副本。
 * 单号：REQ-20261219-003
 */
test('公开发布的仓库交付唯一一份 MIT 许可证', function testPublicReleaseHasSingleMitLicense() {
  fs.t_mock({ exclude: [fileURLToPath(f_root)] });
  try {
    // 输入：读取实际清单和许可证候选文件。
    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    const candidates = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];
    const present = candidates.filter((file) => fs.existsSync(new URL(file, f_root)));
    // 预期 1：根目录恰好保留一份许可证正文，无重复副本。
    assert.equal(present.length, 1, `根目录应恰好保留一份许可证正文（候选：${candidates.join('、')}），当前发现 ${present.length} 份`);
    // 预期 2：许可证正文为 MIT 授权文本（项目清单未声明许可协议时默认按 MIT 准备）。
    const license = fs.readFileSync(new URL(present[0], f_root), 'utf8');
    assert.match(license, /\bMIT\b/, '许可证正文应声明 MIT 许可协议');
    assert.match(license, /Permission is hereby granted, free of charge/, '许可证正文应包含 MIT 授权条款原文');
    // 预期 3：清单把许可协议声明为 MIT，与许可证正文一致。
    assert.equal(manifest.license, 'MIT', '项目清单应声明 license 为 MIT，与许可证正文一致');
  } finally {
    fs.t_unmock();
  }
});
