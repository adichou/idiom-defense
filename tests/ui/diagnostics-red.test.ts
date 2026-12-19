import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview';

const PROJECT_ROOT = resolve(import.meta.dirname, '../..');
type Page = ReturnType<typeof browser.t_page>;

// BUG-20261217-002 红灯基线：tests/export 内核契约迁移所需的测试构建诊断界面（README EXPECT-04 交付项）。
// 诊断页 /diagnostics.html 仅测试构建输出，覆盖普通界面无法触发的三类契约——
// 配置契约校验拒绝（config-validate）、RNG 抽样统计（rng-sample）、内核非法索引拒绝（slot-contract）；
// 页面经浏览器真实填单并点击运行，调用生产实现展示实际结果或诊断错误；接线前该页 404，用例在状态断言处红灯。

// 同文件用例共享同一预览服务与浏览器（首例启动，after 钩子统一收尾，与 migration-red 同模式）。
after(async () => {
  await browser.t_close();
  await i_stopPreviewDev();
});

// 在诊断页选择场景、填写 JSON 参数并点击运行，返回结果面板文本与诊断错误标记。
async function f_runScenario(page: Page, scenario: string, input: string): Promise<{ text: string; isError: boolean }> {
  await page.locator('[data-diag-scenario]').selectOption(scenario);
  await page.locator('[data-diag-input]').fill(input);
  await page.locator('[data-diag-run]').click();
  const result = page.locator('[data-diag-result]');
  await result.waitFor({ state: 'visible', timeout: 5000 });
  return {
    text: (await result.textContent()) ?? '',
    isError: (await result.getAttribute('data-diag-status')) === 'error',
  };
}

/**
 * 场景：测试构建诊断页经浏览器真实交互运行三类普通界面无法触达的内核契约
 *       （config-validate / rng-sample / slot-contract），结果必须来自生产实现而非预置。
 * 输入：经真实预览进入游戏首页后导航 /diagnostics.html；三场景依次填写
 *       {"level":5,"perWave":3}、{"items":["a","b"],"weights":[0,1],"samples":10000}、
 *       {"slot":99} 并点击运行；另填非法 JSON（not-json）验证诊断错误路径。
 * 预期：诊断页在测试构建可访问（HTTP 200）；C9 场景展示生产校验器错误（含 levels[5] 与约束码 C9）；
 *       全权重 [0,1] 场景 10000 次采样全部落在 b（计数 a:0/b:10000）；越界槽位 99 场景展示 accepted:false；
 *       非法 JSON 输入展示诊断错误（data-diag-status="error"）而非成功结果。
 * 单号：BUG-20261217-002
 */
test('诊断页三类契约场景经界面运行并展示真实结果', { timeout: 300_000 }, async function testDiagnosticsPageRunsContractScenarios() {
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await page.goto(`http://127.0.0.1:${port}/`);

  // 预期 1：测试构建提供诊断页，同源导航返回 200（接线前 404，红灯在此）
  const home = await page.goto(`http://127.0.0.1:${port}/diagnostics.html`);
  assert.equal(
    home?.status(),
    200,
    `测试构建应提供诊断页 /diagnostics.html（BUG-20261217-002 EXPECT-04 交付项），实际状态 ${home?.status()}`,
  );

  // 预期 2：config-validate 场景展示生产校验器真实错误（关卡号 + 约束码）
  const c9 = await f_runScenario(page, 'config-validate', '{"level":5,"perWave":3}');
  assert.equal(c9.isError, false, `合法场景参数不应标记为诊断错误，实际：${c9.text}`);
  const c9Report = JSON.parse(c9.text);
  assert.ok(
    Array.isArray(c9Report.errors) && c9Report.errors.some((e: string) => e.includes('levels[5]') && e.includes('C9')),
    `诊断页应展示 C9 校验错误（含 levels[5] 与 C9），实际：${c9.text}`,
  );

  // 预期 3：rng-sample 场景全权重 [0,1] 下 10000 次真实采样全部落在 b
  const rng = await f_runScenario(page, 'rng-sample', '{"items":["a","b"],"weights":[0,1],"samples":10000}');
  assert.deepEqual(
    JSON.parse(rng.text),
    { a: 0, b: 10000 },
    `全权重 [0,1] 的 10000 次采样应全部落在 b，实际：${rng.text}`,
  );

  // 预期 4：slot-contract 场景越界槽位 99 被生产内核拒绝
  const slot = await f_runScenario(page, 'slot-contract', '{"slot":99}');
  assert.deepEqual(JSON.parse(slot.text), { slot: 99, accepted: false }, `越界槽位应展示拒绝结果，实际：${slot.text}`);

  // 预期 4b：slot-contract 场景手牌上限契约——连续 gainCard 填满 8 张、第 9 张被拒
  //（页面无法自然触达：单局可拼成语经内核 dup 去重、词库有限且开局布阵消耗，自然峰值低于上限）
  const handLimit = await f_diagRun(page, 'slot-contract', '{"hand":true}');
  assert.deepEqual(
    handLimit.gains,
    [1, 2, 3, 4, 5, 6, 7, 8],
    `连续 gainCard 应逐张累加到 8，实际：${JSON.stringify(handLimit)}`,
  );
  assert.equal(handLimit.handSize, 8, '手牌应停在上限 8 张');
  assert.equal(handLimit.ninthAccepted, false, '第 9 张 gainCard 应被 hasRoom=false 拒绝（返回 null）');

  // 预期 5：非法 JSON 输入展示诊断错误而非成功结果
  const bad = await f_runScenario(page, 'config-validate', 'not-json');
  assert.equal(bad.isError, true, `非法输入应标记诊断错误，实际：${bad.text}`);
  assert.notEqual(bad.text.trim(), '', '诊断错误应带说明文本');
});

