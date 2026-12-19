import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview';

// BUG-20261217-002：tests/export 拼词字块经济契约迁移为浏览器用例（对照表见条目 test-cases.md）。
// 溢出保护与满槽作废经「囤字 + 种子固定两局」在页面上构造并比对；补缺优先（差 1 字成词给缺字）
// 经开局夹具预置 刮骨疗 后观察首个波次补给；无可换字保留原字经 rerollPool 夹具收窄到已拼尽的成语。


const PROJECT_ROOT = resolve(import.meta.dirname, '../..');
type Page = ReturnType<typeof browser.t_page>;

// 读取仓库内真实配置（lite-fs 未 mock 时透传真实 fs；用例链内装配纪律由本 helper 内置 t_mock/t_unmock）。
function f_config(name: string) {
  fs.t_mock({ exclude: [PROJECT_ROOT] });
  try {
    return JSON.parse(fs.readFileSync(resolve(PROJECT_ROOT, 'assets/resources/config', `${name}.json`), 'utf8'));
  } finally {
    fs.t_unmock();
  }
}

// 拼词槽字块按钮（排除已选入拼词槽的字）。
function f_tiles(page: Page) {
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

// 多重集差：currentChars 相对 prevChars 消失的字（偷字/溢出/回收都以「消失」观察）。
function f_removedChars(prevChars: string[], currentChars: string[]): string[] {
  const counts = new Map<string, number>();
  for (const char of currentChars) counts.set(char, (counts.get(char) ?? 0) + 1);
  const removed: string[] = [];
  for (const char of prevChars) {
    const rest = counts.get(char) ?? 0;
    if (rest > 0) counts.set(char, rest - 1);
    else removed.push(char);
  }
  return removed;
}

// 单帧字块快照：在盘字面、上一批（旧代）标记、发字面板可见性与 toast 文本。
async function f_boardFrame(page: Page) {
  return await page.evaluate(() => {
    const doc = globalThis.document;
    const info = [...doc.querySelectorAll('#tiles .tile:not(.empty)')].map((tile) => ({
      char: tile.textContent ?? '',
      old: tile.classList.contains('old'),
    }));
    return {
      tiles: info.map((tile) => tile.char),
      oldTiles: info.filter((tile) => tile.old).map((tile) => tile.char),
      toast: doc.querySelector('#toast')?.textContent ?? '',
      issue: !!doc.querySelector('[aria-label="发字面板"]'),
    };
  });
}

// 囤字对局的逐帧观察结果：面板提示、溢出丢弃计数、面板打开时的棋盘、代际标记与满槽作废证据。
type f_HoardResult = {
  panelToast: string | null;
  overflowDroppedCount: number;
  boardAtPanel: string[] | null;
  panelChars: string[];
  generationOldSeen: boolean;
  freshDropAfterIssueSeen: boolean;
  slotsFullToast: string | null;
  slotsFullTiles: string[] | null;
};

/**
 * 囤字对局（种子固定）：准备期拼两个开局成语并布阵两名武将，第 4 波发字后拼保底并布阵第三人，
 * 其后不再拼词——字块只增不减，第 8 波发字批必然触发溢出保护；继续推进直至满 18 格后
 * 下一次波次补给作废（slotsFull）。全程逐帧快照，记录溢出丢弃字面、代际标记与满槽作废。
 */
async function f_hoardRun(page: Page, port: number, level: { level: number }): Promise<f_HoardResult> {
  const result: f_HoardResult = {
    panelToast: null,
    overflowDroppedCount: 0,
    boardAtPanel: null,
    panelChars: [],
    generationOldSeen: false,
    freshDropAfterIssueSeen: false,
    slotsFullToast: null,
    slotsFullTiles: null,
  };
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.evaluate(() => {
    (globalThis as typeof globalThis & { __idiomSeedOverride?: number }).__idiomSeedOverride = 20261218;
  });
  await page.getByRole('button', { name: /开始守关/ }).click();
  await f_spell(page, '桃园结义');
  await f_deployTo(page, 0, 4);
  await f_spell(page, '水淹七军');
  await f_deployTo(page, 0, 3);
  await page.locator('[data-action="fight"]').click();
  await page.locator('[data-action="speed"]').click();
  await page.clock.runFor(20);
  const victory = page.getByRole('heading', { name: '守城成功' });
  const defeat = page.getByRole('heading', { name: '再接再厉' });
  const spellAfterFirstIssue = ['单刀赴会'];
  let spelledAfterIssue = 0;
  let prevTiles: string[] = [];
  let prevOldCount = 0;
  let sawFreshDrop = false;
  let slotsFull = false;
  for (let turn = 0; turn < 2600 && !slotsFull; turn++) {
    assert.ok(!(await defeat.isVisible()), '囤字对局不应战败（三名武将足以清到满槽观察点）');
    assert.ok(!(await victory.isVisible()), '囤字对局不应在满槽观察前通关');
    if (await page.locator('[aria-label="发字面板"]').isVisible()) {
      const heading = await page.locator('[aria-label="发字面板"] h3').textContent();
      const chars = await page.locator('[aria-label="发字面板"] .issue-grid .tile').allTextContents();
      const toast = (await page.locator('#toast').textContent()) ?? '';
      result.panelChars = chars;
      // 溢出丢弃按纯计数归因（字符重集有歧义：被删的当前代字可能与旧代字同字面）：
      // 消失的格位数 - 上一批（旧代）格位数 = 溢出丢弃格位数；两局再以面板打开时的棋盘全等做确定性比对
      const toastMatch = /随机丢弃上批 (\d+) 字/.exec(toast);
      if (toastMatch) {
        const board = await f_boardFrame(page);
        const removedCount = prevTiles.length - board.tiles.length + chars.length;
        result.panelToast = toast;
        result.overflowDroppedCount = removedCount - prevOldCount;
        result.boardAtPanel = board.tiles;
        const toastCount = Number(toastMatch[1]);
        assert.equal(
          result.overflowDroppedCount,
          toastCount,
          `溢出丢弃格位数应与提示一致（提示 ${toastCount}，实得 ${result.overflowDroppedCount}）`,
        );
      }
      if (heading === '第 3 批 · 获得 10 字') {
        assert.ok(result.panelToast, '第 8 波发字批（第 3 批）应触发溢出保护提示');
      }
      await page.locator('[data-action="continue-issue"]').click();
      await page.clock.runFor(20);
      if (spelledAfterIssue < spellAfterFirstIssue.length) {
        await f_spell(page, spellAfterFirstIssue[spelledAfterIssue]);
        spelledAfterIssue++;
        await f_deployTo(page, 0, 2);
      }
      await page.clock.runFor(20);
      continue;
    }
    for (let frame = 0; frame < 18; frame++) {
      await page.clock.fastForward(100);
      const frameData = await f_boardFrame(page);
      // 面板一出现立即交给面板分支处理：prevTiles/prevOld 必须停在面板打开前的真实状态，
      // 否则溢出丢弃的字面差会把面板落地后的棋盘误当「面板前」
      if (frameData.issue) break;
      // 代际标记（V2.4.1 §4.3.1）：发字批落地后，上一批残留标「旧」，其后的波次补给标当前代
      if (result.panelChars.length > 0 && frameData.oldTiles.length > 0) result.generationOldSeen = true;
      if (result.generationOldSeen && !sawFreshDrop) {
        const added = f_removedChars(frameData.tiles, prevTiles);
        if (added.length === 1) sawFreshDrop = true;
      }
      if (sawFreshDrop) result.freshDropAfterIssueSeen = true;
      // 满槽作废：18 格占满后下一次波次补给不再落格（slotsFull toast + 计数不变）
      if (frameData.tiles.length === 18 && /字块已满，请先弃置或拼词/.test(frameData.toast)) {
        slotsFull = true;
        result.slotsFullToast = frameData.toast;
        result.slotsFullTiles = frameData.tiles;
      }
      prevTiles = frameData.tiles;
      prevOldCount = frameData.oldTiles.length;
    }
  }
  assert.ok(result.slotsFullToast, '满 18 格后的波次补给应作废并提示（slotsFull）');
  assert.equal(result.slotsFullTiles?.length, 18, '作废后字块数应保持 18 不变');
  return result;
}

// SC-9（迁移对照 puzzlecore·testOverflowDeterministicBySeed + testWaveDropGenerationAndFullTray）：
// 溢出保护同 seed 可复现 + 波次补给标当前代、满 18 格作废。
test('迁移：溢出保护同种子可复现、补给标当前代、满槽作废', { timeout: 900_000 }, async function testMigratedOverflowDeterministicAndGenerations(t) {
  const levels = f_config('levels');
  const level = levels.find((entry: { level: number }) => entry.level === 1);
  assert.ok(level, '配置应有第 1 关');
  const port = await i_startPreviewDev();
  t.after(async () => {
    await browser.t_close();
    await i_stopPreviewDev();
  });
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  const first = await f_hoardRun(page, port, level);
  const second = await f_hoardRun(page, port, level);
  // 预期 1（溢出保护）：两局的溢出提示、丢弃格位数与面板打开时的棋盘逐位一致（seed = 关卡 seed + 批号 可复现）
  assert.ok(first.panelToast && second.panelToast, '两局都应触发溢出保护提示');
  assert.equal(first.panelToast, second.panelToast, `溢出提示应一致：${first.panelToast} vs ${second.panelToast}`);
  assert.equal(
    first.overflowDroppedCount,
    second.overflowDroppedCount,
    `溢出丢弃格位数应一致：${first.overflowDroppedCount} vs ${second.overflowDroppedCount}`,
  );
  assert.deepEqual(first.boardAtPanel, second.boardAtPanel, '面板打开时的棋盘字面应逐位一致');
  assert.deepEqual(first.panelChars, second.panelChars, '发字批字面应一致');
  // 预期 2（代际）：上一批残留标旧、其后波次补给标当前代（页面 class/aria 可见面）
  assert.ok(first.generationOldSeen, '发字批落地后应存在上一批（旧代）标记');
  assert.ok(first.freshDropAfterIssueSeen, '旧代标记之后应有当前代波次补给落格');
  // 预期 3（满槽作废）：两局的满槽提示与在盘字面一致
  assert.equal(first.slotsFullToast, second.slotsFullToast, '满槽作废提示应一致');
  assert.deepEqual(first.slotsFullTiles, second.slotsFullTiles, '满槽时的字面应一致');
});

// SC-10（迁移对照 puzzlecore·testWaveDropFillsGapFirst）：
// 波次补给补缺优先——开局夹具预置 刮骨疗（差 1 字成词 刮骨疗毒），首个波次补给直接给缺字「毒」。
test('迁移：波次补给补缺优先，差 1 字成词即给缺字', { timeout: 600_000 }, async function testMigratedWaveDropFillsGapFirst(t) {
  const port = await i_startPreviewDev({
    openings: [{ level: 1, chars: [...'刮骨疗桃园结义甲乙丙'], idioms: ['GY01'] }],
  });
  t.after(async () => {
    await browser.t_close();
    await i_stopPreviewDev();
  });
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  const runs: string[][] = [];
  for (let round = 0; round < 2; round++) {
    await i_installClock(page);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.evaluate(() => {
      (globalThis as typeof globalThis & { __idiomSeedOverride?: number }).__idiomSeedOverride = 77;
    });
    await page.getByRole('button', { name: /开始守关/ }).click();
    await f_spell(page, '桃园结义');
    await f_deployTo(page, 0, 4);
    await page.locator('[data-action="fight"]').click();
    await page.locator('[data-action="speed"]').click();
    await page.clock.runFor(20);
    // 逐帧观察波次补给（+1 时刻），记录前三个补给字面
    const drops: string[] = [];
    let prevTiles = await page.evaluate(() =>
      [...globalThis.document.querySelectorAll('#tiles .tile:not(.empty)')].map((tile) => tile.textContent ?? ''),
    );
    const defeat = page.getByRole('heading', { name: '再接再厉' });
    for (let frame = 0; frame < 2400 && drops.length < 3; frame++) {
      assert.ok(!(await defeat.isVisible()), '补缺观察期不应战败');
      await page.clock.fastForward(100);
      const currentTiles = await page.evaluate(() =>
        [...globalThis.document.querySelectorAll('#tiles .tile:not(.empty)')].map((tile) => tile.textContent ?? ''),
      );
      const removed = f_removedChars(currentTiles, prevTiles);
      if (removed.length === 1) drops.push(removed[0]);
      prevTiles = currentTiles;
    }
    assert.equal(drops.length, 3, '应观察到前 3 次波次补给');
    runs.push(drops);
    await page.locator('[aria-label="暂停战局"]').click();
    const pauseModal = page.locator('[aria-label="战局已暂停"]');
    await pauseModal.waitFor({ state: 'visible', timeout: 3000 });
    await pauseModal.getByRole('button', { name: '退出本关' }).click();
    const exitModal = page.locator('[aria-label="退出确认"]');
    await exitModal.waitFor({ state: 'visible', timeout: 3000 });
    await exitModal.getByRole('button', { name: '确认退出' }).click();
    await page.clock.runFor(20);
    await page.getByRole('button', { name: /开始守关/ }).waitFor({ state: 'visible', timeout: 5000 });
  }
  const [first, second] = runs;
  // 预期 1：槽内已有 刮骨疗 时，首个波次补给直接给缺字「毒」（补缺优先于起头/字频）
  assert.equal(first[0], '毒', `首个补给应是缺字「毒」（实际 ${first[0]}）`);
  // 预期 2：固定种子可复现——两局的前三次补给逐字一致
  assert.deepEqual(second, first, `固定种子两局的补给应一致：${JSON.stringify(first)} vs ${JSON.stringify(second)}`);
});

// SC-11（迁移对照 puzzlecore·testDeadTileReplacementKeepsCharsWhenNoSwap）：
// 保底成语全部拼出（无可换字）时，发字批字面保持原样（夹具把 rerollPool 收窄到已拼尽的 GY01）。
test('迁移：全部成语拼出后发字批字面保持原样（无可换字）', { timeout: 600_000 }, async function testMigratedDeadTileKeepsCharsWhenNoSwap(t) {
  const port = await i_startPreviewDev({
    openings: [{
      level: 1,
      chars: [...'桃园结义单刀赴会甲乙'],
      idioms: ['GY01', 'GY02'],
      firstRefill: { chars: [...'桃园结义甲乙丙丁戊己'], idioms: ['GY01'] },
      rerollPool: ['GY01'],
    }],
  });
  t.after(async () => {
    await browser.t_close();
    await i_stopPreviewDev();
  });
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByRole('button', { name: /开始守关/ }).click();
  // 准备期拼尽 rerollPool 的唯一成语（桃园结义）并布阵；单刀赴会补一名武将保证推进
  await f_spell(page, '桃园结义');
  await f_deployTo(page, 0, 4);
  await f_spell(page, '单刀赴会');
  await f_deployTo(page, 0, 3);
  await page.locator('[data-action="fight"]').click();
  await page.locator('[data-action="speed"]').click();
  await page.clock.runFor(20);
  const defeat = page.getByRole('heading', { name: '再接再厉' });
  let panelChars: string[] | null = null;
  for (let turn = 0; turn < 600 && !panelChars; turn++) {
    assert.ok(!(await defeat.isVisible()), '无可换字观察期不应战败');
    if (await page.locator('[aria-label="发字面板"]').isVisible()) {
      panelChars = await page.locator('[aria-label="发字面板"] .issue-grid .tile').allTextContents();
      break;
    }
    for (let frame = 0; frame < 18; frame++) await page.clock.fastForward(100);
  }
  // 预期：所有可用成语已拼尽 → 废字替换不生效，批内字面保持夹具原序（含甲乙丙丁戊己等废字）
  assert.deepEqual(
    panelChars,
    [...'桃园结义甲乙丙丁戊己'],
    `无可换字时批内字面应保持原样，实际 ${JSON.stringify(panelChars)}`,
  );
});
