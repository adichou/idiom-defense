import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview';

// BUG-20261217-002：tests/export 战斗内核契约迁移为浏览器用例（对照表见条目 test-cases.md）。
// 页面可触达的发字节奏/波次编成/HUD 公式经真实对局驱动；种子可复现的补给序列经 __idiomSeedOverride
// 两局比对；敌军数值与 Boss 技能经 t_idiomObservation.monsters() 只读快照对算 units.json；
// 挂起冻结经页面可见性事件驱动。Boss 驻留攻城的 4 秒扣血时序页面无法构造（任一能清 20 波的
// 防守都必然在 Boss 走到终点前击杀它），由诊断页 {siege:true} 内核场景承接（diagnostics-red）。

const PROJECT_ROOT = resolve(import.meta.dirname, '../..');
type Page = ReturnType<typeof browser.t_page>;
type Locator = ReturnType<Page['locator']>;
type Idiom = { id: string; word: string; chars: string[]; generalId: string };
type General = { id: string; unlockLevel: number; star: number; starCurve?: { fromLevel: number; star: number }[] };
type LevelConfig = { level: number; gridSlots: { rangeCover: number[] }[] };
// 观察快照 monsters() 的敌军只读形态（与 preview/main.ts 测试构建登记一致；仅编译期使用）。
type t_Monster = { kind: string; unitId?: string; summoned?: boolean; shielded?: boolean; maxHp?: number; scale?: number; unitName?: string };
type f_StrictBattleOutcome = {
  waveLabels: Map<number, string>;
  banners: string[];
  panels: { heading: string; chars: string[]; toast: string }[];
  drops: { wave: number; char: string }[];
  won: boolean;
};

// 读取仓库内真实配置（lite-fs 未 mock 时透传真实 fs；用例链内装配纪律由本 helper 内置 t_mock/t_unmock）。
function f_config(name: string) {
  fs.t_mock({ exclude: [PROJECT_ROOT] });
  try {
    return JSON.parse(fs.readFileSync(resolve(PROJECT_ROOT, 'assets/resources/config', `${name}.json`), 'utf8'));
  } finally {
    fs.t_unmock();
  }
}

function f_idiomWord(idioms: Idiom[], id: string): string {
  const idiom = idioms.find((entry) => entry.id === id);
  assert.ok(idiom, `idioms.json 应含 ${id}`);
  return idiom.word;
}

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

/** 布阵 bot：把手牌全部上阵到覆盖权重最高的空格位（与战役用例同一策略） */
async function f_deployAll(page: Page, level: LevelConfig): Promise<void> {
  const hand = page.locator('.hcard');
  const empty = page.locator('.grid-slot:not(.occupied)');
  for (let placed = 0; placed < level.gridSlots.length && await hand.count() && await empty.count(); placed++) {
    const occupied = await page.locator('.grid-slot.occupied').evaluateAll((elements) =>
      elements.map((element) => Number(element.getAttribute('data-action')?.split(':')[1])),
    );
    const ranked = level.gridSlots
      .map(({ rangeCover: [first, last] }, index) => {
        const coverage = Array.from({ length: 100 }, (_, point) => point / 100)
          .filter((point) => point >= first && point <= last && !occupied.some((slot) => {
            const [start, end] = level.gridSlots[slot].rangeCover;
            return point >= start && point <= end;
          }));
        const weight = coverage.reduce((sum, point) => sum + (point >= 0.85 ? 3 : 1), 0);
        return { index, weight, last };
      })
      .filter((slot) => !occupied.includes(slot.index))
      .sort((a, b) => b.weight - a.weight || b.last - a.last);
    await hand.first().click();
    await page.clock.runFor(20);
    await page.locator('.grid-slot').nth(ranked[0].index).click();
    await page.clock.runFor(20);
  }
}

// 单帧页面快照：波次标签、在盘字块字面、发字面板 / Boss 过场可见性（一次 evaluate 取全量）。
async function f_snapshot(page: Page) {
  return await page.evaluate(() => {
    // 页面回调里不引入具名内联函数：tsx 的 keepNames 会给推断命名的函数注入 __name 探针，
    // 序列化到浏览器执行时该标识符不存在（其余 evaluate 回调同样保持匿名直传）。
    const doc = globalThis.document;
    const label = doc.querySelector('#wave-label')?.textContent ?? '';
    const tileInfo = [...doc.querySelectorAll('#tiles .tile:not(.empty)')].map((tile) => ({
      char: tile.textContent ?? '',
      dead: tile.classList.contains('dead'),
    }));
    return {
      label,
      tiles: tileInfo.map((tile) => tile.char),
      tilesDead: tileInfo.filter((tile) => tile.dead).map((tile) => tile.char),
      issueVisible: !!doc.querySelector('[aria-label="发字面板"]'),
      bossVisible: !!doc.querySelector('[aria-label="Boss 登场"]'),
    };
  });
}

