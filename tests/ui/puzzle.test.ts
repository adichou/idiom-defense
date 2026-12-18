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

// 打开发字面板换一批并看完模拟广告，返回面板的当前字块列表。
async function f_rerollDuringIssue(page: Page): Promise<string[]> {
  await page.locator('[data-action="reroll"]').click();
  const ad = page.locator('[aria-label="激励视频"]');
  await ad.waitFor({ state: 'visible', timeout: 3000 });
  await ad.getByRole('button', { name: '模拟看完' }).click();
  await page.clock.runFor(20);
  return await page.locator('[aria-label="发字面板"] .issue-grid .tile').allTextContents();
}

// 判断一批新字是否恰好凑齐某个候选成语的全部字（换字保底与已拼成语字替换的观察口径）。
function f_completesIdiom(chars: string[], candidates: string[][]): boolean {
  return candidates.some((idiom) => idiom.every((char) => chars.includes(char)));
}

// SC-31：成词命中/错误前缀退回/非法拒绝三分支，单字退回与清空，长按弃字（弃置/取消/空位），释义卡不透传。
test('拼词三分支与退字清空：命中、前缀、拒绝退回，长按弃字（§4.2/§4.3.3）', { timeout: 120_000 }, async function testSpellBranchesGiveBackDiscard(t) {
  const port = await i_startPreview(t);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole('button', { name: /开始守关/ }).click();
    await page.clock.runFor(20);
    // 成词命中：释义卡 + 手牌生成，字块被消耗（inert 断言须落在释义 0.8s 展示期内）
    for (const char of '桃园结义') {
      await f_tiles(page).filter({ hasText: char }).first().click();
      await page.clock.runFor(20);
    }
    await page.getByRole('heading', { name: '桃园结义', exact: true }).waitFor({ timeout: 3000 });
    const meaning = page.locator('.meaning-card');
    assert.equal(await page.locator('.hcard').count(), 1, '成词命中应生成一张待命手牌');
    assert.equal(await f_tiles(page).count(), 6, '命中后应消耗 4 个字块');
    // 释义展示期间场景不透传（场景 inert），展示期结束后恢复交互
    assert.notEqual(await page.locator('.scene').getAttribute('inert'), null, '释义展示期间场景应不可交互');
    await page.clock.runFor(900);
    await meaning.waitFor({ state: 'hidden', timeout: 3000 });
    assert.equal(await page.locator('.scene').getAttribute('inert'), null, '释义结束后场景应恢复交互');
    // 错误前缀保留：选「水」进拼词槽
    await f_tiles(page).filter({ hasText: '水' }).first().click();
    await page.clock.runFor(20);
    assert.ok(await page.locator('#tray-row .pcell[aria-label="退回「水」"]').isVisible(), '前缀字应留在拼词槽');
    assert.ok(await page.locator('#slow-tag.visible').count(), '拼词槽非空时应显示拼词减速提示');
    // 非法序列拒绝：「水」后选不可组词的「走」→ 退回原槽，仅保留前缀
    await f_tiles(page).filter({ hasText: '走' }).first().click();
    await page.clock.runFor(20);
    assert.equal(await page.locator('#toast').textContent(), '再接再厉，换个字试试', '非法序列应提示换个字');
    assert.ok(await f_tiles(page).filter({ hasText: '走' }).first().isVisible(), '被拒字应退回字块槽');
    assert.ok(await page.locator('#tray-row .pcell[aria-label="退回「水」"]').isVisible(), '拼词槽应只保留前缀字');
    // 单字退回
    await page.locator('#tray-row .pcell[aria-label="退回「水」"]').click();
    await page.clock.runFor(20);
    assert.equal(await page.locator('#tray-row .pcell.fill').count(), 0, '单字退回后拼词槽应清空');
    assert.ok(await f_tiles(page).filter({ hasText: '水' }).first().isVisible(), '退回的字应回到字块槽');
    assert.equal(await page.locator('#slow-tag.visible').count(), 0, '拼词槽清空后减速提示应消失');
    // 清空：选两字后一键全部退回（桃园结义已拼掉，改选仍在场上且可作前缀的「水」「淹」）
    await f_tiles(page).filter({ hasText: '水' }).first().click();
    await page.clock.runFor(20);
    await f_tiles(page).filter({ hasText: '淹' }).first().click();
    await page.clock.runFor(20);
    assert.equal(await page.locator('#tray-row .pcell.fill').count(), 2, '选入两字后拼词槽应有 2 字');
    await page.locator('#tray-row [data-action="clear"]').click();
    await page.clock.runFor(20);
    assert.equal(await page.locator('#tray-row .pcell.fill').count(), 0, '清空后拼词槽应清空');
    assert.ok(await f_tiles(page).filter({ hasText: '水' }).first().isVisible(), '清空后字块应回到字块槽');
    // 长按弃字：0.6s 出确认气泡 → 弃置释放槽位
    const deadTile = f_tiles(page).filter({ hasText: '败' }).first();
    const box = await deadTile.boundingBox();
    assert.ok(box, '废字应有布局盒');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await f_runFor(page, 700);
    const discardPop = page.locator('.discard-pop');
    await discardPop.waitFor({ state: 'visible', timeout: 3000 });
    assert.match((await discardPop.textContent()) ?? '', /弃置「败」/, '长按应弹出弃置确认');
    await page.mouse.up();
    await page.clock.runFor(20);
    await discardPop.getByRole('button', { name: '弃置', exact: true }).click();
    await page.clock.runFor(20);
    assert.equal(await f_tiles(page).filter({ hasText: '败' }).count(), 0, '弃置后字块应释放');
    assert.equal(await page.locator('#toast').textContent(), '已弃置该字块', '弃置应给出提示');
    // 取消：长按后点取消，字块保留
    const keepTile = f_tiles(page).filter({ hasText: '七' }).first();
    const keepBox = await keepTile.boundingBox();
    assert.ok(keepBox, '待长按字块应有布局盒');
    await page.mouse.move(keepBox.x + keepBox.width / 2, keepBox.y + keepBox.height / 2);
    await page.mouse.down();
    await f_runFor(page, 700);
    await discardPop.waitFor({ state: 'visible', timeout: 3000 });
    await discardPop.getByRole('button', { name: '取消', exact: true }).click();
    await page.clock.runFor(20);
    assert.equal(await discardPop.count(), 0, '取消后气泡应收起');
    assert.ok(await keepTile.isVisible(), '取消弃置后字块应保留');
    // 空位不可再弃：按住空槽不应出现气泡
    const empty = page.locator('#tiles .tile.empty').first();
    const emptyBox = await empty.boundingBox();
    assert.ok(emptyBox, '空槽应有布局盒');
    await page.mouse.move(emptyBox.x + emptyBox.width / 2, emptyBox.y + emptyBox.height / 2);
    await page.mouse.down();
    await f_runFor(page, 700);
    assert.equal(await discardPop.count(), 0, '空位不应触发弃置气泡');
    await page.mouse.up();
    await page.clock.runFor(20);
  } finally {
    await browser.t_close();
  }
});

