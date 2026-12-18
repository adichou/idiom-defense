import assert from 'node:assert/strict';
import { test } from 'node:test';
import browser from 'litenvi-node/lite-browser.mjs';
// 入口链分析按 js 系候选优先解析无扩展名说明符，会命中同名 .mjs 形态；
// 按 TS 约定写 .js 说明符（运行时由 tsx 解析到同名 .ts），两条解析口径都落到本分区用的 .ts helper。
import { i_installClock } from './support/clock.js';
import { i_startPreview } from './support/preview.js';

type Page = ReturnType<typeof browser.t_page>;
type Locator = ReturnType<Page['locator']>;

// 拼词槽字块按钮（排除已选入拼词槽的字）。
function f_tiles(page: Page): Locator {
  return page.locator('[data-tile]:not(.in-tray)');
}

// 依次点击字块拼出指定成语，等待释义卡展示完毕（0.8s）后返回。
async function f_spell(page: Page, word: string): Promise<void> {
  for (const char of word) {
    await f_tiles(page).filter({ hasText: char }).first().click();
    await page.clock.runFor(20);
  }
  await page.getByRole('heading', { name: word, exact: true }).waitFor({ timeout: 3000 });
  await page.clock.runFor(900);
}

// 点选手牌后点击格位：等价于把选中的武将放到该格位（上阵即锁定）。
async function f_deployTo(page: Page, handIndex: number, slotIndex: number): Promise<void> {
  await page.locator('.hcard').nth(handIndex).click();
  await page.clock.runFor(20);
  await page.locator('.grid-slot').nth(slotIndex).click();
  await page.clock.runFor(20);
}

// 真实指针拖拽：pointerdown → 多段位移（>8px 阈值）→ 落点由 elementFromPoint 命中 [data-drop]。
async function f_drag(page: Page, from: Locator, to: Locator): Promise<void> {
  const source = await from.boundingBox();
  const target = await to.boundingBox();
  assert.ok(source && target, '拖拽两端都应有布局盒');
  const sx = source.x + source.width / 2;
  const sy = source.y + source.height / 2;
  const tx = target.x + target.width / 2;
  const ty = target.y + target.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move((sx + tx) / 2, (sy + ty) / 2, { steps: 4 });
  await page.mouse.move(tx, ty, { steps: 8 });
  await page.mouse.up();
  await page.clock.runFor(20);
}

// 拖到舞台顶部波次条（无 data-drop 区域）：手牌来源视同取消，不落位。
async function f_dragToEmptyArea(page: Page, from: Locator): Promise<void> {
  const source = await from.boundingBox();
  assert.ok(source, '拖拽起点应有布局盒');
  const sx = source.x + source.width / 2;
  const sy = source.y + source.height / 2;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(sx + 40, sy - 40, { steps: 4 });
  await page.mouse.move(360, 30, { steps: 8 });
  await page.mouse.up();
  await page.clock.runFor(20);
}

// 以 100ms 步长推进对局（与游戏 100ms 帧间隔上限对齐）。
async function f_runFor(page: Page, ms: number): Promise<void> {
  for (let frame = 0; frame < Math.ceil(ms / 100); frame++) await page.clock.fastForward(100);
}

// 推进战斗直到发字面板出现（只等待、不点掉面板；跨过发字暂停由调用方显式点「继续」），并守卫不战败。
// V2.4.2 每波 10 只、清波耗时更长，默认推进预算同步放宽（模拟内核实测第 4/8/12 波发字约在 470/980/1430 模拟秒）。
async function f_reachIssue(page: Page, maxTurns = 400): Promise<void> {
  const panel = page.locator('[aria-label="发字面板"]');
  const defeat = page.getByRole('heading', { name: '再接再厉' });
  for (let turn = 0; turn < maxTurns && !(await panel.isVisible()); turn++) {
    assert.ok(!(await defeat.isVisible()), '推进期间不应战败');
    await f_runFor(page, 1800);
  }
  if (!(await panel.isVisible())) {
    throw new Error(`未在推进预算内等到发字面板（wave=${await page.locator('#wave-label').textContent()} hp=${await page.locator('#hud-hp').textContent()}）`);
  }
  await panel.waitFor({ state: 'visible', timeout: 5000 });
}

