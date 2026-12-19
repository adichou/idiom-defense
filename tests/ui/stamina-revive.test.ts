import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview';

// REQ-20261216-002（V2.4.2 口径）的结算规则红灯：主动退出与战败不返还体力、复活恢复 5 点。
// 三例在当前实现下均为红灯（退出/失败会返还体力、复活只回 4 点），开发落地 V2.4.2 后转绿。

const SAVE_KEY = 'idiom-defense.save.v2';
type Page = ReturnType<typeof browser.t_page>;
type Locator = ReturnType<Page['locator']>;
// 页面观察句柄的只读形态（与 preview/main.ts 测试构建登记一致；类型仅编译期使用，tsx 运行时剥离）。
type t_PageGlobals = {
  t_idiomObservation?: { monsters?(): { kind: string }[] };
};

// 同文件用例共享同一预览服务（首例启动，after 钩子统一收尾）。
after(async () => {
  await browser.t_close();
  await i_stopPreviewDev();
});

// 读取平衡配置里的进关体力消耗（真实配置文件，预览启动后经排除的真实侧读取）。
function f_costPerLevel() {
  const balance = JSON.parse(
    fs.readFileSync(new URL('../../assets/resources/config/balance.json', import.meta.url), 'utf8'),
  );
  return balance.stamina.costPerLevel;
}

// 按新手引导拼出目标词并上阵一位武将，点「开始守关」进入战斗（引导期战局挂起，必须先召唤）。
async function f_startBattle(page: Page): Promise<void> {
  const guide = await page.locator('#guide').textContent();
  const word = /「(.+?)」/.exec(guide ?? '')?.[1] ?? '';
  assert.ok(word, `引导应给出目标成语：${guide}`);
  const chars = [...word];
  for (const [index, char] of chars.entries()) {
    await page.locator('[data-tile]:not(.in-tray)').filter({ hasText: char }).first().click();
    if (index < chars.length - 1) {
      await page.locator('#tray-row .pcell.fill').nth(index).waitFor({ timeout: 5000 });
    }
  }
  // 末字命中即完成成语并召唤武将，拼词槽随即清空，改等手牌出现。
  await page.locator('.hcard').first().waitFor({ timeout: 5000 });
  await page.locator('.hcard').first().click();
  await page.locator('.grid-slot:not(.occupied)').first().click();
  await page.locator('.grid-slot.occupied').first().waitFor({ timeout: 5000 });
  await page.locator('[data-action="fight"]').click();
  await page.locator('[data-action="pause"]').waitFor({ timeout: 5000 });
}

// 无后续布阵推进战局直至结算弹出（守不住一路漏怪或 Boss 攻城破城，均为败局）。
async function f_reachOutcome(page: Page): Promise<Locator> {
  const result = page.locator('.result-screen');
  await page.locator('[data-action="speed"]').click();
  for (let frame = 0; frame < 4200 && !(await result.isVisible()); frame++) {
    await page.clock.fastForward(100);
  }
  assert.ok(await result.isVisible(), '推进预算内应出结算弹窗');
  assert.equal(
    await page.locator('.result-screen h2').textContent(),
    '再接再厉',
    '无后续布阵应战败而非通关',
  );
  return result;
}

// 从首页读体力，返回界面显示值与存档持久值（两路独立观测）。
async function f_readStamina(page: Page) {
  const shown = await page.locator('.stamina').textContent();
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null').stamina, SAVE_KEY);
  return { shown: Number(((shown ?? '').match(/\d+/) ?? ['NaN'])[0]), saved };
}

// 场景：进关后主动退出（暂停战局 → 退出本关 → 确认退出）。输入：第 1 关、退出前体力 N。预期：只保留
// 进关扣减，退出不返还——界面与存档均为 N-2；单号：REQ-20261216-002（SPEC-07，当前实现会返还，红灯）。
test('主动退出不返还体力', { timeout: 90_000 }, async function testActiveLeaveKeepsDeduction() {
  const port = await i_startPreviewDev();
  const cost = f_costPerLevel();
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator('.stamina').waitFor({ timeout: 10_000 });
  const before = await f_readStamina(page);
  assert.equal(before.shown, before.saved, '首页体力显示应与存档一致');

  await page.getByRole('button', { name: '第1关，可挑战', exact: true }).click();
  await page.locator('[data-action="start"]').click();
  await page.locator('#guide').waitFor({ timeout: 10_000 });
  await f_startBattle(page);
  await page.locator('[data-action="pause"]').click();
  await page.locator('[data-action="exit"]').click();
  await page.locator('[data-action="leave"]').click();
  await page.locator('.stamina').waitFor({ timeout: 10_000 });

  const afterLeave = await f_readStamina(page);
  assert.equal(afterLeave.saved, before.saved - cost, '主动退出不应返还体力，存档只保留进关扣减');
  assert.equal(afterLeave.shown, afterLeave.saved, '返回首页后体力显示应与存档一致');
});