// 多重集差：newChars 相对 oldChars 新增的字（波次补给恰 +1 字时返回该字）。
function f_charDiff(oldChars: string[], newChars: string[]): string[] {
  const counts = new Map<string, number>();
  for (const char of oldChars) counts.set(char, (counts.get(char) ?? 0) + 1);
  const added: string[] = [];
  for (const char of newChars) {
    const rest = counts.get(char) ?? 0;
    if (rest > 0) counts.set(char, rest - 1);
    else added.push(char);
  }
  return added;
}

// 读取第 1 波波次号（标签形如「波次 5/20 · …」；准备期返回 0）。
function f_waveOf(label: string): number {
  return Number(/波次 (\d+)\/20/.exec(label)?.[1] ?? 0);
}

/**
 * 严格脚本对局：只在准备期与发字面板拼保底成语并布阵，波次间不做任何操作——
 * 波次清空与下一次采样之间唯一的变化就是白名单波次的 +1 补给，字块计数可精确归因。
 * steps 覆盖 1–20 波全程（stopAtWave 提供时到该波出现即止，不迎战 Boss）。
 */
async function f_runStrictBattle(page: Page, level: LevelConfig, refillWords: string[], options: { stopAtWave?: number } = {}): Promise<f_StrictBattleOutcome> {
  const outcome: f_StrictBattleOutcome = {
    waveLabels: new Map(),
    banners: [],
    panels: [],
    drops: [],
    won: false,
  };
  const victory = page.getByRole('heading', { name: '守城成功' });
  const defeat = page.getByRole('heading', { name: '再接再厉' });
  let lastWave = 0;
  let lastTiles: string[] = [];
  let panelIndex = 0;
  let doubled = false;
  for (let turn = 0; turn < 2600 && !outcome.won; turn++) {
    if (await victory.isVisible()) {
      outcome.won = true;
      break;
    }
    assert.ok(!(await defeat.isVisible()), '严格脚本对局不应战败（布阵与拼词节奏不足以清波）');
    if (await page.locator('[aria-label="Boss 登场"]').isVisible()) {
      await page.locator('[data-action="skip-boss"]').click();
      await page.clock.runFor(20);
      continue;
    }
    if (await page.locator('[aria-label="发字面板"]').isVisible()) {
      const heading = (await page.locator('[aria-label="发字面板"] h3').textContent()) ?? '';
      const chars = await page.locator('[aria-label="发字面板"] .issue-grid .tile').allTextContents();
      const toast = (await page.locator('#toast').textContent()) ?? '';
      outcome.panels.push({ heading, chars, toast });
      await page.locator('[data-action="continue-issue"]').click();
      await page.clock.runFor(20);
      if (panelIndex < refillWords.length) {
        await f_spell(page, refillWords[panelIndex]);
        panelIndex++;
        await f_deployAll(page, level);
      }
      await page.clock.runFor(20);
      continue;
    }
    if (!doubled && await page.locator('[data-action="speed"]').isVisible()) {
      await page.locator('[data-action="speed"]').click();
      doubled = true;
      await page.clock.runFor(20);
    }
    // 每 100ms 采样一次（掉字归因依赖波次窗口内的字块差，粗粒度推进会漏采）
    for (let frame = 0; frame < 18; frame++) {
      await page.clock.fastForward(100);
      const snap = await f_snapshot(page);
      const wave = f_waveOf(snap.label);
      // 波次清空补给在「清空后、下一波开波前」（waveInterval 2.5s）落地，此时标签仍显示当前波：
      // 严格脚本保证该窗口内字块只可能 +1（发字/布阵只发生在面板分支），按纯 +1 归因到当前波。
      const added = f_charDiff(lastTiles, snap.tiles);
      const pureAddition = lastTiles.length + 1 === snap.tiles.length && added.length === 1;
      if (wave > 0 && pureAddition && !outcome.drops.some((drop) => drop.wave === wave)) {
        outcome.drops.push({ wave, char: added[0] });
      }
      if (wave > 0 && wave > lastWave) {
        lastWave = wave;
        if (!outcome.waveLabels.has(wave)) outcome.waveLabels.set(wave, snap.label);
      }
      lastTiles = snap.tiles;
      if (options.stopAtWave && lastWave >= options.stopAtWave) return outcome;
      if (await victory.isVisible()) {
        outcome.won = true;
        break;
      }
    }
  }
  if (!outcome.won) assert.ok(await victory.isVisible(), '严格脚本对局未在推进预算内通关');
  // 换组横幅按页面 DOM 变迁读取（MutationObserver 记录，抗采样竞态），保留可见态文本并去重连续重复
  outcome.banners = await page.evaluate(() => {
    const log = (globalThis as typeof globalThis & { __unitNoticeLog?: { text: string; visible: boolean }[] }).__unitNoticeLog ?? [];
    const visibleTexts: string[] = [];
    for (const entry of log) {
      if (!entry.visible || !entry.text) continue;
      if (visibleTexts[visibleTexts.length - 1] !== entry.text) visibleTexts.push(entry.text);
    }
    return visibleTexts;
  });
  return outcome;
}