// 读取仓库内真实配置（lite-fs 未 mock 时透传真实 fs；用例链内装配纪律由本 helper 内置 t_mock/t_unmock）。
function f_config(name: string) {
  fs.t_mock({ exclude: [PROJECT_ROOT] });
  try {
    return JSON.parse(fs.readFileSync(new URL(`../../assets/resources/config/${name}.json`, import.meta.url), 'utf8'));
  } finally {
    fs.t_unmock();
  }
}

// 在诊断页运行一个场景并返回结果面板文本与诊断错误标记（与 SC-2 同一交互面）。
async function f_diagRun(page: Page, scenario: string, input: string) {
  await page.locator('[data-diag-scenario]').selectOption(scenario);
  await page.locator('[data-diag-input]').fill(input);
  await page.locator('[data-diag-run]').click();
  const result = page.locator('[data-diag-result]');
  await result.waitFor({ state: 'visible', timeout: 5000 });
  const text = (await result.textContent()) ?? '';
  const isError = (await result.getAttribute('data-diag-status')) === 'error';
  assert.equal(isError, false, `场景 ${scenario} 不应走诊断错误路径，实际：${text}`);
  return JSON.parse(text);
}

/**
 * 场景：M1 轨道契约（原 tests/export/battlecore 轨道用例迁移）经诊断页 slot-contract 场景家族
 *       的 {track:true} 形态在浏览器内运行生产 PathTrack 并输出真实几何。
 * 输入：第 1 关真实配置（levels[0].slots / S_MAIN 模板），输入 {"track":true}。
 * 预期：格位数等于关卡烘焙值；长度约 1853（1800–1950，圆角等距采样口径）；
 *       采样点数 ≈ 长度/12（容差 2）；y-down 坐标沿路径单调推进；终点即出口 (620,745)（±2px）。
 * 单号：BUG-20261217-002（迁移对照 battlecore·testM1TrackSamplingAndSlots）
 */
