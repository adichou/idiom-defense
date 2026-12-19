import assert from 'node:assert/strict';
import { test } from 'node:test';
import browser from 'litenvi-node/lite-browser.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview';

type Page = ReturnType<typeof browser.t_page>;
type Locator = ReturnType<Page['locator']>;
type Idiom = { word: string; chars: string[]; generalId: string };
type General = { id: string; unlockLevel: number; star: number; starCurve?: { fromLevel: number; star: number }[] };
type Level = { level: number; waves: number; gridSlots: { rangeCover: number[] }[] };
type f_SaveData = {
  version: number;
  maxUnlockedLevel: number;
  stamina: number;
  stats: { totalWins: number };
  codex: { idioms: string[]; generals: string[]; bosses: number[] };
  settings: { parentMode: boolean };
  bestRecord: Record<string, { stars: number }>;
};

function f_config<T>(name: string): T {
  return JSON.parse(fs.readFileSync(new URL(`../../assets/resources/config/${name}.json`, import.meta.url), 'utf8')) as T;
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

// 轻量拼词 bot：从候选成语里挑当前字块能拼出的一个拼掉（与战役用例同一策略）。
async function f_spellAny(page: Page, candidates: Idiom[], used: Set<string>): Promise<void> {
  const available = await f_tiles(page).allTextContents();
  const spellable = (chars: string[]): boolean => {
    const rest = available.slice();
    return chars.every((char) => {
      const index = rest.indexOf(char);
      if (index < 0) return false;
      rest.splice(index, 1);
      return true;
    });
  };
  const idiom = candidates.find((candidate) => !used.has(candidate.word) && spellable(candidate.chars));
  if (!idiom) return;
  await f_spell(page, idiom.word);
  used.add(idiom.word);
}

// 点选手牌后点击格位：等价于把选中的武将放到该格位（上阵即锁定）。
async function f_deployTo(page: Page, handIndex: number, slotIndex: number): Promise<void> {
  await page.locator('.hcard').nth(handIndex).click();
  await page.clock.runFor(20);
  await page.locator('.grid-slot').nth(slotIndex).click();
  await page.clock.runFor(20);
}

/** 布阵 bot：把手牌全部上阵到覆盖权重最高的空格位（与战役用例同一策略） */
async function f_deployAll(page: Page, level: Level): Promise<void> {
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

// 打开首页并进入第 1 关，拼出开局成语、上阵指定格位后开战；secondSlot 提供时再拼水淹七军
// 上阵第二人（V2.4.2 每波 10 只，单人防守清不到第 4 波发字）。
async function f_enterLevel1(page: Page, port: number, slotIndex: number, secondSlot?: number): Promise<void> {
  await i_installClock(page);
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByRole('button', { name: /开始守关/ }).click();
  await f_spell(page, '桃园结义');
  await f_deployTo(page, 0, slotIndex);
  if (secondSlot !== undefined) {
    await f_spell(page, '水淹七军');
    await f_deployTo(page, 0, secondSlot);
  }
  await page.locator('[data-action="fight"]').click();
  await page.clock.runFor(20);
}

// 读取本机存档（localStorage 持久化数据）。
async function f_readSave(page: Page): Promise<f_SaveData | null> {
  return await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null') as f_SaveData | null, 'idiom-defense.save.v2');
}

// SC-22：发字暂停冻结波次、换字广告放行且看完才扣次数、暂停弹窗冻结、倍速切换、
// 退出只保留进关扣减不返还体力（V2.4.2）。
test('战斗控制面：发字暂停冻结波次，换字广告放行，暂停弹窗与倍速，退出不返还体力（V2.4.2 §3.1/§4.3.4）', { timeout: 300_000 }, async function testBattleControlsAndExitRefund(t) {
  const port = await i_startPreviewDev();
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await f_enterLevel1(page, port, 4, 3);
    // 第 4 波清空后进入发字暂停（全程 1× 推进，倍速切换留到下方专项断言）
    await f_reachIssue(page);
    const panel = page.locator('[aria-label="发字面板"]');
    const waveLabel = page.locator('#wave-label');
    assert.ok(await panel.getByRole('heading', { name: '第 2 批 · 获得 10 字' }).isVisible(), '发字面板应显示第 2 批');
    // 面板渲染到断言读取之间已走过若干 100ms 帧，倒计时可能已从 8 秒起走掉 1–2 秒
    const initialCountdown = Number(await page.locator('#issue-countdown').textContent());
    assert.ok(initialCountdown >= 1 && initialCountdown <= 8, `发字倒计时应从 8 秒起走（当前 ${initialCountdown}）`);
    assert.match((await waveLabel.textContent()) ?? '', /波次 4\/20 · 发字暂停中/, '发字期波次标签应标记暂停');
    // 倒计时走真实时间，波次标签冻结
    const frozenWave = await waveLabel.textContent();
    await f_runFor(page, 2000);
    const countdownLeft = Number(await page.locator('#issue-countdown').textContent());
    assert.ok(countdownLeft < initialCountdown, `发字倒计时应在走动（${initialCountdown} → ${countdownLeft}）`);
    assert.equal(await waveLabel.textContent(), frozenWave, '发字暂停期波次标签应冻结');
    // 换一批：发字期放行，看完模拟广告才扣次数并刷新新批
    assert.equal(await page.locator('[data-action="reroll"]').textContent(), '换一批（2/2）', '换字次数应为 2/2');
    await page.locator('[data-action="reroll"]').click();
    const ad = page.locator('[aria-label="激励视频"]');
    await ad.waitFor({ state: 'visible', timeout: 3000 });
    await ad.getByRole('button', { name: '模拟看完' }).click();
    await page.clock.runFor(20);
    assert.ok(await panel.getByRole('heading', { name: '第 2 批 · 获得 10 字' }).isVisible(), '换字不推进批次号，仍是第 2 批');
    assert.equal(await page.locator('[data-action="reroll"]').textContent(), '换一批（1/2）', '看完广告后次数应扣至 1/2');
    // 继续战斗：波次副标按下一个 4 的倍数显示剩余波数（跨过 2.5s 清场间隔后进入第 5 波）
    await panel.getByRole('button', { name: '继续' }).click();
    for (let i = 0; i < 24 && !/波次 5\/20/.test((await waveLabel.textContent()) ?? ''); i++) {
      await page.clock.fastForward(200);
    }
    assert.match((await waveLabel.textContent()) ?? '', /波次 5\/20 · 距发字还差 3 波/, '第 5 波应显示距发字还差 3 波');
    // 暂停弹窗期波次标签冻结
    await page.locator('[aria-label="暂停战局"]').click();
    const pauseModal = page.locator('[aria-label="战局已暂停"]');
    await pauseModal.waitFor({ state: 'visible', timeout: 3000 });
    const pausedWave = await waveLabel.textContent();
    await f_runFor(page, 3000);
    assert.equal(await waveLabel.textContent(), pausedWave, '暂停弹窗期波次标签应冻结');
    await pauseModal.getByRole('button', { name: '继续守关' }).click();
    await page.clock.runFor(20);
    // 倍速切换
    const speed = page.locator('[data-action="speed"]');
    assert.equal(await speed.textContent(), '1×', '默认 1 倍速');
    await speed.click();
    await page.clock.runFor(20);
    assert.equal(await speed.textContent(), '2×', '点击后切换 2 倍速');
    await speed.click();
    await page.clock.runFor(20);
    assert.equal(await speed.textContent(), '1×', '再次点击切回 1 倍速');
    // 退出确认：只保留进关扣减，不返还体力（V2.4.2）
    await page.locator('[aria-label="暂停战局"]').click();
    await pauseModal.waitFor({ state: 'visible', timeout: 3000 });
    await pauseModal.getByRole('button', { name: '退出本关' }).click();
    const exitModal = page.locator('[aria-label="退出确认"]');
    await exitModal.waitFor({ state: 'visible', timeout: 3000 });
    assert.match((await exitModal.textContent()) ?? '', /主动退出不返还本局体力/, '退出确认应说明不返还本局体力（V2.4.2）');
    await exitModal.getByRole('button', { name: '确认退出' }).click();
    await page.clock.runFor(20);
    await page.getByRole('button', { name: /开始守关/ }).waitFor({ state: 'visible', timeout: 5000 });
    assert.ok((await page.locator('.stamina').textContent())?.includes('18'), '进关预扣 2 点后应保留 18（退出不返还，V2.4.2）');
  } finally {
    await browser.t_close();
  }
});

// SC-23：不设防漏怪 HUD ❤ 持续扣减至失败结算（V2.4.2 战败不返还体力）；
// 复活广告中途关闭不扣次数、看完恢复 5 点续战；复活后再败无复活入口且体力仍只保留进关扣减。
test('失败与复活：战败不返还体力，复活广告看完恢复 5 点续战（V2.4.2 §4.6）', { timeout: 300_000 }, async function testLoseRefundAndReviveAds(t) {
  const port = await i_startPreviewDev();
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    const result = page.locator('[aria-label="本局结算"]');
    // 第一局：仅一名最弱格位武将，近似不设防 → 漏怪致败
    await f_enterLevel1(page, port, 0);
    await page.locator('[data-action="speed"]').click();
    await page.clock.runFor(20);
    const hpLabel = page.locator('#hud-hp');
    const hpSeen = new Set<string>();
    for (let turn = 0; turn < 120 && !(await result.isVisible()); turn++) {
      hpSeen.add((await hpLabel.textContent()) ?? '');
      assert.ok(!(await page.getByRole('heading', { name: '守城成功' }).isVisible()), '近似不设防不应胜利');
      await f_runFor(page, 1800);
    }
    hpSeen.add((await hpLabel.textContent()) ?? '');
    await result.waitFor({ state: 'visible', timeout: 5000 });
    assert.ok(await result.getByRole('heading', { name: '再接再厉' }).isVisible(), '失败应弹出再接再厉结算');
    assert.ok(hpSeen.size >= 2, `HUD ❤ 应持续扣减（观察到 ${[...hpSeen].join('、')}）`);
    assert.ok((await hpLabel.textContent())?.includes('❤0'), '战败时基地生命应耗尽');
    assert.doesNotMatch((await result.locator('.narr').textContent()) ?? '', /返还/, '败局叙事不应出现返还体力文案（V2.4.2）');
    assert.equal((await f_readSave(page))?.stamina, 18, '战败只保留进关扣减，存档体力应为 18（V2.4.2）');
    // 复活广告中途关闭：回结算、不扣复活次数
    const reviveBtn = result.getByRole('button', { name: /看广告继续/ });
    assert.match((await reviveBtn.textContent()) ?? '', /剩 1 次/, '复活入口应显示剩余 1 次');
    await reviveBtn.click();
    const ad = page.locator('[aria-label="激励视频"]');
    await ad.waitFor({ state: 'visible', timeout: 3000 });
    await ad.getByRole('button', { name: '中途关闭' }).click();
    await page.clock.runFor(20);
    assert.ok(await result.getByRole('heading', { name: '再接再厉' }).isVisible(), '广告取消后应回结算');
    assert.match((await result.getByRole('button', { name: /看广告继续/ }).textContent()) ?? '', /剩 1 次/, '取消广告不扣复活次数');
    // 放弃返回：体力不变（仍只保留进关扣减）
    await result.getByRole('button', { name: '返回战卷' }).click();
    await page.clock.runFor(20);
    await page.getByRole('button', { name: /开始守关/ }).waitFor({ state: 'visible', timeout: 5000 });
    assert.ok((await page.locator('.stamina').textContent())?.includes('18'), '放弃复活返回后体力应保持 18（不返还）');
    // 第二局：先败后看复活广告 → ❤ 恢复 5 点续战
    await page.getByRole('button', { name: /开始守关/ }).click();
    await f_spell(page, '桃园结义');
    await f_deployTo(page, 0, 0);
    await page.locator('[data-action="fight"]').click();
    await page.clock.runFor(20);
    await page.locator('[data-action="speed"]').click();
    await page.clock.runFor(20);
    for (let turn = 0; turn < 120 && !(await result.isVisible()); turn++) {
      assert.ok(!(await page.getByRole('heading', { name: '守城成功' }).isVisible()), '近似不设防不应胜利');
      await f_runFor(page, 1800);
    }
    await result.getByRole('button', { name: /看广告继续/ }).click();
    await ad.waitFor({ state: 'visible', timeout: 3000 });
    await ad.getByRole('button', { name: '模拟看完' }).click();
    await page.clock.runFor(20);
    assert.equal(await result.count(), 0, '复活后应关闭结算继续战斗');
    assert.equal(await hpLabel.textContent(), '❤5', '复活应恢复配置的 5 点基地生命（V2.4.2）');
    assert.ok(await page.locator('#wave-label').isVisible(), '复活后战斗界面应继续');
    // 复活后再败：无复活入口，返回后不重复返还
    for (let turn = 0; turn < 120 && !(await result.isVisible()); turn++) {
      await f_runFor(page, 1800);
    }
    await result.waitFor({ state: 'visible', timeout: 5000 });
    assert.ok(await result.getByRole('heading', { name: '再接再厉' }).isVisible(), '复活后再败应回到失败结算');
    assert.equal(await result.getByRole('button', { name: /看广告继续/ }).count(), 0, '复活次数用尽后不应再有复活入口');
    await result.getByRole('button', { name: '返回战卷' }).click();
    await page.clock.runFor(20);
    await page.getByRole('button', { name: /开始守关/ }).waitFor({ state: 'visible', timeout: 5000 });
    assert.ok((await page.locator('.stamina').textContent())?.includes('16'), '复活后再败仍不返还：第二次进关已再扣 2 点，应保持 16（V2.4.2）');
  } finally {
    await browser.t_close();
  }
});