// SC-32：开局批次标签、连击文思泉涌、已拼成语字不再投放、两代标记与过期回收、换字保底与溢出提示。
test('批次经济：连击文思泉涌、已拼成语字不再投放、两代回收与换字保底（§4.3/§14.1）', { timeout: 420_000 }, async function testBatchEconomyAndFeedback(t) {
  const port = await i_startPreview(t);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole('button', { name: /开始守关/ }).click();
    await page.clock.runFor(20);
    // 开局批：第 1 批 10 字、18 格字块槽
    assert.equal(await page.locator('#batch-label').textContent(), '第 1 批 · 本批 10', '开局应为第 1 批 10 字');
    assert.equal(await f_tiles(page).count(), 10, '开局应铺 10 个字块');
    assert.equal(await page.locator('#tiles .tile').count(), 18, '字块槽应为 18 格');
    // 连击 1、2：徽标计数
    await f_spell(page, '桃园结义');
    assert.equal(await page.locator('#combo-badge').textContent(), '连击 ×1', '首次命中应记连击 ×1');
    await f_deployTo(page, 0, 4);
    await f_spell(page, '水淹七军');
    assert.equal(await page.locator('#combo-badge').textContent(), '连击 ×2', '两次命中应记连击 ×2');
    await f_deployTo(page, 0, 3);
    // 开战：第 4 波发字，核对新批不含已拼成语专属字且补齐未用成语
    await page.locator('[data-action="fight"]').click();
    await page.clock.runFor(20);
    await page.locator('[data-action="speed"]').click();
    await page.clock.runFor(20);
    await f_reachIssue(page);
    let issued = await page.locator('[aria-label="发字面板"] .issue-grid .tile').allTextContents();
    assert.equal(issued.length, 10, '发字面板应展示本批 10 字');
    for (const char of '桃园结义水淹七军') {
      assert.ok(!issued.includes(char), `已拼成语专属字「${char}」不应再次投放`);
    }
    assert.ok(f_completesIdiom(issued, [['单', '刀', '赴', '会']]), '新批应补齐未用成语「单刀赴会」的全部字');
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    // 第 3 次命中：文思泉涌徽标（「直接召唤 Lv2」提示在奖励召唤那一次给出）
    await f_spell(page, '单刀赴会');
    assert.equal(await page.locator('#combo-badge').textContent(), '文思泉涌 · 下次召唤 Lv2', '三连击应触发文思泉涌');
    await f_deployTo(page, 0, 2);
    // 第 8 波发字：第 1 批残留过期回收（可能伴随溢出丢弃），第 3 批以败走麦城为保底
    await f_reachIssue(page);
    assert.ok(await page.locator('[aria-label="发字面板"]').getByRole('heading', { name: '第 3 批 · 获得 10 字' }).isVisible(), '第 8 波应发第 3 批');
    assert.match(await page.locator('#toast').textContent() ?? '', /(剩余 \d+ 字已过期回收|字块已满，随机丢弃上批 \d+ 字)/, '上批残留应给出回收或溢出提示');
    issued = await page.locator('[aria-label="发字面板"] .issue-grid .tile').allTextContents();
    for (const char of '桃园结义水淹七军单刀赴会') {
      assert.ok(!issued.includes(char), `已拼成语专属字「${char}」不应再次投放`);
    }
    assert.ok(f_completesIdiom(issued, [['败', '走', '麦', '城']]), '未用成语「败走麦城」的字应完整投放');
    // 废字灰显：已拼成语残留字或高缺失成语的字标「无法参与成语」，第 3 批落地后稳定出现
    const deadTiles = page.locator('#tiles .tile.dead');
    assert.ok(await deadTiles.count() >= 1, '发字后应有废字灰显');
    assert.match((await deadTiles.first().getAttribute('aria-label')) ?? '', /无法参与成语/, '废字应标记无法参与成语');
    await page.locator('[data-action="continue-issue"]').click();
    await page.clock.runFor(20);
    assert.match(await page.locator('#batch-label').textContent() ?? '', /第 3 批 · 本批 10 \+ 上批 \d+（旧）/, '批次标签应含上批旧字数');
    const oldTiles = page.locator('#tiles .tile.old');
    const oldCount = await oldTiles.count();
    assert.ok(oldCount >= 1, '上批残留应标旧代');
    assert.ok(await page.locator('[aria-label*="上一批"]').count() >= oldCount, '上批字块应带「上一批」标记');
    // 第 4 次命中（奖励词）：文思泉涌提示 + 直接召唤 Lv2 手牌，连击清零
    await f_spell(page, '败走麦城');
    assert.equal(await page.locator('#toast').textContent(), '文思泉涌！直接召唤 Lv2', '文思泉涌应给出提示');
    const rewardCard = page.locator('.hcard').first();
    assert.ok((await rewardCard.getAttribute('aria-label'))?.includes('Lv2'), '奖励召唤手牌应直接 Lv2');
    assert.equal(await page.locator('#combo-badge').textContent(), '', '奖励消耗后连击徽标应清零');
    await f_deployTo(page, 0, 1);
    // 第 12 波发字换一批：回收/溢出提示、换字保底成语字齐全、批次号不推进
    await f_reachIssue(page);
    const rerolled = await f_rerollDuringIssue(page);
    assert.match(await page.locator('#toast').textContent() ?? '', /(剩余 \d+ 字已过期回收|字块已满，随机丢弃上批 \d+ 字)/, '换字应给出回收或溢出提示');
    assert.ok(
      f_completesIdiom(rerolled, [['刮', '骨', '疗', '毒'], ['过', '五', '关', '斩', '六', '将']]),
      '换一批应保底一个可组成语的字组齐全',
    );
    assert.ok((await page.locator('[aria-label="发字面板"]').textContent())?.includes('第 4 批'), '换字不推进批次号，仍是第 4 批');
    assert.ok(await page.locator('[data-action="reroll"]').isVisible(), '换字面板应仍在发字暂停期');
    assert.match(await page.locator('#batch-label').textContent() ?? '', /第 4 批 · 本批 10 \+ 上批 \d+（旧）/, '换字后批次标签应更新上批剩余');
  } finally {
    await browser.t_close();
  }
});
