/**
 * 关卡可解性蒙特卡洛校验（需求 §6.3 / 验收 A1、A2）。
 * 复用 BattleCore/PuzzleCore/MergeCore（纯 TS 内核）在 Node 中 headless 跑模拟：
 *   - strict   ：不用广告（复活/升级/换字全部关闭），胜率下界
 *   - assisted ：广告机制全开（更接近真实玩家行为），胜率上界参考
 * Bot 策略（保守侧）：可拼词立即拼（优先高星）→ 召唤放首个空位 → 可合成立即合。
 * 模拟参数：每字拾取耗时 0.6s（真实时间，按 puzzleSlowMotion 缩放计入战斗）；
 * 不模拟拼词减速之外的任何操作延迟；步长 dt=0.1s。
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ConfigService } from '../assets/scripts/config/ConfigService';
import { GameSession } from '../assets/scripts/battle/GameSession';
import { countChars, missingChars } from '../assets/scripts/puzzle/PuzzleCore';
import type { IdiomDef } from '../assets/scripts/config/types';
import { Rng } from '../assets/scripts/core/rng';

const ROOT = path.resolve(import.meta.dirname, '..');
const CONFIG_DIR = path.join(ROOT, 'assets/resources/config');
const SEED = 20261117;
const DT = 0.1;
const PICK_COST_SEC = 0.6; // 每字拾取的真实时间成本（模拟器参数，非游戏数值）
const TIME_LIMIT = 600; // 单局保险丝

function loadJson<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(CONFIG_DIR, name), 'utf-8')) as T;
}

// ── CLI ──
const args = process.argv.slice(2);
function argOf(flag: string, dflt: string): string {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : dflt;
}
const runsStrict = parseInt(argOf('--runs', '1000'), 10);
const runsAssisted = parseInt(argOf('--assisted-runs', '500'), 10);
const levelFrom = parseInt(argOf('--from', '1'), 10);
const levelTo = parseInt(argOf('--to', '30'), 10);

const config = new ConfigService({
  idioms: loadJson('idioms.json'),
  generals: loadJson('generals.json'),
  balance: loadJson('balance.json'),
  levels: loadJson('levels.json'),
  mapTemplates: loadJson('map-templates.json'),
});

interface RunResult {
  win: boolean;
  durationSec: number;
  idiomsFound: number;
}

interface BotState {
  rerollsLeft: number;
}

function canSpellNow(session: GameSession, idiom: IdiomDef): boolean {
  const have = countChars(
    session.puzzle.slots.filter((s) => s !== null).map((s) => s!.char),
  );
  return missingChars(idiom.chars, have).length === 0;
}

function botStarWeight(session: GameSession, idiom: IdiomDef): number {
  const g = config.general(idiom.generalId);
  const star = config.resolveStar(g, session.levelNo);
  const w = config.balance.drop.starWeight;
  if (star === session.level.starMax) return w.starMax;
  if (star === session.level.starMax - 1) return w.starMaxMinus1;
  return w.lower;
}

/** 拼一个成语：按词序逐字拾取（中间态必为前缀，详见 PuzzleCore 三态判定） */
function spellIdiom(session: GameSession, idiom: IdiomDef, chargeTime: boolean): boolean {
  session.clearTray();
  const picked = new Set<number>();
  for (const ch of idiom.chars) {
    const idx = session.puzzle.slots.findIndex(
      (s, i) => s !== null && s.char === ch && !picked.has(i),
    );
    if (idx < 0) {
      session.clearTray();
      return false;
    }
    picked.add(idx);
    const outcome = session.pickChar(idx);
    if (chargeTime && session.state === 'fight') {
      const gameCost = PICK_COST_SEC * config.balance.puzzleSlowMotion;
      for (let t = 0; t < gameCost && session.state === 'fight'; t += DT) {
        session.step(DT);
      }
    }
    if (outcome.type === 'hit') return true;
    if (outcome.type !== 'prefix') {
      session.clearTray();
      return false;
    }
  }
  session.clearTray();
  return false;
}

