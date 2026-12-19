import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolve } from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview';

// BUG-20261217-002：tests/export 升星节点 / 收官段 / 武将曲线契约迁移为浏览器用例
// （对照表见条目 test-cases.md；原登记于 general-stats.test.ts，因合回复测只认
// js/.mjs/.cjs/java/swift 形态改写为本 .mjs 文件，断言逻辑与场景完全不变）。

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

// 从准备态进入战斗（无新手引导的关卡，如本文件第 2 关）：准备阶段 3 秒倒计时到点自动开战
// （需求 v2.0 §3.1「[准备 3 秒]」，balance.json prep.countdownSec: 3；GameController.tick 仅
// levelNo===1 且未过引导挂起倒计时，BattleCore.step prep→beginFight），且 clock.install 的虚拟
// 时钟跟随真实时间自走——本用例点击前的两轮拼词与上阵已快进约 2 秒虚拟时长，剩余窗口仅约
// 1 秒墙钟；高负载下延迟耗尽窗口，迎战按钮被暂停/倍速按钮顶掉，无条件 click 等满 30 秒假败
// （BUG-20261218-004 全量日志实跑记录，与 BUG-20261218-003 同源，修法沿用其 f_startFight 口径）。
// 因此按钮在场才点（点了即提前开战），不在场即倒计时已自动开战；两种路径最后都等倍速按钮
// 出现，确认对局已离开准备态（只调等待与装配，断言集合不变）。
async function f_startFight(page) {
  const fight = page.locator('[data-action="fight"]');
  if (await fight.isVisible().catch(() => false)) {
    await fight.click({ timeout: 2000 }).catch(() => {});
  }
  await page.locator('[data-action="speed"]').waitFor({ state: 'visible', timeout: 5000 });
}

// ── BUG-20261217-002 迁移用例（tests/export/genLevels 升星节点 / 收官段 / levelCurve 武将曲线）──


// SC-13（迁移对照 genLevels·testStarUpNodesUnlockGenerals + testFinalLevelsHaveNoNewGenerals）：
// 第 6/16/23 关升星节点解锁周瑜/岳飞/项羽并放宽 starMax；26–30 关收官段无新武将。
test('迁移：第 6/16/23 关结识周瑜/岳飞/项羽，26–30 关无新解锁武将', async function testMigratedStarUnlockNodesAndFinalLevels(t) {
  const levels = f_config('levels');
  const port = await i_startPreviewDev();
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.addInitScript(() => {
      localStorage.setItem('idiom-defense.save.v2', JSON.stringify({ version: 1, maxUnlockedLevel: 30, stamina: 20 }));
    });
    // 预期 1：升星节点关卡面板呈现本关结识武将（unlockGeneral 契约的页面可见面；
    // starMax 放宽由既有「关羽升星曲线」用例的快照星级 3/4/5 继续把关）
    for (const { level, name, stage } of [
      { level: 6, name: '周瑜', stage: 1 },
      { level: 16, name: '岳飞', stage: 2 },
      { level: 23, name: '项羽', stage: 2 },
    ]) {
      const def = levels.find((entry: { level: number }) => entry.level === level);
      assert.ok(def, `配置应有第 ${level} 关`);
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.getByRole('tablist', { name: '关卡阶段' }).getByRole('tab').nth(stage).click();
      await page.getByRole('button', { name: new RegExp(`^第${level}关，`) }).click();
      await page.clock.runFor(20);
      const panel = (await page.locator('.level-panel').textContent()) ?? '';
      assert.ok(panel.includes(`本关结识 ${name}`), `第 ${level} 关面板应呈现本关结识 ${name}，实际：${panel}`);
      assert.ok(panel.includes(`第 ${String(level).padStart(2, '0')} 关`), `第 ${level} 关面板应标注关卡号`);
    }
    // 预期 2：26–30 关收官段不再结识新武将（面板回到「群英集结」文案）
    for (const no of [26, 27, 28, 29, 30]) {
      const def = levels.find((entry: { level: number; unlockGeneral: string | null }) => entry.level === no);
      assert.ok(def && def.unlockGeneral === null, `配置中第 ${no} 关不应解锁武将`);
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.getByRole('tablist', { name: '关卡阶段' }).getByRole('tab').nth(3).click();
      await page.getByRole('button', { name: new RegExp(`^第${no}关，`) }).click();
      await page.clock.runFor(20);
      const panel = (await page.locator('.level-panel').textContent()) ?? '';
      assert.ok(panel.includes('群英集结'), `第 ${no} 关面板不应出现新武将（应显示群英集结），实际：${panel}`);
    }
  } finally {
    await browser.t_close();
  }
});