// 进入第 1 关（严格脚本开局）：拼出开局保底成语与刮骨疗毒并布阵两名武将后开战。
// 第二词选刮骨疗毒：其字面不出现在任何发字批中，拼掉后不影响后续批次的保底字保护
// （已拼成语的字面会在发字批里被废字替换逻辑换掉，若拼水淹七军会破坏第 5 批的水淹七军保底）。
async function f_enterLevel1Strict(page: Page, port: number, seed?: number): Promise<string[]> {
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  if (seed !== undefined) {
    await page.evaluate((value) => {
      (globalThis as typeof globalThis & { __idiomSeedOverride?: number }).__idiomSeedOverride = value;
    }, seed);
  }
  await page.getByRole('button', { name: /开始守关/ }).click();
  await f_tiles(page).first().waitFor({ timeout: 5000 });
  const tilesAtOpen = (await f_snapshot(page)).tiles;
  assert.equal(tilesAtOpen.length, 10, '第 1 关开局应铺 10 个字块（发字经济 65 字的起点）');
  // 首个命中：释义卡应点名关羽前来助阵（开局保底成语全部来自 starMax=2 的关羽）
  for (const char of '桃园结义') {
    await f_tiles(page).filter({ hasText: char }).first().click();
    await page.clock.runFor(20);
  }
  await page.getByRole('heading', { name: '桃园结义', exact: true }).waitFor({ timeout: 3000 });
  const meaning = (await page.locator('.meaning-card').textContent()) ?? '';
  assert.ok(meaning.includes('关羽前来助阵'), `首个保底成语的释义卡应点名关羽，实际：${meaning}`);
  await page.clock.runFor(900);
  await f_deployTo(page, 0, 4);
  await f_spell(page, '刮骨疗毒');
  await f_deployTo(page, 0, 3);
  await page.locator('[data-action="fight"]').click();
  await page.clock.runFor(20);
  return tilesAtOpen;
}