// 选一个非前缀死字「走」拒绝掉：清零连击（§14.1 中断），让后续召唤保持 Lv1。
async function f_breakCombo(page: Page): Promise<void> {
  await f_tiles(page).filter({ hasText: '走' }).first().click();
  await page.clock.runFor(20);
  assert.equal(await page.locator('#toast').textContent(), '再接再厉，换个字试试', '死字应被拒绝并清零连击');
}

// 进入第 1 关完成开局引导并开战：拼出桃园结义上阵、再拼水淹七军（默认上阵，可留在手牌备用）。
async function f_openLevel1(page: Page, port: number, keepSecond = false): Promise<void> {
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByRole('button', { name: /开始守关/ }).click();
  await f_spell(page, '桃园结义');
  await f_deployTo(page, 0, 4);
  await f_spell(page, '水淹七军');
  if (!keepSecond) await f_deployTo(page, 0, 3);
  await page.locator('[data-action="fight"]').click();
  await page.clock.runFor(20);
}

// SC-41：点选上阵与占用锁定、手牌间合成、同将异级拒绝、拖到空白处取消。
test('上阵与手牌合成：点选上阵锁定，异级拒绝提示，手牌间升阶（§4.4/§4.5）', { timeout: 420_000 }, async function testDeployHandMergeAndRejects(t) {
  const port = await i_startPreview(t);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await f_openLevel1(page, port, true);
    // 点选上阵：手牌清空、格位锁定占用
    const hand = page.locator('.hcard');
    assert.equal(await hand.count(), 1, '拼出第二个成语后应留一张手牌');
    await f_deployTo(page, 0, 3);
    assert.equal(await hand.count(), 0, '上阵后手牌应清空');
    assert.equal(await page.locator('.grid-slot').nth(3).getAttribute('aria-label'), '格位4，关羽 Lv1', '上阵格位应锁定为该武将');
    // 选一个非前缀死字「走」拒绝掉：清零连击（§14.1 中断），本局后续召唤全部保持 Lv1
    await f_breakCombo(page);
    // 开战推进：第 4、8、12 波发字各留一张在手（文思泉涌在第 3 张时武装、不再有下次召唤，均 Lv1）
    await page.locator('[data-action="speed"]').click();
    await page.clock.runFor(20);
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '单刀赴会');
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '败走麦城');
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '大意失荆州');
    assert.equal(await hand.count(), 3, '第 4、8、12 波发字各留一张在手（连击两次中断，均为 Lv1）');
    // 手牌拖到场上同将同级：直接升阶，不弹落位二选一
    const slots = page.locator('.grid-slot');
    await f_drag(page, hand.first(), slots.nth(4));
    assert.equal(await slots.nth(4).getAttribute('aria-label'), '格位5，关羽 Lv2', '手牌来源合成应直接升到 2 阶');
    assert.equal(await page.locator('.merge-pick').count(), 0, '手牌来源合成不应弹落位二选一');
    // 拖到已是 2 阶的格位：同将异级拒绝 toast
    await f_drag(page, hand.first(), slots.nth(4));
    assert.equal(await page.locator('#toast').textContent(), '相同等级才能合成', '异级合成应给出拒绝提示');
    // 点选手牌再点占用格：同样的拒绝提示（点选路径）
    await hand.first().click();
    await page.clock.runFor(20);
    await slots.nth(4).click();
    await page.clock.runFor(20);
    assert.equal(await page.locator('#toast').textContent(), '相同等级才能合成', '点选路径异级合成也应拒绝');
    // 拖到空白处：取消不落位，手牌与战场不变
    const fieldLabel = await slots.nth(3).getAttribute('aria-label');
    await f_dragToEmptyArea(page, hand.first());
    assert.equal(await hand.count(), 2, '取消拖拽后手牌不变');
    assert.equal(await slots.nth(3).getAttribute('aria-label'), fieldLabel, '取消拖拽后战场不变');
    // 手牌间合成：结果留在 B 格并升阶
    await f_drag(page, hand.first(), hand.nth(1));
    assert.equal(await hand.count(), 1, '手牌间合成后应剩 1 张');
    assert.ok((await hand.first().getAttribute('aria-label'))?.includes('Lv2'), '结果应留在 B 格升到 2 阶');
    // 场上武将拖到空格位：上阵锁定 toast
    await f_drag(page, page.locator('[data-card="field:4"]'), slots.nth(0));
    assert.equal(await page.locator('#toast').textContent(), '武将上阵后位置锁定，只能与相同武将合成', '上阵后位置应锁定');
  } finally {
    await browser.t_close();
  }
});