// SC-14（迁移对照 levelCurve·testLuxunSpellCurve）：2★ 陆逊法术型上阵快照 + 合成升阶。
// 40 → 56 在本例页面快照直读；3 阶 89.6（56×1.6，IEEE 754 实值 89.60000000000001）的
// 1e-9 容差断言与 1.22×1.15×1.2 攻速连乘由 migration-red 样板一的同星级（2★）链路承载。
test('迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300', async function testMigratedLuxunSpellCurve(t) {
  const port = await i_startPreviewDev({
    openings: [{ level: 2, chars: [...'火烧连营忍辱负重甲乙'], idioms: ['LX01', 'LX02'] }],
  });
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.addInitScript(() => {
      localStorage.setItem('idiom-defense.save.v2', JSON.stringify({ version: 1, maxUnlockedLevel: 2, stamina: 20 }));
    });
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole('button', { name: '第2关，可挑战', exact: true }).click();
    await page.getByRole('button', { name: /开始守关/ }).click();
    assert.equal(await page.locator('.hud .lv').innerText(), '第2关', '应进入第 2 关（陆逊 unlockLevel 2）');
    // 拼出两个陆逊成语并分别上阵：观察快照读一阶属性（atk 40 / spell / 300 / 攻速 1.22）
    for (const word of ['火烧连营', '忍辱负重']) {
      for (const char of word) {
        await page.locator('[data-tile]:not(.in-tray)').filter({ hasText: char }).first().click();
        await page.clock.runFor(20);
      }
      await page.getByRole('heading', { name: word, exact: true }).waitFor();
      await page.clock.runFor(900);
    }
    const slotOf = (handIndex: number, slotIndex: number) =>
      page.locator('.hcard').nth(handIndex).click()
        .then(() => page.clock.runFor(20))
        .then(() => page.locator('.grid-slot').nth(slotIndex).click())
        .then(() => page.clock.runFor(20));
    await slotOf(0, 4);
    await slotOf(0, 3);
    const readSlot = async (index: number) =>
      await page.evaluate((i) => {
        const observe = (globalThis as typeof globalThis & {
          t_idiomObservation?: { slot(index: number): { generalId?: string; level?: number; star?: number; atk?: number; critRate?: number; atkSpeed?: number; projectileType?: string; range?: number } | null };
        }).t_idiomObservation;
        return observe ? (observe.slot(i) ?? null) : null;
      }, index);
    const lv1 = await readSlot(4);
    assert.deepEqual(
      { generalId: lv1?.generalId, level: lv1?.level, star: lv1?.star, atk: lv1?.atk, projectileType: lv1?.projectileType, range: lv1?.range },
      { generalId: 'G_LUXUN', level: 1, star: 2, atk: 40, projectileType: 'spell', range: 300 },
      '陆逊一阶应为 2★ 攻击 40、法术弹道、射程 300',
    );
    assert.ok(Math.abs(Number(lv1?.atkSpeed) - 1.22) < 1e-9, `陆逊一阶攻速应为 1.22，实际 ${lv1?.atkSpeed}`);
    // 开战后场上 → 场上拖拽合成（留 B 位）：二阶 40×1.4 = 56
    await f_startFight(page);
    await page.clock.runFor(20);
    const source = await page.locator('[data-card="field:4"]').boundingBox();
    const target = await page.locator('.grid-slot').nth(3).boundingBox();
    assert.ok(source && target, '拖拽两端都应有布局盒');
    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
    await page.mouse.move((source.x + target.x) / 2, (source.y + target.y) / 2, { steps: 4 });
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
    await page.mouse.up();
    await page.clock.runFor(20);
    const picker = page.locator('.merge-pick');
    await picker.waitFor({ state: 'visible', timeout: 3000 });
    await picker.getByRole('button', { name: '留 B 位 ✓', exact: true }).click();
    await page.clock.runFor(20);
    const lv2 = await readSlot(3);
    assert.deepEqual(
      { level: lv2?.level, atk: lv2?.atk, projectileType: lv2?.projectileType, range: lv2?.range },
      { level: 2, atk: 56, projectileType: 'spell', range: 300 },
      '陆逊二阶攻击应为 56（40 × 1.4），弹道与射程不变',
    );
    assert.ok(Math.abs(Number(lv2?.atkSpeed) - 1.22 * 1.15) < 1e-9, `陆逊二阶攻速应为 1.22×1.15，实际 ${lv2?.atkSpeed}`);
  } finally {
    await browser.t_close();
  }
});

