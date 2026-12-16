import assert from 'node:assert/strict';
import { test } from 'node:test';
import browser from 'litenvi-node/lite-browser.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import { resolve } from 'node:path';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview.mjs';

type Page = ReturnType<typeof browser.t_page>;
type Idiom = { word: string; chars: string[]; generalId: string };
type General = { id: string; unlockLevel: number; star: number; starCurve?: { fromLevel: number; star: number }[] };
type Level = { level: number; waves: number; gridSlots: { rangeCover: number[] }[] };

const PROJECT_ROOT = resolve(import.meta.dirname, '../..');

// 读取仓库内真实配置（lite-fs 未 mock 时透传真实 fs；用例链内装配纪律由本 helper 内置 t_mock/t_unmock）。
function f_config<T>(name: string): T {
  fs.t_mock({ exclude: [PROJECT_ROOT] });
  try {
    return JSON.parse(fs.readFileSync(resolve(PROJECT_ROOT, 'assets/resources/config', `${name}.json`), 'utf8')) as T;
  } finally {
    fs.t_unmock();
  }
}

function f_spellable(chars: string[], available: string[]): boolean {
  const remaining = available.slice();
  return chars.every(char => {
    const index = remaining.indexOf(char);
    if (index < 0) return false;
    remaining.splice(index, 1);
    return true;
  });
}

async function f_spell(page: Page, candidates: Idiom[], used: Set<string>): Promise<void> {
  const tiles = page.locator('[data-tile]:not(.in-tray)');
  const available = await tiles.allTextContents();
  const idiom = candidates.find(candidate => !used.has(candidate.word) && f_spellable(candidate.chars, available));
  if (!idiom) return;
  for (const char of idiom.chars) {
    await tiles.filter({ hasText: char }).first().click();
    await page.clock.runFor(20);
  }
  await page.getByRole('heading', { name: idiom.word, exact: true }).waitFor({ timeout: 3000 });
  used.add(idiom.word);
  await page.clock.runFor(900);
}

async function f_deploy(page: Page, level: Level): Promise<void> {
  const hand = page.locator('.hcard');
  const slots = page.locator('.grid-slot');
  const empty = page.locator('.grid-slot:not(.occupied)');
  for (let placed = 0; placed < level.gridSlots.length && await hand.count() && await empty.count(); placed++) {
    const occupied = await page.locator('.grid-slot.occupied').evaluateAll(elements => elements.map(element => Number(element.getAttribute('data-action')?.split(':')[1])));
    const ranked = level.gridSlots.map(({ rangeCover: [first, last] }, index) => {
      const coverage = Array.from({ length: 100 }, (_, point) => point / 100)
        .filter(point => point >= first && point <= last && !occupied.some(slot => {
          const [start, end] = level.gridSlots[slot].rangeCover;
          return point >= start && point <= end;
        }));
      const weight = coverage.reduce((sum, point) => sum + (point >= 0.85 ? 3 : 1), 0);
      return { index, weight, last };
    }).filter(slot => !occupied.includes(slot.index)).sort((a, b) => b.weight - a.weight || b.last - a.last);
    await hand.first().click();
    await slots.nth(ranked[0].index).click();
    await page.clock.runFor(20);
  }
}

function f_star(general: General, level: number): number {
  return general.starCurve?.slice().reverse().find(step => step.fromLevel <= level)?.star ?? general.star;
}

async function f_playLevel(page: Page, level: Level, candidates: Idiom[]): Promise<void> {
  const used = new Set<string>();
  const reached = new Set<number>();
  const waveLabel = page.locator('#wave-label');
  await waveLabel.waitFor({ timeout: 5000 });
  assert.equal(await page.locator('.hud .lv').textContent(), `第${level.level}关`, '应进入目标关卡');
  const victory = page.getByRole('heading', { name: '守城成功' });
  const defeat = page.getByRole('heading', { name: '再接再厉' });
  const fight = page.locator('[data-action="fight"]');
  const issue = page.locator('[data-action="continue-issue"]');
  const boss = page.locator('[data-action="skip-boss"]');
  const speed = page.locator('[data-action="speed"]');
  let facedBoss = false;
  let doubled = false;

  for (let turn = 0; turn < 220 && !(await victory.isVisible()); turn++) {
    const wave = await waveLabel.textContent() ?? '';
    const match = wave.match(/波次 (\d+)\/20/);
    if (match) reached.add(Number(match[1]));
    facedBoss ||= wave.includes('BOSS 来袭') || await boss.isVisible();
    assert.ok(!(await defeat.isVisible()), `第 ${level.level} 关战败，已观察到波次 ${[...reached].join('、')}`);

    if (await boss.isVisible()) {
      await boss.click();
    } else if (await issue.isVisible()) {
      await issue.click();
    } else {
      await f_deploy(page, level);
      if (!(await page.locator('.hcard').count())) {
        await f_spell(page, candidates, used);
        await f_deploy(page, level);
      }
      if (await fight.isVisible() && await fight.isEnabled()) await fight.click();
      if (!doubled && await speed.isVisible()) {
        await speed.click();
        doubled = true;
      }
    }
    // 与游戏的 100 ms 帧间隔上限对齐，保留固定步长战斗推进。
    for (let frame = 0; frame < 18; frame++) await page.clock.fastForward(100);
  }

  assert.ok(await victory.isVisible(), `第 ${level.level} 关未在推进预算内通关，最后波次 ${Math.max(0, ...reached)}`);
  assert.ok(reached.has(1), `第 ${level.level} 关应从第 1 波开始`);
  assert.ok(reached.has(20) && facedBoss, `第 ${level.level} 关应打到第 20 波并迎战 Boss`);
  assert.equal(await page.locator('#wave-ticks .on').count(), 20, `第 ${level.level} 关结算时应点亮全部 20 个波次刻度`);
  assert.ok(await page.locator('.result-screen .narr').getByText(/击退了/).isVisible(), `第 ${level.level} 关结算应确认 Boss 已击退`);
}

// 用实际页面操作完成拼词、布阵、发字续战与 Boss 迎战，逐关检查胜利结算。
test('30 关均从第 1 波推进到第 20 波并击退 Boss', { timeout: 1_200_000 }, async function testFullCampaign(t) {
  const levels = f_config<Level[]>('levels');
  const idioms = f_config<Idiom[]>('idioms');
  const generals = f_config<General[]>('generals');
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  t.after(async () => {
    await browser.t_close();
    await i_stopPreviewDev();
  });
  const page = browser.t_page();
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  assert.equal(levels.length, 30, '应覆盖配置中的全部 30 关');
  for (const level of levels) {
    const stage = [4, 12, 24, 30].findIndex(last => level.level <= last);
    await page.getByRole('tablist', { name: '关卡阶段' }).getByRole('tab').nth(stage).click();
    await page.getByRole('button', { name: `第${level.level}关，可挑战`, exact: true }).click();
    await page.getByRole('button', { name: /开始守关/ }).click();
    assert.equal(level.waves, 20, `第 ${level.level} 关应配置 20 波`);
    const weights = new Map(generals.filter(general => general.unlockLevel <= level.level).map(general => [general.id, f_star(general, level.level)]));
    const candidates = idioms.filter(idiom => weights.has(idiom.generalId))
      .sort((a, b) => weights.get(b.generalId)! - weights.get(a.generalId)!);
    await f_playLevel(page, level, candidates);
    console.log(`第 ${level.level} 关已击退 Boss`);
    if (level.level < levels.length) {
      await page.getByRole('button', { name: '返回战卷' }).click();
      await page.clock.fastForward(20 * 60_000);
    }
  }
});