// SC-2/SC-4（迁移对照 battlecore·第 1 关满配全歼 / 波次编成 / HUD 公式 / genLevels·发字节奏 /
// 兵种条目 / genLevels·开局保底）：真实对局通关读结算与发字面板。
test('迁移：第 1 关满配通关的发字节奏、65 字守恒、波次编成与 HUD 距发字公式', { timeout: 600_000 }, async function testMigratedWinIssueRhythmAndHud(t) {
  const levels = f_config('levels');
  const idioms = f_config('idioms');
  const balance = f_config('balance');
  const units = f_config('units');
  const level = levels.find((entry: { level: number }) => entry.level === 1);
  assert.ok(level, '配置应有第 1 关');
  const refillWords = level === undefined ? [] : ['GY02', 'GY04', 'GY05', 'GY03'].map((id) => f_idiomWord(idioms, id));
  const port = await i_startPreviewDev({
    openings: [{ level: 1, chars: [...'桃园结义刮骨疗毒甲乙'], idioms: ['GY01', 'GY06'] }],
  });
  t.after(async () => {
    await browser.t_close();
    await i_stopPreviewDev();
  });
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await f_enterLevel1Strict(page, port);
  // 页面侧观察器：忠实记录换组横幅的 DOM 变迁（虚拟时钟下 1.2s 可见窗口与逐帧采样存在竞态，
  // 观察器按元素实际 class/text 变化留痕，仍是页面真实可见面的证据）。
  await page.evaluate(() => {
    const el = globalThis.document.querySelector('#unit-notice');
    if (!el) throw new Error('战斗场景未找到换组横幅元素 #unit-notice');
    const log: { text: string; visible: boolean }[] = [];
    (globalThis as typeof globalThis & { __unitNoticeLog?: { text: string; visible: boolean }[] }).__unitNoticeLog = log;
    const Observer = globalThis.MutationObserver;
    new Observer(() => {
      log.push({ text: el.textContent ?? '', visible: el.classList.contains('visible') });
    }).observe(el, { attributes: true, childList: true, characterData: true });
  });
  const outcome = await f_runStrictBattle(page, level, refillWords);

  // 预期 1（迁移自 testLevel1FullConfigWins）：真实对局通关、满配不漏怪
  assert.ok(outcome.won, '满配防守第 1 关应真实通关');
  assert.equal(await page.locator('#hud-hp').textContent(), '❤10', '满配防守不应漏怪（HUD 生命保持满值）');
  // 预期 2：发字批恰在第 4/8/12/16 波清空后（第 2–5 批），每批 10 字（页面发字面板可见面）
  assert.equal(outcome.panels.length, 4, `应观察到恰好 4 次发字面板，实际 ${outcome.panels.length}`);
  const batchWaves = balance.waves.batchWaves;
  assert.deepEqual(batchWaves, [4, 8, 12, 16], '发字批波白名单应为 4/8/12/16（C11）');
  for (const [index, panel] of outcome.panels.entries()) {
    assert.match(panel.heading, new RegExp(`第 ${index + 2} 批 · 获得 10 字`), `第 ${index + 1} 次面板应为第 ${index + 2} 批`);
    assert.equal(panel.chars.length, 10, `第 ${index + 2} 批应发放 10 字`);
  }
  // 预期 3：波次清空 +1 补给恰为白名单 15 波（C12），单关发放总量 65 字守恒（开局 10 + 4 批×10 + 15 波）
  const dropWaves = outcome.drops.map((drop) => drop.wave);
  assert.deepEqual(dropWaves.sort((a, b) => a - b), balance.waves.waveDropWaves, '1 字补给波次应恰为白名单 15 波');
  const issuedTotal = 10 + outcome.panels.length * 10 + outcome.drops.length;
  assert.equal(issuedTotal, 65, '正常通关发放总量应为 65 字（开局 10 + 4 批 ×10 + 15 波 ×1）');
  // 预期 4（迁移自 testWaveCompositionAndUnitGroups 的页面可见面）：20 波逐波推进 + A–E 换组提示
  const reached = [...outcome.waveLabels.keys()].sort((a, b) => a - b);
  assert.deepEqual(reached, Array.from({ length: 20 }, (_, i) => i + 1), '应逐波观察到全部 20 波');
  const planByWave = new Map<number, { smallId: string; eliteId: string }>();
  for (const group of units.wavePlan) {
    for (let wave = group.from; wave <= group.to; wave++) planByWave.set(wave, { smallId: group.smallId, eliteId: group.eliteId });
  }
  const expectedBanners = [5, 9, 13, 17].map((wave) => {
    const plan = planByWave.get(wave);
    assert.ok(plan, `units.json 波次编成应覆盖第 ${wave} 波`);
    const small = [...units.smallUnits, ...units.eliteUnits].find((u: { id: string }) => u.id === plan?.smallId);
    const elite = [...units.smallUnits, ...units.eliteUnits].find((u: { id: string }) => u.id === plan?.eliteId);
    return `第 ${wave} 波起新兵种：${small?.name} + ${elite?.name}`;
  });
  assert.deepEqual(
    outcome.banners,
    expectedBanners,
    `换组提示应恰在第 5/9/13/17 波出现且兵种名取自 units.json（A–E 每四波换组），实际：${JSON.stringify(outcome.banners)}`,
  );
  // 预期 5（迁移自 testWavesToRefillFormula）：HUD 距发字波数随波次的公式（批波 0、第 16 波后收官归 0）
  for (const [wave, label] of outcome.waveLabels) {
    if (batchWaves.includes(wave)) {
      assert.match(label, /本波清空后发字/, `第 ${wave} 波（批波）HUD 应显示本波清空后发字`);
    } else if (wave >= 17) {
      assert.match(label, /发字已收官/, `第 ${wave} 波 HUD 应显示发字已收官`);
    } else {
      const nextBatch = batchWaves.find((batch: number) => batch >= wave) ?? 0;
      assert.match(label, new RegExp(`距发字还差 ${nextBatch - wave} 波`), `第 ${wave} 波 HUD 应显示距发字还差 ${nextBatch - wave} 波`);
    }
  }
});