// SC-42 前半：场上合成落位二选一——留 A/留 B 各自落位、另一位清空（页面观察战场实体与阵位一致）。
test('场上合成：落位二选一，留 A/留 B 各自落位（V2.2 §4.2.3）', { timeout: 420_000 }, async function testFieldMergeChoicePicker(t) {
  const port = await i_startPreview(t);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await f_openLevel1(page, port);
    const slots = page.locator('.grid-slot');
    // 场上 → 场上：拖拽后挂起二选一
    await f_drag(page, page.locator('[data-card="field:4"]'), slots.nth(3));
    const picker = page.locator('.merge-pick');
    await picker.waitFor({ state: 'visible', timeout: 3000 });
    assert.ok(await picker.getByText('合成落位 · 二选一').isVisible(), '应显示落位二选一面板');
    assert.ok(await page.locator('.merge-choice-ring[data-pick="source"]').isVisible(), 'A 位光环');
    assert.ok(await page.locator('.merge-choice-ring[data-pick="target"].def').isVisible(), '默认落 B 位光环');
    // 迁移自 tests/export/mergecore（BUG-20261217-002）：挂起期间重复的场上拖拽应被拒。
    // 页面形态：合成落位二选一为模态浮层，挂起期 pointerdown 不建立新拖拽（静默忽略，
    // 无 mergePending toast）——被拒证据 = 挂起保持、两卡原位、不产生第二个挂起。
    await f_drag(page, page.locator('[data-card="field:3"]'), slots.nth(4));
    assert.ok(await picker.isVisible(), '挂起二选一应保持不变');
    assert.equal(await page.locator('.merge-pick').count(), 1, '二次拖拽不应产生第二个挂起');
    assert.equal(await slots.nth(4).getAttribute('aria-label'), '格位5，关羽 Lv1', '挂起期来源卡应保持 Lv1');
    assert.equal(await slots.nth(3).getAttribute('aria-label'), '格位4，关羽 Lv1', '挂起期目标卡应保持 Lv1');
    // 留 A 位：Lv2 落来源位（格位 4），目标位清空
    await picker.getByRole('button', { name: '留 A 位', exact: true }).click();
    await page.clock.runFor(20);
    assert.equal(await slots.nth(4).getAttribute('aria-label'), '格位5，关羽 Lv2', '留 A 后来源位升到 2 阶');
    assert.equal(await slots.nth(3).getAttribute('aria-label'), '格位4，空格位', '留 A 后目标位清空');
    assert.equal(await page.locator('.merge-pick').count(), 0, '确认后挂起清空');
    // 继续战斗：第 4 波拼单刀赴会上阵（第 3 击武装文思泉涌），第 8 波败走麦城为保底且奖励直接 Lv2
    await page.locator('[data-action="speed"]').click();
    await page.clock.runFor(20);
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '单刀赴会');
    await f_deployTo(page, 0, 2);
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '败走麦城');
    await f_deployTo(page, 0, 1);
    assert.equal(await slots.nth(1).getAttribute('aria-label'), '格位2，关羽 Lv2', '文思泉涌奖励召唤应直接 Lv2');
    // 第 12 波发字：大意失荆州为保底，奖励已消耗恢复 Lv1，凑第二对同将同级
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '大意失荆州');
    await f_deployTo(page, 0, 0);
    assert.equal(await slots.nth(0).getAttribute('aria-label'), '格位1，关羽 Lv1', '奖励消耗后新召唤应恢复 Lv1');
    // 第二次场上合成：留 B 位——Lv2 落目标位（格位 1），来源位清空
    await f_drag(page, page.locator('[data-card="field:2"]'), slots.nth(0));
    await picker.waitFor({ state: 'visible', timeout: 3000 });
    await picker.getByRole('button', { name: '留 B 位 ✓', exact: true }).click();
    await page.clock.runFor(20);
    assert.equal(await slots.nth(0).getAttribute('aria-label'), '格位1，关羽 Lv2', '留 B 后目标位升到 2 阶');
    assert.equal(await slots.nth(2).getAttribute('aria-label'), '格位3，空格位', '留 B 后来源位清空');
  } finally {
    await browser.t_close();
  }
});

