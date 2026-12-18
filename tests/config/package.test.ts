import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const f_root = new URL('../../', import.meta.url);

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

const f_releaseDocuments = ['README.md', 'GUIDE.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'DESIGN.md'];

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
