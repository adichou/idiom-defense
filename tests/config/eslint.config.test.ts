import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Linter } from 'eslint';
import fs from 'litenvi-node/lite-fs.mjs';
import config from '../../eslint.config.mjs';

const projectRoot = fileURLToPath(new URL('../../', import.meta.url));

// 通过项目入口加载配置，验证工厂产出的插件和规则。
test('ESLint 配置启用 ATB 插件及规则', function testESLintConfig() {
  assert.ok(config.some(block => block.plugins?.atb), '应注册 ATB 插件');
  assert.ok(config.some(block => block.rules?.['atb/no-silent-catch'] === 'error'), '应启用静默捕获规则');
});

// 上游 atb-eslint-plugin REQ-20261217-001 定稿规则 ID（属主 2026-12-18 定名）：检测受管浏览器
// 源码向页面全局发布未登记接口。上游更名时须同步本文件断言与条目 README 的规格。
const f_RULE_ID = 'atb/no-unregistered-browser-global-export';
// 本单定稿登记入口：测试专用只读观察快照按 t_ 前缀命名（原 __idiomObservation 不予登记，
// 双下划线形态报 unnamedLevelGlobalExport）。登记文件与属性名改动须同步条目 README 与测试侧读取点。
const f_ENTRY = { file: 'preview/main.ts', property: 't_idiomObservation' };

// 私有：以真实项目 ESLint 配置对虚拟 preview 文件名执行 lint 回归，返回目标规则消息数组。
// 用 Linter 官方 API + 项目真实配置数组，夹具代码不落盘、不改业务源码；
// 虚拟文件名决定命中的配置块（preview/ 为受管浏览器源码目录）。
const f_linter = new Linter();
function f_ruleHits(filename: string, code: string, cfg = config): Linter.LintMessage[] {
  return f_linter.verify(code, cfg as Linter.Config, { filename }).filter(
    message => message.ruleId === f_RULE_ID && message.severity === 2,
  );
}

// 私有：断言一条写入片段恰好报出指定 messageId 的目标规则 error（登记/级别诊断逐形态钉死）。
function f_assertDiagnostic(label: string, filename: string, code: string, messageId: string, cfg = config): void {
  const hits = f_ruleHits(filename, code, cfg);
  assert.ok(
    hits.some(hit => hit.messageId === messageId),
    `${filename} ${label}：应被 ${f_RULE_ID} 以 error 报 ${messageId}，实际：${JSON.stringify(hits.map(({ messageId: id, line, column }) => ({ id, line, column })))}（当前插件版本尚未包含该规则或登记未接线）`,
  );
}

// 私有：以真实项目配置为基础，把登记清单替换为探针条目的派生配置（仅用于验证「登记形态本身
// 不豁免双下划线」；登记数据是规则选项，插件、解析面与全部规则块保持项目真实配置不变）。
function f_probeConfig(entry: { file: string; property: string; description: string }) {
  return config.map((block) => {
    const ruleOptions = block?.rules?.[f_RULE_ID];
    if (!ruleOptions) return block;
    return { ...block, rules: { ...block.rules, [f_RULE_ID]: ['error', { ...ruleOptions[1], entries: [entry] }] } };
  });
}

/**
 * 场景：t_idiomObservation 是唯一登记入口——preview/main.ts 真实源码（改名并登记后）lint 零
 *       诊断放行；同形写入出现在未登记文件（preview/field.ts）被拦（登记按文件绑定）；
 *       旧名 __idiomObservation 写在登记文件本身也被拦（登记按精确属性名绑定，改名是硬约束，
 *       双下划线形态即使登记也会报 unnamedLevelGlobalExport，见级别约束用例）。
 * 输入：经 lite-fs 读取的真实 preview/main.ts 源码，以及两条类型断言别名写入片段。
 * 预期：main.ts 真实源码零条该规则 error；field.ts 写 t_idiomObservation、main.ts 写
 *       __idiomObservation 均报 unregisteredGlobalExport；登记未接线即后两条断言红灯
 *       （本单红灯基线）；main.ts 改名+登记缺一即预期 1 红灯。
 * 单号：REQ-20261217-001
 */