test('诊断页轨道契约：第 1 关 PathTrack 等距采样与出口几何', { timeout: 120_000 }, async function testDiagnosticsTrackContract() {
  const levels = f_config('levels');
  const level = levels.find((entry: { level: number }) => entry.level === 1);
  assert.ok(level, '配置应有第 1 关');
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.goto(`http://127.0.0.1:${port}/diagnostics.html`);
  const track = await f_diagRun(page, 'slot-contract', '{"track":true}');
  // 预期 1：格位数与关卡烘焙格位一致（构造入参与 levels[0] 相同）
  assert.equal(track.slots, level.slots, `轨道格位数应等于第 1 关烘焙值 ${level.slots}`);
  // 预期 2：长度约 1875 口径（1800–1950），约每 12px 一个采样点（容差 2）
  assert.ok(track.totalLength > 1800 && track.totalLength < 1950, `轨道长度应在 (1800,1950)，实际 ${track.totalLength}`);
  assert.ok(
    Math.abs(track.points - track.totalLength / 12) <= 2,
    `采样点数 ${track.points} 应 ≈ 长度/12（${(track.totalLength / 12).toFixed(1)}，容差 2）`,
  );
  // 预期 3：y-down 坐标沿路径单调推进；终点即出口 (620,745)
  assert.ok(track.start.y < track.mid.y && track.mid.y < track.exit.y, 'y-down 坐标应沿路径推进（start<mid<exit）');
  assert.ok(Math.hypot(track.exit.x - 620, track.exit.y - 745) < 2, `终点应即出口 (620,745)，实际 (${track.exit.x},${track.exit.y})`);
});

/**
 * 场景：烘焙数据契约（原 tests/export/genLevels 五条守护用例迁移）经诊断页 config-validate
 *       场景在浏览器内运行生产 validateConfigs：空补丁全量放行 + 非法补丁族报错含关卡号与约束码；
 *       并经游戏首页佐证 30 关选关列表与单关 Boss 呈现。
 * 输入：空补丁 {}；把第 1 关发字批改成 5 批（C11）；把第 30 关 bossHp 抬到超窗量级（C15）；
 *       删一种精英（C16）；破坏 S03 击杀窗口守恒（C18）；C9 代表例由 SC-2 承载。
 * 预期：空补丁 errors 为空（C1–C19 构建期契约全部放行，含 monsterCurve/bossCurve/出怪间隔烘焙公式）；
 *       各非法补丁的错误分别含 levels[1]+C11、levels[30]+C15、C16、C18；首页 30 个关卡节点齐全、
 *       第 1 关面板呈现 Boss 卫懿公。
 * 单号：BUG-20261217-002（迁移对照 genLevels·烘焙数据/结构公式/格位约束/Boss 绑定/C15/兵种/校验报告/
 *       怪物曲线烘焙 八条；testValidationReportsLevelAndConstraint 的非法族在本例承接）
 */
test('诊断页烘焙契约：空补丁全量放行，非法补丁族报错含关卡与约束码', { timeout: 180_000 }, async function testDiagnosticsBakedConfigContracts() {
  const levels = f_config('levels');
  const units = f_config('units');
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.goto(`http://127.0.0.1:${port}/diagnostics.html`);

    // 预期 1：空补丁 = 烘焙数据全量校验放行（C1–C19 + 烘焙公式，errors 为空）
    const clean = await f_diagRun(page, 'config-validate', '{}');
    assert.deepEqual(clean.errors, [], `烘焙数据应通过全部契约校验，实际：${clean.errors.join('; ')}`);

    // 预期 2：C11 发字批数破坏 → 报错含 levels[1] 与 C11
    const level1 = levels.find((entry: { level: number }) => entry.level === 1);
    const fiveBatches = [...level1.refillChars, level1.refillChars[0]];
    const fiveIdioms = [...level1.refillIdioms, level1.refillIdioms[0]];
    const c11 = await f_diagRun(page, 'config-validate', JSON.stringify({
      level: 1,
      refillChars: fiveBatches,
      refillIdioms: fiveIdioms,
    }));
    assert.ok(
      c11.errors.some((e: string) => e.includes('levels[1]') && e.includes('C11')),
      `应报告第 1 关 C11 发字批数，实际：${c11.errors.join('; ')}`,
    );

    // 预期 3：C15 Boss 血量超窗 → 报错含 levels[30] 与 C15
    const c15 = await f_diagRun(page, 'config-validate', JSON.stringify({ level: 30, bossHp: 99_999_999 }));
    assert.ok(
      c15.errors.some((e: string) => e.includes('levels[30]') && e.includes('C15')),
      `应报告第 30 关 C15 血量超窗，实际：${c15.errors.join('; ')}`,
    );

    // 预期 4：C16 精英兵种缺失 → 报错含 C16（units.json 唯一数据源）
    const c16 = await f_diagRun(page, 'config-validate', JSON.stringify({
      units: { ...units, eliteUnits: units.eliteUnits.slice(0, 4) },
    }));
    assert.ok(c16.errors.some((e: string) => e.includes('C16')), `应报告 C16 兵种数量，实际：${c16.errors.join('; ')}`);

    // 预期 5：C18 击杀窗口守恒破坏 → 报错含 C18（S03 hpMul×speedMul 超出 [0.99,1.01]）
    const stretched = units.smallUnits.map((u: { id: string }) => (u.id === 'S03' ? { ...u, hpMul: 1.3, speedMul: 1.3 } : u));
    const c18 = await f_diagRun(page, 'config-validate', JSON.stringify({
      units: { ...units, smallUnits: stretched },
    }));
    assert.ok(
      c18.errors.some((e: string) => e.includes('C18') && e.includes('S03')),
      `应报告 C18 S03 击杀窗口，实际：${c18.errors.join('; ')}`,
    );

    // 预期 6：游戏首页佐证——30 关选关列表齐全（四卷阶段页签遍历），第 1 关面板呈现 Boss
    await page.goto(`http://127.0.0.1:${port}/`);
    const levelNames = new Set<string | null>();
    const tabs = page.getByRole('tablist', { name: '关卡阶段' }).getByRole('tab');
    assert.equal(await tabs.count(), 4, '选关列表应有四个阶段卷');
    for (let i = 0; i < await tabs.count(); i++) {
      await tabs.nth(i).click();
      await page.clock.runFor(20);
      for (const node of await page.locator('[data-action^="level:"]').all()) {
        levelNames.add(await node.getAttribute('aria-label'));
      }
    }
    for (let n = 1; n <= 30; n++) {
      assert.ok(
        [...levelNames].some((label) => (label ?? '').startsWith(`第${n}关`)),
        `选关列表应含第 ${n} 关节点`,
      );
    }
    assert.ok(
      (await page.locator('.level-panel').textContent())?.includes('第 01 关 · Boss 卫懿公'),
      '第 1 关面板应呈现本关 Boss 卫懿公',
    );
  } finally {
    await browser.t_close();
  }
});