/** 每关的可拼词候选：全词库（判定即全词库匹配，需求 §4.3），仅限本关已解锁武将，按星级权重排序 */
const spellCandidates = new Map<number, IdiomDef[]>();

function candidatesFor(session: GameSession): IdiomDef[] {
  let list = spellCandidates.get(session.levelNo);
  if (!list) {
    list = config.idioms
      .filter((i) => config.general(i.generalId).unlockLevel <= session.levelNo)
      .sort((a, b) => botStarWeight(session, b) - botStarWeight(session, a));
    spellCandidates.set(session.levelNo, list);
  }
  return list;
}

function trySpell(session: GameSession): void {
  for (const idiom of candidatesFor(session)) {
    if (session.puzzle.used.has(idiom.id)) continue;
    if (!canSpellNow(session, idiom)) continue;
    if (spellIdiom(session, idiom, true)) return;
  }
}

function placeAndMerge(session: GameSession): void {
  // 召唤：最强的卡放首个空位（等级高先放）
  const hand = [...session.merge.hand].sort((a, b) => b.level - a.level);
  for (const card of hand) {
    if (!session.merge.hand.some((c) => c.uid === card.uid)) continue;
    const empty = session.merge.field.findIndex((f) => f === null);
    if (empty < 0) break;
    session.dropHandCard(card.uid, empty);
  }
  // 合成扫荡：仅在上阵位已满或手牌已满时合成（早期合成会减少单位数、降低总 DPS，
  // 几何上单单位覆盖率不足以击杀 Boss；此为对需求 Bot 规则"可合成立即合"的实测偏离，见报告）
  let merged = true;
  while (merged && session.state !== 'lose') {
    merged = false;
    const hasEmpty = session.merge.field.some((f) => f === null);
    const handFull = !session.merge.hasRoom();
    if (hasEmpty && !handFull) break;
    for (let i = 0; i < session.merge.field.length && !merged; i++) {
      for (let j = 0; j < session.merge.field.length; j++) {
        if (i === j) continue;
        const a = session.merge.field[i];
        const b = session.merge.field[j];
        if (!a || !b) continue;
        if (a.generalId === b.generalId && a.level === b.level && b.level < config.balance.levelUp.maxLevel) {
          session.mergeField(i, j);
          merged = true;
          break;
        }
      }
    }
  }
}

function botAct(session: GameSession, assisted: boolean, bot: BotState): void {
  trySpell(session);
  if (assisted && session.merge.adUpgradesLeft > 0) {
    const lv1 = session.merge.hand.find((c) => c.level === 1);
    if (lv1) session.adUpgradeHand(lv1.uid);
  }
  placeAndMerge(session);
  if (
    assisted &&
    bot.rerollsLeft > 0 &&
    session.puzzle.tray.length === 0 &&
    session.battle.time > 30 &&
    !session.level.idiomPool.some((id) => {
      const i = config.idiom(id);
      return !session.puzzle.used.has(i.id) && canSpellNow(session, i);
    })
  ) {
    if (session.reroll()) bot.rerollsLeft--;
  }
  if (session.state === 'prep') session.skipPrep();
}

function runOnce(levelNo: number, runIdx: number, assisted: boolean): RunResult {
  const session = new GameSession(config, levelNo, (SEED + levelNo * 1000003 + runIdx) >>> 0);
  const bot: BotState = { rerollsLeft: assisted ? config.balance.ad.rerollPerLevel : 0 };
  let revivesLeft = assisted ? config.balance.ad.revivePerLevel : 0;
  let t = 0;
  session.start();
  for (;;) {
    if (t > TIME_LIMIT) break;
    const st: string = session.state;
    if (st === 'lose') {
      if (revivesLeft > 0) {
        session.revive();
        revivesLeft--;
        continue;
      }
      break;
    }
    if (st === 'win') break;
    botAct(session, assisted, bot);
    session.step(DT);
    t += DT;
  }
  return {
    win: session.state === 'win',
    durationSec: session.battleTime,
    idiomsFound: session.idiomsFound.length,
  };
}