test('登记入口 t_idiomObservation 放行且旧名与新文件写入被拦', function testRegisteredObservationEntryIsAllowlisted() {
  // 预期 0：页面全局写入检查随 ATB 插件提供，真实配置应注册插件
  assert.ok(config.some(block => block.plugins?.atb), '登记放行能力依赖 ATB 插件，项目配置应注册插件');
  fs.t_mock({ exclude: [projectRoot] });
  try {
    // 预期 1：登记入口所在文件的真实源码 lint 放行（不产生该规则的任何 error）
    const mainSource = fs.readFileSync(new URL('../../preview/main.ts', import.meta.url), 'utf8');
    const mainHits = f_ruleHits(f_ENTRY.file, mainSource);
    assert.deepEqual(
      mainHits,
      [],
      `登记入口 ${f_ENTRY.file}（写入 ${f_ENTRY.property}）不应被 ${f_RULE_ID} 报错，实际：${JSON.stringify(mainHits.map(({ messageId: id, line, column }) => ({ id, line, column })))}`,
    );
    // 预期 2：登记名写入未登记文件仍被拦（登记按「文件 + 精确属性名」绑定，不做目录级豁免）
    f_assertDiagnostic(
      '写入登记名 t_idiomObservation',
      'preview/field.ts',
      `const w = window as unknown as { ${f_ENTRY.property}?: unknown };\nw.${f_ENTRY.property} = { seed: 1 };\nvoid w;`,
      'unregisteredGlobalExport',
    );
    // 预期 3：旧名 __idiomObservation 写在登记文件本身也被拦（改名是登记前置条件）
    f_assertDiagnostic(
      '写入旧名 __idiomObservation',
      f_ENTRY.file,
      'const w = window as unknown as { __idiomObservation?: unknown };\nw.__idiomObservation = { seed: 1 };\nvoid w;',
      'unregisteredGlobalExport',
    );
  } finally {
    fs.t_unmock();
  }
});

/**
 * 场景：__game、__advance、__render 保持不可用，新造调试入口同样无暗道——受管浏览器源码
 *       （preview/）以 window 别名（含 TypeScript 类型断言）、点访问、静态方括号键、
 *       Object.assign、Object.defineProperty 挂回任一旧入口或登记外新入口时，lint 以 error 检出。
 * 输入：真实项目 ESLint 配置对 preview/ 下虚拟文件名的 9 条写入片段
 *       （3 条旧入口的 TS 类型断言别名 + 4 条无类型标注的 JS 常见写入形态
 *       + 1 条新造入口 + 1 条动态键无法静态确定形态）。
 * 预期：前 8 条片段报 unregisteredGlobalExport error，动态键片段报 unstaticGlobalWrite
 *       error；规则未接线或任一形态漏检即红灯（本单红灯基线；JS 片段必须用纯 JS 形态，
 *       TS 类型标注会使 Espree 解析失败而漏检）。
 * 单号：REQ-20261217-001
 */
test('未登记旧入口挂回受管浏览器源码被 lint 检出', function testUnregisteredLegacyEntriesAreFlagged() {
  // 预期 0：页面全局写入检查随 ATB 插件提供，真实配置应注册插件
  assert.ok(config.some(block => block.plugins?.atb), '未登记全局写入检查依赖 ATB 插件，项目配置应注册插件');
  const snippets = [
    { label: 'TS 类型断言别名挂回 __game', filename: 'preview/probe.ts', code: 'const w = window as unknown as { __game?: unknown };\nw.__game = { probe: true };\nvoid w;' },
    { label: 'TS 类型断言别名挂回 __advance', filename: 'preview/probe.ts', code: 'const w = window as unknown as { __advance?: unknown };\nw.__advance = (): void => {};\nvoid w;' },
    { label: 'TS 类型断言别名挂回 __render', filename: 'preview/probe.ts', code: 'const w = window as unknown as { __render?: unknown };\nw.__render = (): void => {};\nvoid w;' },
    { label: 'JS 别名点写入 __game', filename: 'preview/probe.mjs', code: 'const w = window;\nw.__game = { probe: true };\nexport { w };' },
    { label: '静态方括号键挂 __advance', filename: 'preview/probe.mjs', code: 'window["__advance"] = () => {};' },
    { label: 'Object.assign 挂 __render', filename: 'preview/probe.mjs', code: 'Object.assign(window, { __render: () => {} });' },
    { label: 'Object.defineProperty 挂 __game', filename: 'preview/probe.mjs', code: 'Object.defineProperty(window, "__game", { value: () => {} });' },
    { label: '新造未登记调试入口 __debugProbe', filename: 'preview/probe.mjs', code: 'window.__debugProbe = { on: true };' },
    { label: '动态键写入无法静态确定', filename: 'preview/probe.mjs', code: 'const key = "__dynamic";\nwindow[key] = { on: true };' },
  ];
  for (const { label, filename, code } of snippets) {
    // 预期 1：登记外写入报 unregisteredGlobalExport、动态键报 unstaticGlobalWrite
    //（规则未接线时无任何消息，即本单红灯；末条动态键的诊断为可操作指引，同属该规则 error）
    f_assertDiagnostic(label, filename, code, label.startsWith('动态键') ? 'unstaticGlobalWrite' : 'unregisteredGlobalExport');
  }
});