/**
 * 场景：RNG 内核契约（原 tests/export/rng 四条用例迁移）经诊断页 rng-sample 场景
 *       在浏览器内运行生产 Rng：同种子双流逐位一致、异种子序列不同、大样本值域落 [0,1)、
 *       大样本频率符合权重 7:3（0.7±0.03）。全权重 [0,1] 单点收敛由 SC-2 代表例承载。
 * 输入：{seedA:42,seedB:42,samples:100}、{seedA:1,seedB:2,samples:10}、{seed:7,samples:1000}、
 *       {items:["a","b"],weights:[7,3],samples:10000}。
 * 预期：同种子 identical=true 且序列逐位一致；异种子 identical=false 且序列不同；
 *       值域统计 min≥0/max<1；7:3 万次采样频率 0.7±0.03 且计数守恒。
 * 单号：BUG-20261217-002（迁移对照 rng·同种子/异种子/值域/频率 四条）
 */
test('诊断页 RNG 契约：同种子一致、异种子不同、值域与频率符合权重', { timeout: 120_000 }, async function testDiagnosticsRngSamplingModes() {
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.goto(`http://127.0.0.1:${port}/diagnostics.html`);

  // 预期 1：同种子双流 100 次采样逐位一致（关卡烘焙与战斗掉落可复现性的根基）
  const same = await f_diagRun(page, 'rng-sample', '{"seedA":42,"seedB":42,"samples":100}');
  assert.equal(same.identical, true, '同种子两条流应逐位一致');
  assert.deepEqual(same.a, same.b, '同种子两条流的序列应相等');
  for (const [index, value] of same.a.entries()) {
    assert.ok(value >= 0 && value < 1, `同种子流第 ${index + 1} 个采样 ${value} 应落在 [0,1)`);
  }

  // 预期 2：异种子序列不同（随机源不退化）
  const diff = await f_diagRun(page, 'rng-sample', '{"seedA":1,"seedB":2,"samples":10}');
  assert.equal(diff.identical, false, '种子 1 与种子 2 的序列不应相同');
  assert.notDeepEqual(diff.a, diff.b, '异种子前 10 个采样不应完全相同');

  // 预期 3：大样本 next() 值域统计落在 [0,1)
  const range = await f_diagRun(page, 'rng-sample', '{"seed":7,"samples":1000}');
  assert.equal(range.samples, 1000, '值域统计应覆盖 1000 次采样');
  assert.ok(range.min >= 0 && range.max < 1, `1000 次采样值域 [${range.min},${range.max}) 应落在 [0,1)`);
  assert.equal(range.inUnitInterval, true, '值域标记应为 inUnitInterval=true');

  // 预期 4：大样本频率符合权重 7:3（0.7±0.03），计数守恒
  const freq = await f_diagRun(page, 'rng-sample', '{"items":["a","b"],"weights":[7,3],"samples":10000}');
  assert.equal(freq.a + freq.b, 10000, '采样计数应守恒');
  assert.ok(
    Math.abs(freq.a / 10000 - 0.7) < 0.03,
    `a 的采样频率 ${freq.a / 10000} 应接近权重 0.7（±0.03）`,
  );
});

