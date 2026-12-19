import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview';

// BUG-20261217-001 红灯基线：tests/export 剩余游戏用例迁入浏览器 UI 测试所需的两个测试构建入口——
// 观察快照 t_idiomObservation（SPEC-1）与种子固定 __idiomSeedOverride（SPEC-2）。
// 两例在接线完成前均为红灯：快照接口缺失、种子仍取 Date.now，无法从页面读到实际业务结果。

// 页面观察快照契约（SPEC-1，测试构建启用，只读，来自实际游戏状态）：
// t_idiomObservation.seed 为本局种子；t_idiomObservation.rngLog 为与本局操作关联的有限 RNG 原始返回记录；
// t_idiomObservation.slot(index) 返回格位上武将的独立只读快照（generalId/level/star/atk）。

// 同文件用例共享同一预览服务与浏览器（首例启动，after 钩子统一收尾，与 stamina-revive 同模式）。
after(async () => {
  await browser.t_close();
  await i_stopPreviewDev();
});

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

// 从准备态进入战斗（无新手引导的关卡，如第 23 关）：准备阶段 3 秒倒计时到点自动开战
// （需求 v2.0 §3.1「[准备 3 秒]」；BattleCore.step prep→beginFight），且倒计时随真实时间
// 推进——测试装配的虚拟时钟（clock.install）本身就跟随真实时间自走，并不冻结它。
// 高负载下开战前的拼词与上阵动作延迟可能耗尽 3 秒窗口，此时迎战按钮已被暂停/倍速按钮
// 顶掉，无条件 click 会等满 30 秒超时假败（BUG-20261218-003 两轮全量测试的实跑记录）。
// 因此按钮在场才点（点了即提前开战），不在场即倒计时已自动开战；两种路径最后都等
// 倍速按钮出现，确认对局已离开准备态（只调等待与装配，断言集合不变）。
async function f_startFight(page) {
  const fight = page.locator('[data-action="fight"]');
  if (await fight.isVisible().catch(() => false)) {
    await fight.click({ timeout: 2000 }).catch(() => {});
  }
  await page.locator('[data-action="speed"]').waitFor({ state: 'visible', timeout: 5000 });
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

// 以 100ms 步长推进对局（与游戏 100ms 帧间隔上限一致）。
async function f_runFor(page: Page, ms: number): Promise<void> {
  for (let frame = 0; frame < Math.ceil(ms / 100); frame++) await page.clock.fastForward(100);
}

// 推进战斗直到发字面板出现（不点掉面板，由调用方显式点「继续」），并守卫不战败。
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

// 从页面读取观察快照的数据属性（seed/rngLog 等；接线前为 null，用例在此红灯）。
// 注意：page.evaluate 的返回值经序列化会丢弃函数属性，slot() 必须每次传参在页面内调用，
// 不能在 Node 侧直接调用读回对象的 slot。
async function f_readObservation(page: Page) {
  return await page.evaluate(
    () => (globalThis as typeof globalThis & { t_idiomObservation?: { seed?: number; rngLog: number[] } }).t_idiomObservation ?? null,
  );
}

// 在页面内调用 t_idiomObservation.slot(index) 读取格位武将快照（接线前为 null，用例在此红灯）。
async function f_readSlot(page: Page, index: number) {
  return await page.evaluate(
    (i) => {
      const obs = (globalThis as typeof globalThis & {
        t_idiomObservation?: { slot(index: number): { generalId: string; level: number; star: number; atk: number; atkSpeed: number; critRate?: number } | null };
      }).t_idiomObservation;
      return obs ? (obs.slot(i) ?? null) : null;
    },
    index,
  );
}

// SC-1（样板一，红灯基线）：真实拼词、上阵与拖拽合成至满级，从观察快照读实际攻击力 40 → 56 → 89.6
// （2★ 关羽动态星级，配置实值；5★ 形态 100 → 140 → 224 由第 23 关同链路复验，见条目未覆盖范围）。
test('样板一红灯基线：拖拽合成满级关羽并从观察快照读攻击力 40 → 56 → 89.6', { timeout: 420_000 }, async function testMergeChainObservationSnapshot() {
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByRole('button', { name: /开始守关/ }).click();
  await f_spell(page, '桃园结义');
  await f_deployTo(page, 0, 4);
  await f_spell(page, '水淹七军');
  await f_deployTo(page, 0, 3);
  await page.locator('[data-action="fight"]').click();
  await page.clock.runFor(20);

  // 基线：合成前从快照读格位 5 的实际武将与攻击力（2★ 关羽 Lv1 = 40）
  const baseline = await f_readObservation(page);
  assert.ok(baseline, '测试构建观察接口 t_idiomObservation 未接线（BUG-20261217-001 SPEC-1 交付项）');
  const slot5 = await f_readSlot(page, 4);
  assert.ok(slot5, '快照 slot(4) 应返回格位武将快照（SPEC-1）');
  assert.deepEqual(
    { generalId: slot5.generalId, level: slot5.level, star: slot5.star, atk: slot5.atk },
    { generalId: 'G_GUANYU', level: 1, star: 2, atk: 40 },
    '合成前格位 5 应为 2★ 关羽 Lv1、攻击力 40',
  );
  // 场上 → 场上拖拽合成，留 B 位后目标位升到 2 阶
  const slots = page.locator('.grid-slot');
  await f_drag(page, page.locator('[data-card="field:4"]'), slots.nth(3));
  const picker = page.locator('.merge-pick');
  await picker.waitFor({ state: 'visible', timeout: 3000 });
  await picker.getByRole('button', { name: '留 B 位 ✓', exact: true }).click();
  await page.clock.runFor(20);
  const lv2 = await f_readSlot(page, 3);
  assert.ok(lv2, '快照 slot(3) 应返回格位武将快照（SPEC-1）');
  assert.deepEqual(
    { level: lv2.level, atk: lv2.atk },
    { level: 2, atk: 56 },
    '留 B 后格位 4 应为关羽 Lv2、攻击力 56（40 × 1.4）',
  );
  // 第 4、8 波发字各拼一个上阵（第 3 击武装文思泉涌，败走麦城为保底直接 Lv2）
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
  assert.equal(await slots.nth(1).getAttribute('aria-label'), '格位2，关羽 Lv2', '保底奖励召唤应直接 Lv2');
  // 两个 Lv2 合成到满级 3 阶，攻击力 89.6（56 × 1.6）
  await f_drag(page, page.locator('[data-card="field:1"]'), slots.nth(3));
  await picker.waitFor({ state: 'visible', timeout: 3000 });
  await picker.getByRole('button', { name: '留 B 位 ✓', exact: true }).click();
  await page.clock.runFor(20);
  const lv3 = await f_readSlot(page, 3);
  assert.ok(lv3, '快照 slot(3) 应返回格位武将快照（SPEC-1）');
  // 攻击力 89.6 为内核 ConfigService 连乘（56 × 1.6）结果，IEEE 754 实值为 89.60000000000001，
  // 与既有 tests/export/levelCurve.test.ts 同值用例口径一致，采用 1e-9 容差比较
  // （可精确断言的 5★ 形态 100 → 140 → 224 留第 23 关复验，见条目未覆盖范围 UC-1）。
  assert.equal(lv3.level, 3, '满级合成后格位 4 应为关羽 Lv3');
  assert.ok(
    Math.abs(lv3.atk - 89.6) < 1e-9,
    `满级合成后格位 4 攻击力应为 89.6（56 × 1.6，容差 1e-9），实际 ${lv3.atk}`,
  );
});

// SC-2（样板二，红灯基线）：进关前固定种子，两次同种子开局的开局牌面与有限 RNG 记录逐位一致，
// 快照回传本局种子；接线前种子取 Date.now 且无快照，用例在此红灯。
test('样板二红灯基线：固定种子后两次开局牌面与 RNG 记录一致，快照回传本局种子', { timeout: 300_000 }, async function testSeededRunObservation() {
  const port = await i_startPreviewDev();
  await browser.t_open({ headless: true });
  // 同一种子跑两局，各自在拼词前记录开局牌面、开战推进至首次普攻（首次 RNG 消耗）后读取观察快照
  const runs = [];
  for (let round = 0; round < 2; round++) {
    const page = browser.t_page();
    await i_installClock(page);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.evaluate(() => { (globalThis as typeof globalThis & { __idiomSeedOverride?: number }).__idiomSeedOverride = 20261217; });
    await page.getByRole('button', { name: /开始守关/ }).click();
    await page.locator('[data-tile]').first().waitFor({ timeout: 5000 });
    const tiles = await page.locator('[data-tile]').allTextContents();
    // 按引导目标成语拼词（任何牌面都可用）：字块顺序无关，逐字点击
    const guide = await page.locator('#guide').textContent();
    const word = /「(.+?)」/.exec(guide ?? '')?.[1] ?? '';
    assert.ok(word, `引导应给出目标成语：${guide}`);
    for (const char of word) {
      assert.ok(tiles.includes(char), `引导目标「${word}」的字「${char}」应在开局牌面中`);
      await f_tiles(page).filter({ hasText: char }).first().click();
      await page.clock.runFor(20);
    }
    await page.locator('.hcard').first().waitFor({ timeout: 5000 });
    await f_deployTo(page, 0, 4);
    await page.locator('[data-action="fight"]').click();
    await page.clock.runFor(20);
    // 内核 RNG 首次消耗在首次普攻暴击掷点（敌人进入射程后，开战数秒虚拟时间），
    // 开战 +20ms 窗口内 rngLog 必然为空；推进虚拟时间至首次 RNG 消耗后再读快照（带预算守卫）。
    let firstObs = null;
    for (let frame = 0; frame < 900 && !(firstObs && firstObs.rngLog.length > 0); frame++) {
      await page.clock.fastForward(100);
      firstObs = await f_readObservation(page);
      assert.ok(firstObs, '推进期间观察快照应保持可读（SPEC-1）');
    }
    assert.ok(firstObs && firstObs.rngLog.length > 0, '开战推进至首次普攻后快照应包含非空 RNG 记录（预算 90s 虚拟时间内）');
    runs.push({ tiles, obs: firstObs });
  }
  const [first, second] = runs;
  assert.ok(first.obs && second.obs, '测试构建观察接口 t_idiomObservation 未接线（BUG-20261217-001 SPEC-1/SPEC-2 交付项）');
  assert.equal(first.obs.seed, 20261217, '快照应回传 __idiomSeedOverride 固定的本局种子（SPEC-2）');
  assert.equal(second.obs.seed, 20261217, '第二次同种子开局快照应回传同一固定种子');
  assert.deepEqual(first.tiles, second.tiles, '同种子两次开局牌面应逐位一致');
  assert.ok(Array.isArray(first.obs.rngLog) && first.obs.rngLog.length > 0, '快照应包含与本局操作关联的非空 RNG 记录');
  assert.ok(first.obs.rngLog.length <= 200, `RNG 记录应有界（实际 ${first.obs.rngLog.length} 条）`);
  for (const [index, value] of first.obs.rngLog.entries()) {
    assert.ok(typeof value === 'number' && value >= 0 && value < 1, `RNG 记录第 ${index + 1} 条 ${value} 应为 [0,1) 内的原始返回值`);
  }
  assert.deepEqual(first.obs.rngLog, second.obs.rngLog, '同种子两次开局的 RNG 原始返回记录应逐位一致');
});

// 第 23 关实际拼词、上阵、清波和拖拽合成，读取每一阶关羽的战斗属性。
test('5 星关羽真实合成后逐阶应用攻击力、暴击率和攻速', { timeout: 300_000 }, async function testFiveStarMergeStats() {
  await browser.t_close();
  await i_stopPreviewDev();
  const port = await i_startPreviewDev({
    openings: [{
      level: 23,
      chars: [...'桃园结义单刀赴会甲乙'],
      idioms: ['GY01', 'GY02'],
      firstRefill: { chars: [...'过五关斩六将甲乙丙丁'], idioms: ['GY07'] },
    }],
  });
  await browser.t_open({ headless: true });
  const page = browser.t_page();
  await i_installClock(page);
  await page.addInitScript(() => {
    localStorage.setItem('idiom-defense.save.v2', JSON.stringify({ version: 1, maxUnlockedLevel: 23, stamina: 20 }));
  });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByRole('button', { name: /开始守关/ }).click();
  assert.equal(await page.locator('.hud .lv').innerText(), '第23关', '应在关羽已经升至 5 星的第 23 关开战');

  await f_spell(page, '桃园结义');
  await f_deployTo(page, 0, 6);
  await f_spell(page, '单刀赴会');
  await f_deployTo(page, 0, 8);
  const lv1 = await f_readSlot(page, 6);
  assert.deepEqual(
    { generalId: lv1?.generalId, level: lv1?.level, star: lv1?.star, atk: lv1?.atk, critRate: lv1?.critRate },
    { generalId: 'G_GUANYU', level: 1, star: 5, atk: 100, critRate: 0.06 },
    '上阵后应应用 5 星关羽一阶属性',
  );

  await f_startFight(page);
  await page.locator('[data-action="speed"]').click();
  await f_reachIssue(page, 200);
  await page.locator('[data-action="continue-issue"]').click();
  await page.clock.runFor(20);
  await f_spell(page, '过五关斩六将');
  await f_deployTo(page, 0, 7);

  const slots = page.locator('.grid-slot');
  const picker = page.locator('.merge-pick');
  await f_drag(page, page.locator('[data-card="field:6"]'), slots.nth(8));
  await picker.getByRole('button', { name: '留 B 位 ✓', exact: true }).click();
  await page.clock.runFor(20);
  const lv2 = await f_readSlot(page, 8);
  assert.deepEqual({ level: lv2?.level, atk: lv2?.atk, critRate: lv2?.critRate }, { level: 2, atk: 140, critRate: 0.26 }, '合成后应应用二阶攻击和暴击');
  assert.ok(Math.abs(Number(lv2?.atkSpeed) - 1.265) < 1e-9, `二阶攻速应为 1.265，实际 ${lv2?.atkSpeed}`);

  await f_drag(page, page.locator('[data-card="field:7"]'), slots.nth(8));
  await picker.getByRole('button', { name: '留 B 位 ✓', exact: true }).click();
  await page.clock.runFor(20);
  const lv3 = await f_readSlot(page, 8);
  assert.deepEqual({ level: lv3?.level, atk: lv3?.atk, critRate: lv3?.critRate }, { level: 3, atk: 224, critRate: 0.56 }, '再次合成应应用三阶攻击和暴击');
  assert.ok(Math.abs(Number(lv3?.atkSpeed) - 1.518) < 1e-9, `三阶攻速应为 1.518，实际 ${lv3?.atkSpeed}`);
});