/**
 * 场景：登记入口沿用 f_/i_/t_/无前缀同一套级别口径——f_ 文件私有实现不得出现在页面全局
 *       导出面（f_ 属性名、登记入口直挂 f_ 实现）；已登记句柄对象字面量顶层 i_/t_ 成员须与
 *       句柄受众相干；生产浏览器源码不得消费 t_ 入口；双下划线形态即使登记也不予登记。
 * 输入：真实项目配置（登记 t_idiomObservation）下的 4 条级别违规片段 + 探针派生配置
 *       （登记 __debugProbe）下的 1 条双下划线写入片段；夹具不落盘。
 * 预期：五条片段分别报 filePrivateGlobalExport / globalHandleLevelExceed /
 *       testOnlyGlobalConsumed / unnamedLevelGlobalExport error；规则未接线即全部红灯
 *       （本单红灯基线，实施后由登记接线与改名转绿）。
 * 单号：REQ-20261217-001
 */
test('页面全局入口级别约束生效', function testGlobalEntryLevelConstraints() {
  // 预期 0：页面全局写入检查随 ATB 插件提供，真实配置应注册插件
  assert.ok(config.some(block => block.plugins?.atb), '级别约束检查依赖 ATB 插件，项目配置应注册插件');
  // 预期 1：f_ 属性名不得挂上页面全局（f_ 界线先于登记门槛，登记与否都拦）
  f_assertDiagnostic(
    'f_ 属性名挂全局',
    'preview/probe.mjs',
    'window.f_helper = () => {};',
    'filePrivateGlobalExport',
  );
  // 预期 2：登记入口直挂 f_ 私有实现被拦（诊断落在实现引用处）
  f_assertDiagnostic(
    '登记入口直挂 f_ 实现',
    f_ENTRY.file,
    'function f_buildSnapshot() { return {}; }\nconst w = window as unknown as { t_idiomObservation?: unknown };\nw.t_idiomObservation = f_buildSnapshot;\nvoid w;',
    'filePrivateGlobalExport',
  );
  // 预期 3：t_ 句柄对象字面量顶层的 i_ 成员与句柄受众不符被拦（返回面相干）
  f_assertDiagnostic(
    't_ 句柄挂 i_ 成员',
    f_ENTRY.file,
    'const w = window as unknown as { t_idiomObservation?: unknown };\nw.t_idiomObservation = { i_state: 1 };\nvoid w;',
    'globalHandleLevelExceed',
  );
  // 预期 4：生产浏览器源码消费 t_ 入口被拦（测试侧读取不在受检面，不受本断言影响）
  f_assertDiagnostic(
    '生产源码消费 t_ 入口',
    'preview/probe.mjs',
    'const observed = window.t_idiomObservation;\nvoid observed;',
    'testOnlyGlobalConsumed',
  );
  // 预期 5：双下划线形态即使登记也不予登记（改名是硬约束，登记 __ 名照样报错）
  f_assertDiagnostic(
    '登记双下划线形态 __debugProbe',
    'preview/probe.ts',
    'const w = window as unknown as { __debugProbe?: unknown };\nw.__debugProbe = { on: true };\nvoid w;',
    'unnamedLevelGlobalExport',
    f_probeConfig({ file: 'preview/probe.ts', property: '__debugProbe', description: '分析探针：验证双下划线形态不予登记' }),
  );
});