// SC-24：首关引导先拼词上阵才可开战；真实页面操作通关 → Boss 登场过场、守城成功结算、解锁第 2 关、
// 图鉴收录与 30 卡分组灰显、家长模式开关持久化、存档重读一致。
test('首关通关持久化：引导开战、Boss 过场与守城结算、解锁图鉴与家长模式（A1/§14.2）', { timeout: 420_000 }, async function testWinLevel1PersistenceCodexParent(t) {
  const levels = f_config<Level[]>('levels');
  const idioms = f_config<Idiom[]>('idioms');
  const generals = f_config<General[]>('generals');
  const level = levels.find((entry) => entry.level === 1);
  assert.ok(level, '配置应有第 1 关');
  const starOf = (general: General): number => general.starCurve?.slice().reverse().find((step) => step.fromLevel <= 1)?.star ?? general.star;
  const weights = new Map(generals.filter((general) => general.unlockLevel <= 1).map((general) => [general.id, starOf(general)]));
  const candidates = idioms.filter((idiom) => weights.has(idiom.generalId))
    .sort((a, b) => (weights.get(b.generalId) ?? 0) - (weights.get(a.generalId) ?? 0));
  const port = await i_startPreviewDev();
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole('button', { name: /开始守关/ }).click();
    // 引导：未拼词上阵时开战按钮禁用
    const fight = page.locator('[data-action="fight"]');
    const guide = page.locator('#guide');
    assert.match((await guide.textContent()) ?? '', /依次点击字块/, '引导应先指引拼词');
    assert.ok(await fight.isDisabled(), '未上阵时开战按钮应禁用');
    await f_spell(page, '桃园结义');
    assert.match((await guide.textContent()) ?? '', /拖动武将到格位上阵/, '拼出成语后应指引上阵');
    await f_deployTo(page, 0, 4);
    assert.match((await guide.textContent()) ?? '', /阵容就位/, '上阵后应指引开战');
    assert.ok(await fight.isEnabled(), '上阵后开战按钮应可用');
    await fight.click();
    await page.clock.runFor(20);
    // 单关自动对局：拼词、布阵、发字续战、Boss 迎战，直到守城成功
    const waveLabel = page.locator('#wave-label');
    await waveLabel.waitFor({ timeout: 5000 });
    const victory = page.getByRole('heading', { name: '守城成功' });
    const defeat = page.getByRole('heading', { name: '再接再厉' });
    const issue = page.locator('[data-action="continue-issue"]');
    const bossIntro = page.locator('[aria-label="Boss 登场"]');
    const speed = page.locator('[data-action="speed"]');
    const used = new Set<string>();
    const reached = new Set<number>();
    let facedBoss = false;
    let doubled = false;
    for (let turn = 0; turn < 220 && !(await victory.isVisible()); turn++) {
      const wave = await waveLabel.textContent() ?? '';
      const match = wave.match(/波次 (\d+)\/20/);
      if (match) reached.add(Number(match[1]));
      assert.ok(!(await defeat.isVisible()), `第 1 关战败，已观察到波次 ${[...reached].join('、')}`);
      if (await bossIntro.isVisible()) {
        if (!facedBoss) {
          facedBoss = true;
          const intro = await bossIntro.textContent() ?? '';
          assert.ok(intro.includes('卫懿公'), 'Boss 过场应显示本关 Boss 名');
          assert.ok(intro.includes('春秋·卫'), 'Boss 过场应显示朝代');
          assert.ok(intro.includes('一档'), 'Boss 过场应显示档次');
          assert.ok(intro.includes('玩物丧志'), 'Boss 过场应显示 Boss 专属成语');
        }
        // 迎战按钮只是「跳过过场」的提前入口：Boss 登场过场仅 2 秒即自动迎战（
        // balance.boss.entranceSec=2，BattleCore bossIntro introLeft 到点 spawnBoss），
        // 且过场倒计时随真实时间推进——测试装配的虚拟时钟（clock.install）本身跟随
        // 真实时间自走，并不冻结它。高负载下上面四项过场文本断言与点击动作性检查可能
        // 耗尽 2 秒窗口，遮罩随状态切换整体移除，无条件 click 会等满 30 秒超时假败
        // （BUG-20261218-003：fulltest-2026-12-18T02-03-09-459Z 本用例实跑记录，
        // 与 BUG-20261217-002「过场点迎战交互的页面点击窗口不可依赖」口径一致）。
        // 有限时长容错点击：错过窗口即由自动迎战接管，Boss 战照常推进，
        // 胜利/波次/过场观察断言集合不变。
        await bossIntro
          .getByRole('button', { name: '迎战 ▷' })
          .click({ timeout: 1500 })
          .catch(() => {});
      } else if (await issue.isVisible()) {
        await issue.click();
      } else {
        await f_deployAll(page, level);
        if (!(await page.locator('.hcard').count())) {
          await f_spellAny(page, candidates, used);
          await f_deployAll(page, level);
        }
        if (await fight.isVisible() && await fight.isEnabled()) await fight.click();
        if (!doubled && await speed.isVisible()) {
          await speed.click();
          doubled = true;
        }
      }
      for (let frame = 0; frame < 18; frame++) await page.clock.fastForward(100);
    }
    assert.ok(await victory.isVisible(), `第 1 关未在推进预算内通关，最后波次 ${Math.max(0, ...reached)}`);
    assert.ok(reached.has(1) && reached.has(20) && facedBoss, '第 1 关应从第 1 波打到第 20 波并迎战 Boss');
    assert.equal(await page.locator('#wave-ticks .on').count(), 20, '结算时应点亮全部 20 个波次刻度');
    // 结算：星级 / 用时 / 成语回顾 / 击退叙事
    const result = page.locator('[aria-label="本局结算"]');
    assert.match((await result.locator('.stars').textContent()) ?? '', /★/, '胜利结算应显示星级');
    assert.match((await result.locator('.res-stats').first().textContent()) ?? '', /\d+:\d{2}/, '结算应显示用时');
    assert.ok(await result.locator('.idiom-chip', { hasText: '桃园结义' }).first().isVisible(), '结算应回顾拼出的成语');
    assert.match((await result.locator('.narr').textContent()) ?? '', /击退了「卫懿公」/, '结算叙事应确认 Boss 已击退');
    assert.equal(await result.getByRole('button', { name: /看广告继续/ }).count(), 0, '胜利结算不应有复活入口');
    assert.equal((await f_readSave(page))?.version, 2, '存档版本应为 v2');
    // 返回战卷：解锁第 2 关、体力口径正确
    await result.getByRole('button', { name: '返回战卷' }).click();
    await page.clock.runFor(20);
    const home = page.locator('.scene-home');
    await home.getByRole('button', { name: /开始守关/ }).waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await home.getByRole('button', { name: '第1关，已通关', exact: true }).count(), 1, '第 1 关应标记已通关');
    assert.equal(await home.getByRole('button', { name: '第2关，可挑战', exact: true }).count(), 1, '通关后应解锁第 2 关');
    assert.ok((await page.locator('.stamina').textContent())?.includes('18'), '通关无体力返还时应为 20−2=18');
    // 存档重读一致：解锁进度、图鉴收录与最佳记录都已持久化
    const save = await f_readSave(page);
    assert.equal(save?.maxUnlockedLevel, 2, '通关进度应持久化到第 2 关');
    assert.equal(save?.stats.totalWins, 1, '总胜场应记 1');
    assert.ok((save?.codex.idioms.length ?? 0) >= 2, '拼出的成语应进图鉴');
    assert.ok(save?.codex.generals.includes('G_GUANYU'), '召唤的武将应进名将册');
    assert.ok(save?.codex.bosses.includes(1), '击退的 Boss 应进警世录');
    const best = save?.bestRecord['1'];
    assert.ok(best && best.stars >= 1 && best.stars <= 3, '最佳记录应带 1–3 星');
    // 连进两关扣两次体力：进入第 2 关后存档体力再扣一次
    await home.getByRole('button', { name: '第2关，可挑战', exact: true }).click();
    await page.clock.runFor(20);
    assert.ok(await page.getByText(/Boss 晋灵公/).isVisible(), '选关面板应显示第 2 关 Boss');
    await page.getByRole('button', { name: /开始守关/ }).click();
    await page.clock.runFor(20);
    assert.equal(await page.locator('.hud .lv').textContent(), '第2关', '应进入第 2 关');
    assert.equal((await f_readSave(page))?.stamina, 16, '连进两关应预扣两次体力（18−2=16）');
    await page.locator('[aria-label="暂停战局"]').click();
    const pauseModal = page.locator('[aria-label="战局已暂停"]');
    await pauseModal.waitFor({ state: 'visible', timeout: 3000 });
    await pauseModal.getByRole('button', { name: '退出本关' }).click();
    const exitModal = page.locator('[aria-label="退出确认"]');
    await exitModal.waitFor({ state: 'visible', timeout: 3000 });
    await exitModal.getByRole('button', { name: '确认退出' }).click();
    await page.clock.runFor(20);
    assert.ok((await page.locator('.stamina').textContent())?.includes('16'), '退出第 2 关不返还体力（V2.4.2），应保持 16');
    // 图鉴：警世录 30 卡按档分组、未解锁灰显，名将册同理，页签切换与返回
    await home.getByRole('button', { name: /警世录/ }).click();
    await page.clock.runFor(20);
    const codex = page.locator('.scene-codex');
    assert.ok(await codex.getByText('警世录', { exact: true }).first().isVisible(), '应进入警世录');
    assert.match((await codex.locator('.count').textContent()) ?? '', /^1\/30$/, '警世录应显示 1/30');
    for (const tier of ['一档 · 昏庸', '二档 · 奸佞', '三档 · 专权', '四档 · 祸国', '五档 · 遗臭']) {
      assert.ok(await codex.getByText(tier, { exact: true }).isVisible(), `应按档分组展示：${tier}`);
    }
    assert.equal(await codex.locator('.ccard', { hasText: '卫懿公' }).count(), 1, '已击退 Boss 卡应解锁');
    // 未解锁卡不渲染真名（显示「？」），按卡面编号定位：晋灵公是第 2 关 Boss（卡号 02）
    const lockedCard = codex.locator('.ccard.lock', { hasText: '02' });
    assert.equal(await lockedCard.count(), 1, '未解锁 Boss 卡（第 2 关晋灵公）应灰显');
    assert.ok(await lockedCard.getByText('？').first().isVisible(), '未解锁卡名应隐藏为？');
    await codex.getByRole('button', { name: '名将册' }).click();
    await page.clock.runFor(20);
    const knownGenerals = save?.codex.generals.length ?? 0;
    assert.match((await codex.locator('.count').textContent()) ?? '', new RegExp(`^${knownGenerals}/${generals.length}$`), '名将册应显示已结识武将数');
    assert.equal(await codex.locator('.ccard', { hasText: '关羽' }).count(), 1, '召唤过的武将卡应解锁');
    assert.equal(await codex.locator('.ccard.lock').count(), generals.length - knownGenerals, '未结识武将卡应全部灰显');
    assert.ok(await codex.locator('.ccard.lock').first().getByText('？').isVisible(), '未解锁卡名应隐藏为？');
    await codex.getByRole('button', { name: '警世录' }).first().click();
    await page.clock.runFor(20);
    await codex.getByRole('button', { name: '返回' }).click();
    await page.clock.runFor(20);
    await home.getByRole('button', { name: /开始守关/ }).waitFor({ state: 'visible', timeout: 5000 });
    // 家长模式：开关持久化并再次打开仍为开启
    await page.locator('[data-action="settings"]').click();
    const parentRow = page.locator('[data-action="setting:parentMode"]');
    await parentRow.waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await parentRow.getAttribute('aria-checked'), 'false', '家长模式默认关闭');
    await parentRow.click();
    await page.clock.runFor(20);
    assert.equal(await parentRow.getAttribute('aria-checked'), 'true', '家长模式应开启');
    assert.equal((await f_readSave(page))?.settings.parentMode, true, '家长模式应写入存档');
    await page.getByRole('button', { name: '收起设置' }).click();
    await page.clock.runFor(20);
    await page.locator('[data-action="settings"]').click();
    await parentRow.waitFor({ state: 'visible', timeout: 3000 });
    assert.equal(await parentRow.getAttribute('aria-checked'), 'true', '重新打开设置家长模式应保持开启');
  } finally {
    await browser.t_close();
  }
});