// SC-15（迁移对照 levelCurve·testFixedStarStatsDeterminedByStarOnly）：
// 固定星级武将属性只由星级决定——周瑜（固定 3★）跨关快照完全一致。
test('迁移：周瑜固定星级属性跨关一致（atk 60/暴击 5%/攻速 1.2/射程 305）', async function testMigratedZhouyuFixedStats(t) {
  const port = await i_startPreviewDev({
    openings: [6, 9].map((level) => ({ level, chars: [...'万事俱备羽扇纶巾甲乙'], idioms: ['ZYU01', 'ZYU02'] })),
  });
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.addInitScript(() => {
      localStorage.setItem('idiom-defense.save.v2', JSON.stringify({ version: 1, maxUnlockedLevel: 9, stamina: 20 }));
    });
    const snapshots: unknown[] = [];
    for (const { level, stage } of [
      { level: 6, stage: 1 },
      { level: 9, stage: 1 },
    ]) {
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.getByRole('tablist', { name: '关卡阶段' }).getByRole('tab').nth(stage).click();
      await page.getByRole('button', { name: new RegExp(`^第${level}关，`) }).click();
      await page.getByRole('button', { name: /开始守关/ }).click();
      assert.equal(await page.locator('.hud .lv').innerText(), `第${level}关`, `应进入第 ${level} 关`);
      for (const char of '万事俱备') {
        await page.locator('[data-tile]:not(.in-tray)').filter({ hasText: char }).first().click();
        await page.clock.runFor(20);
      }
      await page.getByRole('heading', { name: '万事俱备', exact: true }).waitFor();
      await page.clock.runFor(900);
      await page.locator('.hcard').first().click();
      await page.clock.runFor(20);
      await page.locator('.grid-slot').first().click();
      await page.clock.runFor(20);
      const stats = await page.evaluate(() => {
        const observe = (globalThis as typeof globalThis & {
          t_idiomObservation?: { slot(index: number): { generalId?: string; level?: number; star?: number; atk?: number; critRate?: number; atkSpeed?: number; range?: number } | null };
        }).t_idiomObservation;
        return observe ? (observe.slot(0) ?? null) : null;
      });
      assert.ok(stats, `第 ${level} 关的首个格位应有武将`);
      assert.deepEqual(
        { generalId: stats.generalId, level: stats.level, star: stats.star, atk: stats.atk, critRate: stats.critRate, atkSpeed: stats.atkSpeed, range: stats.range },
        { generalId: 'G_ZHOUYU', level: 1, star: 3, atk: 60, critRate: 0.05, atkSpeed: 1.2, range: 305 },
        `第 ${level} 关周瑜快照应为固定 3★ 属性`,
      );
      snapshots.push(stats);
    }
    assert.deepEqual(snapshots[1], snapshots[0], '周瑜属性应只由星级决定：第 6 关与第 9 关快照完全一致');
  } finally {
    await browser.t_close();
  }
});