/**
 * 场景：Boss 驻留攻城内核契约（原 tests/export/battlecore 攻城用例迁移）经诊断页
 *       slot-contract 场景家族的 {siege:true} 形态在浏览器内驱动生产 BattleCore：
 *       Boss 走到终点驻留后按守城预算攻城，恰扣满基地生命后战败。
 * 输入：浏览器内构造生产 BattleCore（单怪波 + 弱武将清波 + Boss 不可击破，与迁移前内核用例同口径）。
 * 预期：攻城间隔 = siegeBudgetSec/baseHp = 4 秒（C14）；恰驻留一次；驻留后约 4 秒首扣、
 *       第二扣再隔约 4 秒；恰好扣满 10 点；终局 lose。
 * 单号：BUG-20261217-002（迁移对照 battlecore·testBossCampDrainsBaseHp）
 */
test('诊断页攻城契约：Boss 驻留后按 4 秒间隔恰扣满基地生命', { timeout: 120_000 }, async function testDiagnosticsSiegeKernelContract() {
  const balance = f_config('balance');
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.goto(`http://127.0.0.1:${port}/diagnostics.html`);
  const siege = await f_diagRun(page, 'slot-contract', '{"siege":true}');
  // 预期 1：攻城间隔由守城预算推导（C14：40 ÷ 生命上限 10 = 每 4 秒扣 1）
  assert.equal(siege.siegeIntervalSec, balance.boss.siegeBudgetSec / balance.baseHp, '攻城间隔应由守城预算推导（C14）');
  assert.equal(siege.siegeIntervalSec, 4, '守城预算 40 ÷ 生命上限 10 = 每 4 秒扣 1');
  // 预期 2：Boss 恰驻留一次，驻留后按 4 秒节奏扣血
  assert.ok(siege.campAt !== null, '应观察到 Boss 驻留');
  assert.equal(siege.drainCount, balance.baseHp, `Boss 驻留应恰好扣满基地生命 ${balance.baseHp} 点`);
  assert.ok(
    siege.drains[0] >= 3.8 && siege.drains[0] <= 4.3,
    `首次攻城扣血应在驻留后约 4 秒（实际 ${siege.drains[0]}s）`,
  );
  assert.ok(
    siege.drains[1] - siege.drains[0] >= 3.8 && siege.drains[1] - siege.drains[0] <= 4.3,
    `第二次攻城扣血应再隔约 4 秒（实际 ${(siege.drains[1] - siege.drains[0]).toFixed(1)}s）`,
  );
  // 预期 3：扣满后战败；复活恢复 5 点、清空小怪只留 Boss、Boss 血量保留、仅一次
  assert.equal(siege.baseHpEnd, 0, '基地生命应被扣至 0');
  assert.equal(siege.state, 'lose', 'Boss 驻留且防守无效时应战败');
  assert.equal(siege.revivedBaseHp, balance.ad.reviveBaseHp, '复活应恢复配置的基地生命（V2.4.1：5 点）');
  assert.equal(siege.bossHpPreserved, true, '复活应保留 Boss 血量（Boss 不受复活恢复影响）');
  assert.ok(
    siege.monstersAfterRevive.length === 1 && siege.monstersAfterRevive.every((m: { kind: string }) => m.kind === 'boss'),
    '复活应清空全部小怪只留 Boss',
  );
  assert.equal(siege.secondRevive, false, '复活仅一次（第二次复活应被拒）');
});