// SC-42 后半：同将同级拖拽升到满级 3 阶；广告升级仅限 lv1 手牌、中途关闭不发奖、家长模式隐藏入口（§4.8）。
test('广告升级：仅 lv1 手牌可升，中途关闭不发奖，家长模式隐藏入口（§4.8）', { timeout: 600_000 }, async function testAdUpgradeAndParentMode(t) {
  const port = await i_startPreview(t);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await f_openLevel1(page, port);
    const slots = page.locator('.grid-slot');
    const picker = page.locator('.merge-pick');
    await page.locator('[data-action="speed"]').click();
    await page.clock.runFor(20);
    // 第 4 波：单刀赴会上阵（第 3 击武装文思泉涌）；第 8 波：败走麦城为保底，奖励直接 Lv2
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '单刀赴会');
    await f_deployTo(page, 0, 2);
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '败走麦城');
    await f_deployTo(page, 0, 1);
    // 两对各自留 B：lv1 对升到 2 阶，再把两个 2 阶合成到满级 3 阶
    await f_drag(page, page.locator('[data-card="field:4"]'), slots.nth(3));
    await picker.waitFor({ state: 'visible', timeout: 3000 });
    await picker.getByRole('button', { name: '留 B 位 ✓', exact: true }).click();
    await page.clock.runFor(20);
    assert.equal(await slots.nth(3).getAttribute('aria-label'), '格位4，关羽 Lv2', '第一对留 B 应升到 2 阶');
    await f_drag(page, page.locator('[data-card="field:1"]'), slots.nth(3));
    await picker.waitFor({ state: 'visible', timeout: 3000 });
    await picker.getByRole('button', { name: '留 B 位 ✓', exact: true }).click();
    await page.clock.runFor(20);
    assert.equal(await slots.nth(3).getAttribute('aria-label'), '格位4，关羽 Lv3', '两个 Lv2 合成应到满级 3 阶');
    assert.equal(await slots.nth(1).getAttribute('aria-label'), '格位2，空格位', '满级合成后来源位清空');
    // 第 12 波发字：大意失荆州为保底，奖励已消耗恢复 Lv1 手牌
    await f_reachIssue(page);
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    await f_spell(page, '大意失荆州');
    const hand = page.locator('.hcard').first();
    const upgrade = page.locator('.card-upgrade');
    assert.ok(await upgrade.isVisible(), 'lv1 手牌应显示升级入口');
    // 中途关闭：不发奖（卡保持 lv1、入口仍在）
    await upgrade.click();
    const ad = page.locator('[aria-label="激励视频"]');
    await ad.waitFor({ state: 'visible', timeout: 3000 });
    await ad.getByRole('button', { name: '中途关闭' }).click();
    await page.clock.runFor(20);
    assert.ok((await hand.getAttribute('aria-label'))?.includes('Lv1'), '广告中途关闭后卡应保持 lv1');
    assert.ok(await upgrade.isVisible(), '中途关闭不应消耗升级次数');
    // 家长模式：开启后升级入口隐藏，关闭后恢复（收起设置即回到对局，无需再点继续守关）
    await page.locator('[aria-label="暂停战局"]').click();
    await page.locator('[aria-label="战局已暂停"]').getByRole('button', { name: '游戏设置' }).click();
    const parentRow = page.locator('[data-action="setting:parentMode"]');
    await parentRow.waitFor({ state: 'visible', timeout: 3000 });
    await parentRow.click();
    await page.clock.runFor(20);
    assert.equal(await parentRow.getAttribute('aria-checked'), 'true', '家长模式应开启');
    await page.getByRole('button', { name: '收起设置' }).click();
    await page.clock.runFor(20);
    assert.equal(await upgrade.count(), 0, '家长模式开启后升级入口应隐藏');
    // 迁移自 tests/export/controller（BUG-20261217-002）：家长模式下换字广告入口被隐藏
    //（家长模式拒绝广告请求的页面形态），关闭后恢复。升级入口恢复在设置面板内即时断言；
    // 发字面板（换字入口）在本局最后一批（16 波）之后无后续批次，且暂停链路会关闭当前面板，
    // 恢复证据改经家长模式的存档持久化跨局验证：退出重进后首个发字面板恢复换字入口。
    await f_reachIssue(page);
    assert.equal(await page.locator('[data-action="reroll"]').isVisible(), false, '家长模式下发字面板不应显示换字广告入口');
    await page.locator('[aria-label="暂停战局"]').click();
    await page.locator('[aria-label="战局已暂停"]').getByRole('button', { name: '游戏设置' }).click();
    await parentRow.waitFor({ state: 'visible', timeout: 3000 });
    await parentRow.click();
    await page.clock.runFor(20);
    assert.equal(await parentRow.getAttribute('aria-checked'), 'false', '家长模式应关闭');
    assert.ok(await upgrade.isVisible(), '家长模式关闭后升级入口应恢复');
    await page.getByRole('button', { name: '收起设置' }).click();
    await page.clock.runFor(20);
    await page.locator('[aria-label="暂停战局"]').click();
    await page.locator('[data-action="exit"]').click();
    await page.locator('[data-action="leave"]').click();
    await page.locator('.stamina').waitFor({ timeout: 10_000 });
    await page.getByRole('button', { name: /开始守关/ }).click();
    await page.locator('#guide').waitFor({ timeout: 10_000 });
    const guide = await page.locator('#guide').textContent();
    const openWord = /「(.+?)」/.exec(guide ?? '')?.[1] ?? '';
    assert.equal(openWord, '桃园结义', '重进第 1 关引导应再次给出桃园结义');
    await f_spell(page, openWord);
    await f_deployTo(page, 0, 4);
    await f_spell(page, '水淹七军');
    // 第二张手牌留手不上阵（fight 前只需完成首次召唤），为升级广告链路保留 lv1 手牌
    await page.locator('[data-action="fight"]').click();
    await page.locator('[data-action="pause"]').waitFor({ timeout: 5000 });
    await f_reachIssue(page);
    assert.ok(await page.locator('[data-action="reroll"]').isVisible(), '家长模式关闭后发字面板应恢复换字入口');
    assert.ok(await upgrade.isVisible(), '重进关后 lv1 留手卡应显示升级入口');
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    // 看完模拟广告：lv1 → lv2，入口消失（重进关后手牌为桃园结义 lv1）
    await upgrade.click();
    await ad.waitFor({ state: 'visible', timeout: 3000 });
    await ad.getByRole('button', { name: '模拟看完' }).click();
    await page.clock.runFor(20);
    assert.ok((await hand.getAttribute('aria-label'))?.includes('Lv2'), '看完广告后手牌应升到 lv2');
    assert.equal(await upgrade.count(), 0, '升级后入口应消失（仅 lv1 可升）');
  } finally {
    await browser.t_close();
  }
});