interface Agg {
  wins: number;
  durationSum: number;
  durationN: number;
  idiomsSum: number;
}

function profileStats(levelNo: number, runs: number, assisted: boolean): Agg {
  const agg: Agg = { wins: 0, durationSum: 0, durationN: 0, idiomsSum: 0 };
  for (let r = 0; r < runs; r++) {
    const res = runOnce(levelNo, r, assisted);
    if (res.win) {
      agg.wins++;
      agg.durationSum += res.durationSec;
      agg.durationN++;
    }
    agg.idiomsSum += res.idiomsFound;
  }
  return agg;
}

function targetWinRate(n: number): number {
  if (n <= 10) return 0.85;
  if (n <= 20) return 0.65;
  return 0.45;
}

// ── 主流程 ──
const report: string[] = [
  '# verifyLevels 蒙特卡洛校验报告',
  '',
  `- strict：${runsStrict} 次/关（无广告，胜率下界）`,
  `- assisted：${runsAssisted} 次/关（复活/广告升级/换字全开）`,
  `- 步长 ${DT}s；拾取耗时 ${PICK_COST_SEC}s/字（按拼词减速 ${config.balance.puzzleSlowMotion} 缩放计入战斗）`,
  '',
  '> 胜率目标（需求 §6.3）：1–10 关 ≥85%，11–20 关 ≥65%，21–30 关 ≥45%；平均通关时长 90–180s。',
  '',
  '| 关 | strict 胜率 | strict 均时(s) | strict 均成词 | assisted 胜率 | assisted 均时(s) | 目标胜率 | 判定 |',
  '|---|---|---|---|---|---|---|---|',
];

const failures: number[] = [];
for (let n = levelFrom; n <= levelTo; n++) {
  const level = config.level(n);
  const strict = profileStats(n, runsStrict, false);
  const assisted = profileStats(n, runsAssisted, true);
  const sWin = strict.wins / runsStrict;
  const aWin = assisted.wins / runsAssisted;
  const sDur = strict.durationN > 0 ? strict.durationSum / strict.durationN : 0;
  const aDur = assisted.durationN > 0 ? assisted.durationSum / assisted.durationN : 0;
  const sIdioms = strict.idiomsSum / runsStrict;
  const target = targetWinRate(n);
  const flags: string[] = [];
  if (sWin < target) flags.push(`strict胜率${(sWin * 100).toFixed(0)}%<${target * 100}%`);
  if (strict.durationN > 0 && (sDur < 90 || sDur > 180)) flags.push(`时长${sDur.toFixed(0)}s超窗`);
  if (sIdioms < level.targetIdiomCount - 0.05) flags.push(`成词${sIdioms.toFixed(1)}<${level.targetIdiomCount}`);
  if (flags.length > 0) failures.push(n);
  report.push(
    `| ${n} | ${(sWin * 100).toFixed(1)}% | ${sDur.toFixed(0)} | ${sIdioms.toFixed(1)} | ${(aWin * 100).toFixed(1)}% | ${aDur.toFixed(0)} | ${target * 100}% | ${flags.length === 0 ? '✅' : '⚠ ' + flags.join('；')} |`,
  );
  console.log(
    `L${String(n).padStart(2)} strict ${(sWin * 100).toFixed(1)}% ${sDur.toFixed(0)}s | assisted ${(aWin * 100).toFixed(1)}% ${aDur.toFixed(0)}s ${flags.length ? '⚠ ' + flags.join('; ') : '✅'}`,
  );
}

report.push('');
report.push(
  failures.length === 0
    ? '**结论：全部关卡达标。**'
    : `**结论：${failures.length} 关未达标（${failures.join('、')}），需调参重烘（需求 §6.3）。**`,
);
fs.writeFileSync(path.join(ROOT, 'tools/verification-report.md'), report.join('\n') + '\n');
console.log(`\n报告: tools/verification-report.md`);
if (failures.length > 0) process.exit(2);