// 场景：进关后不再布阵，守到战败结算再返回战卷。输入：第 1 关、战败前体力 N。预期：战败不返还——
// 界面与存档均为 N-2；单号：REQ-20261216-002（SPEC-07，当前实现战败返还，红灯）。
test('战败不返还体力', { timeout: 90_000 }, async function testDefeatKeepsDeduction() {
  const port = await i_startPreviewDev();
  const cost = f_costPerLevel();
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator('.stamina').waitFor({ timeout: 10_000 });
  const before = await f_readStamina(page);
  assert.equal(before.shown, before.saved, '首页体力显示应与存档一致');

  await page.getByRole('button', { name: '第1关，可挑战', exact: true }).click();
  await page.locator('[data-action="start"]').click();
  await page.locator('#guide').waitFor({ timeout: 10_000 });
  await f_startBattle(page);
  const result = await f_reachOutcome(page);
  await result.locator('[data-action="leave"]').click();
  await page.locator('.stamina').waitFor({ timeout: 10_000 });

  const afterDefeat = await f_readStamina(page);
  assert.equal(afterDefeat.saved, before.saved - cost, '战败不应返还体力，存档只保留进关扣减');
  assert.equal(afterDefeat.shown, afterDefeat.saved, '返回首页后体力显示应与存档一致');
});

// 场景：战败后在结算选「看广告继续」并模拟看完。输入：第 1 关战败、复活次数 1。预期：复活继续战斗
// 且基地恢复 5 点（V2.4.2 口径）；单号：REQ-20261216-002（SPEC-06）。
// BUG-20261217-002 迁移补充（tests/export/battlecore·复活契约）：本链路的战败由漏怪产生（无 Boss），
// 「复活清空小怪只留 Boss、Boss 血量保留、内核仅一次」由诊断页攻城场景承接（SC-6）；
// 本用例补页面结算面的「复活仅一次」：复活后再败的结算不再有复活入口。
test('复活后基地恢复 5 点', { timeout: 180_000 }, async function testReviveRestoresFive() {
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.locator('.stamina').waitFor({ timeout: 10_000 });

  await page.getByRole('button', { name: '第1关，可挑战', exact: true }).click();
  await page.locator('[data-action="start"]').click();
  await page.locator('#guide').waitFor({ timeout: 10_000 });
  await f_startBattle(page);
  const result = await f_reachOutcome(page);
  await result.locator('[data-action="revive"]').click();
  await page.getByRole('button', { name: '模拟看完' }).click();
  await page.clock.runFor(20);

  await page.locator('.result-screen').waitFor({ state: 'detached', timeout: 5000 });
  await page.locator('#wave-label').waitFor({ timeout: 5000 });
  await page.locator('#hud-hp').filter({ hasText: /^❤5$/ }).waitFor({ timeout: 5000 });
  assert.equal(
    await page.locator('#hud-hp').textContent(),
    '❤5',
    '复活后基地应恢复 5 点（V2.4.2）',
  );
  // 预期（BUG-20261217-002 迁移）：复活后场上无普通/精英小怪残留（本链路漏怪战败时场上已清空）
  const monstersAfter = await page.evaluate(() => {
    const observe = (globalThis as typeof globalThis & t_PageGlobals).t_idiomObservation;
    return observe ? (observe.monsters?.() ?? []) : [];
  });
  assert.ok(monstersAfter.every((m) => m.kind === 'boss'), '复活后场上不应残留普通/精英小怪');
  // 预期（BUG-20261217-002 迁移）：复活仅一次——再败的结算不再有复活入口
  const secondOutcome = await f_reachOutcome(page);
  assert.equal(await secondOutcome.locator('[data-action="revive"]').count(), 0, '复活次数用尽后不应再有复活入口');
});