// SC-5（迁移对照 battlecore·testWaveDropDeterministicAndStreak）：种子固定两局比对 15 波补给序列。
test('迁移：固定种子两局的波次补给字面序列逐字一致且不连续 3 次同字', { timeout: 600_000 }, async function testMigratedWaveDropDeterministic(t) {
  const levels = f_config('levels');
  const idioms = f_config('idioms');
  const balance = f_config('balance');
  const level = levels.find((entry: { level: number }) => entry.level === 1);
  assert.ok(level, '配置应有第 1 关');
  const refillWords = ['GY02', 'GY04', 'GY05', 'GY03'].map((id) => f_idiomWord(idioms, id));
  const port = await i_startPreviewDev({
    openings: [{ level: 1, chars: [...'桃园结义刮骨疗毒甲乙'], idioms: ['GY01', 'GY06'] }],
  });
  t.after(async () => {
    await browser.t_close();
    await i_stopPreviewDev();
  });
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  const runs: { drops: { wave: number; char: string }[]; panels: string[] }[] = [];
  for (let round = 0; round < 2; round++) {
    await f_enterLevel1Strict(page, port, 20261218);
    const outcome = await f_runStrictBattle(page, level, refillWords, { stopAtWave: 20 });
    assert.ok(outcome.drops.length === balance.waves.waveDropWaves.length, `第 ${round + 1} 局应记录到 15 波补给`);
    runs.push({ drops: outcome.drops, panels: outcome.panels.map((panel) => panel.chars.join('')) });
    // 中局离开（补给记录已到第 19 波清空），为第二局让出体力与页面状态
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
  // 预期 1：同关同种子两局的补给序列逐字一致（波次补给 seed = 关卡 seed × 31 + 波号 可复现）
  assert.deepEqual(
    second.drops,
    first.drops,
    `同种子两局的补给序列应逐字一致：\n局1 ${JSON.stringify(first.drops)}\n局2 ${JSON.stringify(second.drops)}`,
  );
  assert.deepEqual(first.drops.map((drop) => drop.wave).sort((a, b) => a - b), balance.waves.waveDropWaves, '补给波次应恰为白名单 15 波');
  // 预期 2：补给序列不连续 3 次同字（按实际发出的字逐次比较）
  const chars = first.drops.map((drop) => drop.char);
  for (let i = 2; i < chars.length; i++) {
    assert.ok(
      !(chars[i] === chars[i - 1] && chars[i] === chars[i - 2]),
      `补给序列不得连续 3 次同字：${chars.slice(Math.max(0, i - 2), i + 1).join('')}`,
    );
  }
  // 预期 3：两局的发字批字面也逐位一致（种子固定链路覆盖整局随机面）
  assert.deepEqual(second.panels, first.panels, '同种子两局的发字批字面应逐位一致');
});

// SC-6（迁移对照 battlecore·testUnitStatsFromConfig + genLevels·兵种条目页面佐证）：
// 第 9 波敌军快照与 units.json 倍率对算（观察接口 monsters() 只读扩展）。
test('迁移：第 9 波 S03/E03 的血量与体型由 units.json 倍率乘以关卡基准', { timeout: 600_000 }, async function testMigratedMonsterStatsAtWave9(t) {
  const levels = f_config('levels');
  const idioms = f_config('idioms');
  const units = f_config('units');
  const level = levels.find((entry: { level: number }) => entry.level === 1);
  assert.ok(level, '配置应有第 1 关');
  const refillWords = ['GY02', 'GY04', 'GY05', 'GY03'].map((id) => f_idiomWord(idioms, id));
  const small = units.smallUnits.find((u: { id: string }) => u.id === 'S03');
  const elite = units.eliteUnits.find((u: { id: string }) => u.id === 'E03');
  assert.ok(small && elite, 'units.json 应含 S03 与 E03');
  const port = await i_startPreviewDev({
    openings: [{ level: 1, chars: [...'桃园结义刮骨疗毒甲乙'], idioms: ['GY01', 'GY06'] }],
  });
  t.after(async () => {
    await browser.t_close();
    await i_stopPreviewDev();
  });
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await f_enterLevel1Strict(page, port);
  await f_runStrictBattle(page, level, refillWords, { stopAtWave: 9 });
  // 预期：第 9 波（C 组编成）出生 S03 小兵与 E03 精英，maxHp = round(关卡基准 × hpMul)、体型取 units.json scale
  const readMonsters = async (): Promise<t_Monster[]> =>
    await page.evaluate(() => {
      const observe = (globalThis as typeof globalThis & { t_idiomObservation?: { monsters?(): t_Monster[] } }).t_idiomObservation;
      return observe?.monsters?.() ?? [];
    });
  let smallView: t_Monster | null = null;
  let eliteView: t_Monster | null = null;
  for (let frame = 0; frame < 400 && (!smallView || !eliteView); frame++) {
    await page.clock.fastForward(100);
    const monsters = await readMonsters();
    smallView ??= monsters.find((m: t_Monster) => m.kind === 'normal' && m.unitId === 'S03') ?? null;
    eliteView ??= monsters.find((m: t_Monster) => m.kind === 'elite' && m.unitId === 'E03') ?? null;
  }
  assert.ok(smallView && eliteView, '第 9 波应出生 S03 小兵与 E03 精英（观察快照可读）');
  const expectedSmallHp = Math.round(level.baseHpPerMonster * small.hpMul);
  const expectedEliteHp = Math.round(level.baseHpPerMonster * elite.hpMul);
  assert.equal(smallView.maxHp, expectedSmallHp, `小兵 hp 应 = 关卡基准 × units.json hpMul（${expectedSmallHp}）`);
  assert.equal(eliteView.maxHp, expectedEliteHp, `精英 hp 应 = 关卡基准 × units.json hpMul（${expectedEliteHp}）`);
  assert.equal(smallView.scale, small.scale, '小兵体型应取 units.json scale');
  assert.equal(eliteView.scale, elite.scale, '精英体型应取 units.json scale');
  assert.equal(smallView.unitName, small.name, '小兵名称应取自 units.json（页面横幅与快照同源）');
  assert.equal(eliteView.unitName, elite.name, '精英名称应取自 units.json');
});

// SC-7（迁移对照 battlecore·testBossSkillsSummonShieldKernelTiming + puzzlecore·testBossStealPrefersDeadTiles）：
// 高俅（19 关）召唤亲兵、来俊臣（25 关）护盾与贪腐偷字经页面推进与只读快照观察。
test('迁移：Boss 技能——19 关召唤 2 只精英亲兵、25 关护盾激活与偷字优先废字', { timeout: 900_000 }, async function testMigratedBossSkillsSummonShieldSteal(t) {
  const levels = f_config('levels');
  const idioms = f_config('idioms');
  const generals = f_config('generals');
  const balance = f_config('balance');
  const level19 = levels.find((entry: { level: number }) => entry.level === 19);
  const level25 = levels.find((entry: { level: number }) => entry.level === 25);
  assert.ok(level19 && level25, '配置应有第 19/25 关');
  // 候选词库与 30 关战役用例同口径：解锁等级不超过本关的武将成语，按当局星级降序（高星先拼）。
  const f_star = (general: General, level: number): number =>
    general.starCurve?.slice().reverse().find((step) => step.fromLevel <= level)?.star ?? general.star;
  const f_candidatesFor = (level: { level: number }): Idiom[] => {
    const weights = new Map<string, number>(
      generals.filter((general: General) => general.unlockLevel <= level.level).map((general: General) => [general.id, f_star(general, level.level)]),
    );
    return idioms.filter((idiom: Idiom) => weights.has(idiom.generalId)).sort((a: Idiom, b: Idiom) => (weights.get(b.generalId) ?? 0) - (weights.get(a.generalId) ?? 0));
  };
  const port = await i_startPreviewDev({
    openings: [{ level: 1, chars: [...'桃园结义刮骨疗毒甲乙'], idioms: ['GY01', 'GY06'] }],
  });
  t.after(async () => {
    await browser.t_close();
    await i_stopPreviewDev();
  });
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  const victory = page.getByRole('heading', { name: '守城成功' });
  const defeat = page.getByRole('heading', { name: '再接再厉' });
  const bossIntro = page.locator('[aria-label="Boss 登场"]');
  // 并发观察纪律：对局 bot 与逐帧观察协程共享同一虚拟时钟。操作段（状态检查/点击/拼词/布阵）
  // 先冻结观察推进（paused）并等观察协程当前一帧快进结束（busy），否则终局结算弹窗可能在
  // 点击间隙被并发快进带出并持续遮挡指针，布阵/拼词点击 30 秒超时假败（单跑循环复核实测）。
  // 逐帧推进段照常与观察协程交错，观察采样密度不变。
  const gate = { paused: false, busy: false };

  // 战役 bot：拼词、布阵、发字续战、Boss 迎战，直至守城成功（与 30 关战役用例同一策略；
  // 19/25 关非新手关，无引导词，开局由全词库拼出可组成语后布阵开战）。
  // openBattle（开局段）与 runToVictory（主循环）拆开：开局段同步完成后才启动外层
  // 逐帧观察循环，避免两个协程争抢虚拟时钟导致开局竞态。
  function f_battleBot(level: LevelConfig, candidates: Idiom[]) {
    const used = new Set<string>();
    const spellable = (chars: string[], available: string[]): boolean => {
      const rest = available.slice();
      return chars.every((char) => {
        const index = rest.indexOf(char);
        if (index < 0) return false;
        rest.splice(index, 1);
        return true;
      });
    };
    const spellAny = async (): Promise<void> => {
      const available = await f_tiles(page).allTextContents();
      const idiom = candidates.find((entry) => !used.has(entry.word) && spellable(entry.chars, available));
      if (!idiom) return;
      await f_spell(page, idiom.word);
      used.add(idiom.word);
    };
    const openBattle = async (): Promise<void> => {
      // 开局：拼出可组成语并全部布阵后开战；fight 不可用（未召唤）时等掉字再试。
      let opened = false;
      for (let attempt = 0; attempt < 6 && !opened; attempt++) {
        await spellAny();
        await f_deployAll(page, level);
        const fight = page.locator('[data-action="fight"]');
        if (await fight.isVisible() && await fight.isEnabled()) {
          await fight.click();
          opened = true;
        } else {
          await page.clock.runFor(1000);
        }
      }
      assert.ok(opened, `第 ${level.level} 关应能在开局拼词布阵后开战`);
      await page.locator('[data-action="speed"]').waitFor({ timeout: 5000 });
      await page.locator('[data-action="speed"]').click();
    };
    const runToVictory = async (options: { stopDeployAtWave?: number } = {}): Promise<void> => {
      // stopDeployAtWave：该波起不再上阵后续发字增援（对应拼词一并留手）——SC-10 观察的
      // Boss 技能计时只在 bossFight 期间走（护盾首施放≈迎战+12.5s、持续 3s），满配 bot
      // 的 DPS 会让 Boss 恰在首个护盾窗口边缘倒下，快照采样是否落窗成为抽彩（单跑循环
      // 复核实测）；末段压低 DPS 让 Boss 稳定活过首个技能窗口，断言集合不变。
      const stopDeployAtWave = options.stopDeployAtWave ?? Number.POSITIVE_INFINITY;
      let reachedBoss = false;
      // 操作段门禁：冻结观察协程（paused）并等其当前一帧快进结束（busy），状态读取与
      // 点击期间虚拟时钟不被并发推进；逐帧推进段（下方 fastForward 循环）保持交错。
      const holdGate = async (): Promise<void> => {
        gate.paused = true;
        while (gate.busy) await page.evaluate(() => undefined);
      };
      for (let turn = 0; turn < 2400; turn++) {
        await holdGate();
        try {
          if (await victory.isVisible()) break;
          assert.ok(!(await defeat.isVisible()), `第 ${level.level} 关不应战败`);
          const label = (await page.locator('#wave-label').textContent()) ?? '';
          // Boss 登场过场仅 2 秒（balance.boss.entranceSec）即自动迎战，点击不可依赖；
          // 迎战判定与战役用例同口径：波次标签进入「BOSS 来袭」即 Boss 战已开始。
          if (label.includes('BOSS 来袭')) reachedBoss = true;
          if (await bossIntro.isVisible()) {
            reachedBoss = true;
            // 过场 2 秒（balance.boss.entranceSec）自动迎战且面板随渲染重建 DOM，点击窗口
            // 错过（element detached）也等价通过——battle 用例已覆盖点迎战交互
            // （操作段时钟冻结，过场不会在点击期间自动消失，600ms 点击窗口可靠）
            const clicked = await bossIntro
              .getByRole('button', { name: '迎战 ▷' })
              .click({ timeout: 600 })
              .then(() => true, () => false);
            if (!clicked) await page.clock.runFor(2200);
            continue;
          }
          if (await page.locator('[aria-label="发字面板"]').isVisible()) {
            await page.locator('[data-action="continue-issue"]').click();
            await page.clock.runFor(20);
            continue;
          }
          const waveNo = Number(/波次 (\d+)\//.exec(label)?.[1] ?? 0);
          if (waveNo < stopDeployAtWave) {
            await f_deployAll(page, level);
            if (!(await page.locator('.hcard').count())) await spellAny();
          }
        } finally {
          gate.paused = false;
        }
        for (let frame = 0; frame < 18; frame++) await page.clock.fastForward(100);
      }
      assert.ok(await victory.isVisible(), `第 ${level.level} 关未在推进预算内通关`);
      assert.ok(reachedBoss, `第 ${level.level} 关应迎战 Boss`);
    };
    return { openBattle, runToVictory };
  }

  // 第 19 关（高俅 summon）：Boss 战期间观察亲兵召唤（2 只精英）
  await page.addInitScript(() => {
    localStorage.setItem('idiom-defense.save.v2', JSON.stringify({ version: 1, maxUnlockedLevel: 19, stamina: 20 }));
  });
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByRole('tablist', { name: '关卡阶段' }).getByRole('tab').nth(2).click();
  await page.getByRole('button', { name: '第19关，可挑战', exact: true }).click();
  await page.getByRole('button', { name: /开始守关/ }).click();
  let summonSeen: t_Monster[] | null = null;
  const readMonsters = async (): Promise<t_Monster[]> =>
    await page.evaluate(() => {
      const observe = (globalThis as typeof globalThis & { t_idiomObservation?: { monsters?(): t_Monster[] } }).t_idiomObservation;
      return observe?.monsters?.() ?? [];
    });
  // 在 Boss 战期间逐帧观察亲兵；用轮询包裹整局推进（召唤发生在迎战后的技能循环里）
  const bot19 = f_battleBot(level19, f_candidatesFor(level19));
  await bot19.openBattle();
  const play19 = bot19.runToVictory({ stopDeployAtWave: 16 });
  for (let frame = 0; frame < 24000 && !summonSeen && !(await victory.isVisible()); frame++) {
    // 操作段门禁协作：bot 操作期间不推进时钟，其单帧快进期间也不插入操作段。
    while (gate.paused) await page.evaluate(() => undefined);
    gate.busy = true;
    try {
      await page.clock.fastForward(100);
    } finally {
      gate.busy = false;
    }
    const monsters = await readMonsters();
    const summoned = monsters.filter((m: t_Monster) => m.summoned === true);
    if (summoned.length >= 1) summonSeen = summoned;
  }
  await play19;
  assert.ok(summonSeen, '高俅（19 关）Boss 战应召唤亲兵（观察快照可见）');
  assert.equal(summonSeen.length, balance.boss.summon.count, `首次召唤应恰为 ${balance.boss.summon.count} 只亲兵`);
  assert.ok(summonSeen.every((m) => m.kind === 'elite'), '亲兵应为精英');

  // 第 25 关（来俊臣 shield + steal）：Boss 战期间观察护盾与偷字（偷字优先废字）。
  // 再次 addInitScript 预置存档：同页两个 init 脚本按注册顺序执行，后者覆盖前者的存档键。
  await page.addInitScript(() => {
    localStorage.setItem('idiom-defense.save.v2', JSON.stringify({ version: 1, maxUnlockedLevel: 25, stamina: 20 }));
  });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByRole('tablist', { name: '关卡阶段' }).getByRole('tab').nth(3).click();
  await page.getByRole('button', { name: '第25关，可挑战', exact: true }).click();
  await page.getByRole('button', { name: /开始守关/ }).click();
  let shieldSeen = false;
  let stealSeen: { stolen: string[]; fromDead: boolean } | null = null;
  let prevTiles: string[] = [];
  let prevDead: string[] = [];
  const readStealFrame = async () =>
    await page.evaluate(() => {
      const doc = globalThis.document;
      const toast = doc.querySelector('#toast')?.textContent ?? '';
      const info = [...doc.querySelectorAll('#tiles .tile:not(.empty)')].map((tile) => ({
        char: tile.textContent ?? '',
        dead: tile.classList.contains('dead'),
      }));
      return { toast, tiles: info.map((tile) => tile.char), dead: info.filter((tile) => tile.dead).map((tile) => tile.char) };
    });
  const bot25 = f_battleBot(level25, f_candidatesFor(level25));
  await bot25.openBattle();
  const play25 = bot25.runToVictory({ stopDeployAtWave: 16 });
  for (let frame = 0; frame < 24000 && !(await victory.isVisible()); frame++) {
    // 操作段门禁协作：bot 操作期间不推进时钟，其单帧快进期间也不插入操作段。
    while (gate.paused) await page.evaluate(() => undefined);
    gate.busy = true;
    try {
      await page.clock.fastForward(100);
    } finally {
      gate.busy = false;
    }
    const monsters = await readMonsters();
    if (monsters.some((m: t_Monster) => m.kind === 'boss' && m.shielded === true)) shieldSeen = true;
    const frameData = await readStealFrame();
    if (/偷走了 2 个字块/.test(frameData.toast) && !stealSeen) {
      // 偷字发生帧：相对上一帧消失的恰 2 个字块（f_charDiff(current, previous) = 移除的字）
      const stolen = f_charDiff(frameData.tiles, prevTiles);
      if (stolen.length === 2) {
        const fromDead = stolen.every((char) => prevDead.includes(char));
        stealSeen = { stolen, fromDead: prevDead.length >= 2 ? fromDead : true };
      }
    }
    prevTiles = frameData.tiles;
    prevDead = frameData.dead;
  }
  await play25;
  assert.ok(shieldSeen, '来俊臣（25 关）Boss 战应激活护盾（观察快照可见）');
  assert.ok(stealSeen, '来俊臣（25 关）Boss 战应发生贪腐偷字（toast「偷走了 2 个字块」+ 字块 -2）');
  assert.ok(stealSeen.fromDead, `被偷的 2 个字块应优先来自废字（${JSON.stringify(stealSeen.stolen)}）`);
});

// SC-8（迁移对照 controller·testSuspendFreezesClockUntilManualResume）：
// 页面可见性驱动挂起——挂起冻结对局、回前台弹窗仍在需手动继续、关闭后时间恢复。
test('迁移：后台挂起冻结对局，回前台弹窗仍暂停，关闭弹窗后恢复推进', { timeout: 300_000 }, async function testMigratedSuspendResume(t) {
  const port = await i_startPreviewDev({
    openings: [{ level: 1, chars: [...'桃园结义刮骨疗毒甲乙'], idioms: ['GY01', 'GY06'] }],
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
  await f_spell(page, '桃园结义');
  await f_deployTo(page, 0, 4);
  await page.locator('[data-action="fight"]').click();
  await page.clock.runFor(3000);
  const labelOf = async (): Promise<string> => (await page.locator('#wave-label').textContent()) ?? '';
  const pausedModal = page.locator('[aria-label="战局已暂停"]');
  assert.match(await labelOf(), /波次 1\/20/, '开战后应进入第 1 波');
  const awake = await labelOf();
  // 挂起：页面隐藏超过 0.1s 宽限后 suspend（grace 期内不触发）
  await page.evaluate(() => {
    const doc = globalThis.document;
    Object.defineProperty(doc, 'hidden', { configurable: true, value: true });
    doc.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(50);
  assert.equal(await pausedModal.isVisible(), false, '隐藏未满宽限期（0.1s）不应立即挂起');
  await page.clock.runFor(200);
  assert.ok(await pausedModal.isVisible(), '隐藏超过宽限期应挂起并弹出暂停弹窗');
  await page.clock.runFor(3000);
  assert.equal(await labelOf(), awake, '挂起期间波次标签应冻结');
  // 回前台：resume 只解除挂起，继续弹窗仍在、对局仍暂停
  await page.evaluate(() => {
    const doc = globalThis.document;
    Object.defineProperty(doc, 'hidden', { configurable: true, value: false });
    doc.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(1000);
  assert.ok(await pausedModal.isVisible(), '回到前台后继续弹窗仍应保留');
  assert.equal(await labelOf(), awake, '弹窗期对局应保持暂停');
  // 手动关闭弹窗后时间恢复推进
  await pausedModal.getByRole('button', { name: '继续守关' }).click();
  await page.clock.runFor(20);
  let resumed = false;
  for (let frame = 0; frame < 400 && !resumed; frame++) {
    await page.clock.fastForward(100);
    resumed = (await labelOf()) !== awake;
  }
  assert.ok(resumed, '关闭弹窗后对局时间应恢复推进');
});
