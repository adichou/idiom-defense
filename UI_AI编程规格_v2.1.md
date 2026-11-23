# 成语塔防 V2.0 · UI 编程规格（AI 直接投喂版）

> 版本 2.2.0 · 2026-11-19 · 配套机器可读 Token：`config/ui-tokens.json`（version 2.2.0）
> 用途：本文件可直接投喂给 AI 编程工具生成界面代码。所有数值为**设计分辨率 750×1334**下的 px。
> **V2.2 变更**：战场 620→642、手牌 7可见→8全可见且可拖动合成、新增路径终点统帅军营基地（❤8）、英雄上阵后锁定不可移动、合成落位二选一、字块溢出改为随机丢弃上批 2 字、配色丰富化（`color.accent`）。

---

## 0. 给编程 AI 的总指令（复制即可用）

```
你要为一个微信小游戏《成语塔防 V2.0》实现 UI 层，使用 Cocos Creator 3.8 + TypeScript。
严格遵循以下约束，不得自行发挥数值：

1. 设计分辨率 750×1334，安全区 top=68 bottom=52 horizontal=24。
   运行时按 `scale = 屏幕宽 / 750` 等比缩放，UI 坐标系恒为 750×1334。
   战场区高 642（HUD 84 / 战场 642 / 手牌 104 / 拼词 64 / 字块 320）。战场终点绘制统帅军营基地（❤8）。
2. 所有颜色、字号、间距、圆角、阴影、动效时长必须读取 config/ui-tokens.json，
   禁止在代码中硬编码色值或尺寸；新增装饰色一律取 color.accent。
3. 所有可点击节点的热区 ≥88×88 设计px（视觉可更小，用透明节点外扩命中区）。
4. 正文对比度 ≥4.5:1，大字 ≥3:1，按 ui-tokens.json 的 a11y.verifiedPairs 取值。
5. 只实现本文件列出的 5 个界面与第 6 节组件；状态机按第 7 节；
   不得新增需求文档 V2.0 之外的玩法。
6. 每个组件导出 props 接口、state 枚举、事件回调，见第 6 节。
7. 完成后运行第 9 节验收清单，逐条自检并输出通过/未通过。
```

---

## 1. 技术约定

| 项 | 值 |
|---|---|
| 引擎 | Cocos Creator 3.8 + TypeScript |
| 设计分辨率 | 750 × 1334（竖屏） |
| 缩放策略 | `scale = viewWidth / 750`，UI 节点坐标恒用设计 px |
| 字体 | 正文 PingFang SC；成语/武将名/Boss 名用楷体（STKaiti/KaiTi） |
| 资源命名 | `ui_<模块>_<元素>_<状态>`，如 `ui_tile_normal.png` |
| 组件目录 | `assets/scripts/ui/components/` |
| Token 加载 | 构建期把 `ui-tokens.json` 转为 `Tokens.ts` 常量，运行时只读 |

---

## 2. 色彩系统（来源 ui-tokens.json）

```ts
// 由 config/ui-tokens.json 自动生成，禁止手改
export const C = {
  red:'#C8322B', redDark:'#A82620', blue:'#2C4A6E', blueLight:'#3D6291',
  gold:'#C9A227', goldBright:'#E0BE55', green:'#2F7047', greenBright:'#3E8E5A',
  cream:'#F5EFE0', paper:'#FFFCF2', field:'#EFE7CE', hand:'#E7DCC0',
  tileArea:'#EDE4CB', road:'#E6DCC0', roadEdge:'#CBBE9A',
  ink:'#2B2B2B', muted:'#635C48', onRed:'#FFFFFF', onBlue:'#FFFFFF',
  onGold:'#3A2C00', hp:'#FF8A80',
  tier:['#9DB4C4','#6FA98A','#D0A93E','#D0752E','#C8322B'],
  // v2.2 装饰丰富化（仅图形，不承载正文）
  sky:'#8FB8D8', meadow:'#A8C68A', earth:'#B08E5E',
  plum:'#7A5C8C', coral:'#E08A6B', lily:'#F0D98C',
  campCanvas:'#C9B08A', campWood:'#7A5C3A', campShadow:'#9C875F'
} as const;
```

**对比度校验（实测，WCAG 2.1）**

| 前景 / 背景 | 比值 | 结论 |
|---|---|---|
| 墨色 / 米黄 | 12.34 | AAA ✅ |
| muted / 米黄 | 5.80 | AA ✅ |
| muted / 字块槽底 | 5.25 | AA ✅ |
| muted / 手牌底 | 4.88 | AA ✅ |
| 白 / 朱红 | 5.32 | AA ✅ |
| 白 / 黛蓝 | 9.08 | AAA ✅ |
| 亮金 / 黛蓝 | 5.05 | AA ✅ |
| 绿 / 米黄 | 5.19 | AA ✅ |

> 已弃用：原 muted `#8C8571`（米黄底仅 3.21、字块槽底 2.90，不达标）；原绿 `#3E8E5A`（米黄底 3.51，小字不达标）。

---

## 3. 字号阶梯（设计 px）

| Token | 值 | 用途 |
|---|---|---|
| xs | 20 | 角标 Lv、序号 |
| sm | 24 | 辅助说明 |
| md | 28 | 正文基准 |
| lg | 32 | 强调正文 |
| xl | 40 | 小标题 |
| 2xl | 48 | 面板标题 |
| 3xl | 60 | Boss 名 |
| tile | 92 | 字块汉字（文档指定预览 46px ×2） |

> 禁止使用小于 20px 的字号。原稿 8/9px 预览（=16/18 设计px）过小，已废弃。

---

## 4. 布局坐标（设计 px，五个分区）

```
安全内容区：x ∈ [24, 726]（宽 702），y ∈ [68, 1282]（高 1214）

┌──────────────────────────┐ y=68
│ HUD            h=84      │ 关卡 / 波次条 / 生命 / 暂停 / 倍速
├──────────────────────────┤ y=152
│                          │
│ 战场区         h=642      │ S形道路 + 6–10 随机格位 + 怪物 + 弹道
│                (+21%)    │ + 花草/军营/栅栏/溪流装饰（pointer-events=none）
│                          │ + 路径终点统帅军营基地（160×100，顶上❤8）
├──────────────────────────┤ y=794
│ 手牌区         h=104      │ 84×92 卡牌，8 张全可见，可拖动上阵/合成
├──────────────────────────┤ y=898
│ 拼词槽         h=64       │ 3–8 格自适应，格 88×72，命中区外扩 88×88
├──────────────────────────┤ y=962
│ 字块槽         h=320      │ 3×6=18 格，格 104×96，gapX10/gapY8/padY7
└──────────────────────────┘ y=1282
```

**字块槽排布校验**：`6×104 + 5×10 + 2×12 = 698 ≤ 702` ✅；`3×96 + 2×8 + 2×7 = 318 ≤ 320` ✅
**手牌排布校验**：`8×84 + 7×4 = 700 ≤ 702` ✅（视觉 84 宽 < 88，需透明节点外扩至 88×88）
**热区校验**：字块 104×96 ≥88 ✅；手牌卡 84×92 视觉宽不足，必须外扩至 88×88 ⚠️；拼词格视觉 88×72，需外扩至 88×88 ⚠️
**代际视觉**：当前代 `solid` 边框；上一代 `dashed` 边框 + 右上「旧」角标（字块越大越需区分，防止玩家把过期字误当新字）。
**装饰元素**：z=5（低于路径 10、格位 20），`pointer-events=none`，不得压暗路面；颜色取 `color.accent`（v2.2 丰富化：远山/草地/花/溪流/军营）。
**我方基地**：路径终点统帅军营，z=28，160×100，顶上 ❤8 徽章（lg 32px / `C.hp`），与 HUD ❤ 同步、受击闪红、归零倒旗；`pointer-events=none`。

---

## 5. 五个界面清单

| # | 界面 ID | 说明 | 关键元素 |
|---|---|---|---|
| 1 | `BattleScreen` | 主战斗 | HUD、战场、手牌、拼词槽、字块槽 |
| 2 | `IssuePanel` | 发字面板（第4/8/12/16/20波） | 10字网格、继续、换一批(2/2) |
| 3 | `BossEntrance` | Boss 登场（20波后） | 剪影、档次、史实、成语名 |
| 4 | `CodexScreen` | 警世录图鉴 | 名将册/警世录 tab、30卡五档分组 |
| 5 | `ResultScreen` | 结算（胜/败共用） | 星级、统计、成语回顾、叙事文案 |

> 数据真实性：界面出现的成语、武将名、Boss 名一律读 `config/idioms.json`、`config/generals.json`、`config/bosses.json`，禁止硬编码。图鉴 30 卡与 bosses.json 已校验零偏差。

---

## 6. 组件 API（可直接映射到代码）

```ts
// 6.1 HUD
interface HudBarProps {
  level: number;            // 1..30
  wave: number;             // 0..20
  baseHp: number;           // 当前 0..8
  speed: 1 | 2;
  onPause: () => void;
  onSpeed: (s: 1 | 2) => void;
}
// 波次条：20 刻度，每 4 个一组用 2px 分隔线；已达刻度=gold，未达=rgba(255,255,255,.25)

// 6.2 战场格位（V2.2：已占用格位锁定，不可换位）
type SlotState = 'empty' | 'validTarget' | 'occupied' | 'mergeTarget' | 'mergeChoice';
interface GridSlotProps {
  id: string;
  x: number; y: number;     // 来自 levels[n].gridSlots
  state: SlotState;
  hero?: HeroData;
  onDrop: (from: HeroData, slotId: string) => void;
  onPickPosition?: (slotId: string) => void;  // 合成落位二选一：点选本格作为 Lv+1 落位
}
// mergeTarget 用 goldBreath 动画；validTarget 用高亮描边
// mergeChoice：合成确认态，两个原位置同时显示金色呼吸圆环，玩家点选其一
// 已 occupied 的格位禁止被拖走（lockOnPlace=true），只能作为合成目标

// 6.2b 我方基地（V2.2 新增）
interface BaseCampProps {
  hp: number;                // 0..8，与 HudBarProps.baseHp 同源
  maxHp: number;             // 8
  x: number; y: number;      // layout.base.anchorRelativeToField 换算
  state: 'normal' | 'hit' | 'destroyed';
}
// 造型：主帅大帐+中军帅旗("帅")+两侧小帐+栅栏+点将台，色取 C.campCanvas/campWood/campShadow
// 徽章：`❤${hp}` 放在军营正上方，font.size.lg(32)，color C.hp，badgeBg rgba(44,74,110,.9)
// hit 态：数字闪红 + 军营震动 0.2s；destroyed：帅旗倒下；pointer-events=none

// 6.3 武将卡
type HeroState = 'idle' | 'attacking' | 'merging' | 'locked' | 'dragging';
interface HeroCardProps {
  generalId: string; name: string; level: 1 | 2 | 3;
  star: 2 | 3 | 4 | 5; attackType: 'charge' | 'spell';
  state: HeroState;
  placed: boolean;          // true=已在格位上，锁定不可拖动换位（V2.2）
  onDragStart?: () => void; // 仅 placed=false 的手牌卡可拖起
}
// 描边色取 star：2★灰蓝 3★绿 4★金 5★朱红；Lv 角标 xs 字号
// placed=true 时禁用 move 手势，仅允许被其它卡拖到身上触发合成

// 6.3b 合成落位选择器（V2.2 新增）
interface MergePositionPickerProps {
  sourceId: string;          // 被拖起的卡/格位 id
  targetId: string;          // 落点卡/格位 id
  sourceLabel: string;       // "关羽 Lv1"
  targetLabel: string;
  defaultPick: 'source' | 'target';  // 默认 target
  onPick: (pick: 'source' | 'target') => void;
}
// 两个原位置显示金色呼吸圆环（800ms ease-in-out infinite alternate）
// 300ms bounce 弹出小气泡：{sourceLabel} / {targetLabel} 两个按钮
// 手牌→场上 或 手牌→手牌：source 无位置，直接落 target，不弹选择器

// 6.4 字块
type TileState = 'idle' | 'selected' | 'dead' | 'flying' | 'consumed';
interface TileProps {
  char: string; state: TileState;
  onTap: () => void;        // 点击飞入拼词槽 150ms
  onLongPress: () => void;  // 长按 600ms → 弃置确认气泡（无消耗）
}
// dead 态：opacity .4 + 红"废"角标；由"无法参与任何成语"判定驱动

// 6.5 拼词槽
interface PuzzleTrayProps {
  chars: string[];          // 长度 3..8
  onCharTap: (index: number) => void;  // 点击退回字块槽
}
// 每加一字立即全库比对；命中即提交并弹释义卡 800ms；未命中退回+提示"再接再厉"

// 6.6 发字面板
interface IssuePanelProps {
  chars: string[];          // 恰好 10 个
  rerollLeft: number;       // 0..2
  countdownSec: number;     // 8
  onContinue: () => void;
  onReroll: () => void;
}
// 半透明遮罩 rgba(20,20,20,.45) 不阻断观察战场；rerollLeft=0 按钮置灰"本关已用完"

// 6.7 Boss 登场
interface BossEntranceProps {
  bossId: string; name: string; dynasty: string; tier: 1|2|3|4|5;
  idiom: string; fact: string; art: string;
  onFinish: () => void;     // 2000ms 后结束
}
// 遮罩 rgba(10,10,10,.62)；剪影从中央放大→缩至路径起点；档次色取 C.tier[tier-1]

// 6.8 图鉴卡
interface CodexCardProps {
  index: number;            // 1..30
  name: string; idiom: string; dynasty: string;
  unlocked: boolean;
  tier: 1|2|3|4|5;
}
// 未解锁：opacity .42 + grayscale(1) + 名"？" + 成语"未解锁"；上边框取档次色

// 6.9 批次状态条 + 字块代际（本版新增，2026-11-19 改为两代滚存）
interface TileData {
  char: string;
  generation: number;     // 代际号；发字/换字时 +=1
  isCurrent: boolean;     // generation === currentGeneration → 实线边框
  isPrevious: boolean;    // generation === current-1 → 虚线边框 + "旧"角标
  isDead: boolean;        // 无法参与任何成语 → 灰显"废"
}
interface BatchBadgeProps {
  batchIndex: number;       // 1..6（含开局）
  currentRemain: number;    // 本批剩余字数 0..10
  previousRemain: number;   // 上批残留字数 0..10（本批发字时保留）
  onRecycleDone: () => void;
}
// 文案：`第 ${batchIndex} 批 · 本批 ${currentRemain} + 上批 ${previousRemain}`
// 上批字带"旧"角标；发 T+2 批时旧字 240ms 淡出 + 飘字"第 T 批剩余 N 字已过期回收"
```

**批次滚存规则（对应 token `layout.batch`）**

| 项 | 值 |
|---|---|
| 每批字数 | 10 |
| 存活窗口 | **2 代**：T 批在 T、T+1 可用；发 T+2 时清除 T 残留 |
| 回收判定 | 发字时清除 `generation <= current - 2` 的未使用字块，240ms 淡出 |
| 换字 | **同样推进一代**：替换本批 10 字，上批残留保留；被换掉的字降为"旧"再留一代 |
| 精英掉字 | 保留，标记 `generation = current`，随当前代滚存 |
| 手动弃字 | 保留，仅作批次内微调（无消耗） |
| 跨关继承 | **否**，关卡结束残留字一律清空，`generation` 归零 |
| 溢出保护 | **随机丢弃上一批 2 字**（seed = 关卡 seed + 批号，可复现）；上批不足 2 则全丢，仍超再按废字→最老字补，飘字「字块已满，随机丢弃上批 2 字」 |
| 设计理由 | 每批 10 字拼 1–2 成语后必有余字，让其多一代"与新字二次组合"的机会，减少浪费 |

---

## 7. 状态机

```ts
// 7.1 关卡流程
MENU → BATTLE(wave 1..20) → ISSUE(每4波,暂停8s) → BOSS_ENTRANCE → BOSS_FIGHT → RESULT
// 失败：任意阶段 baseHp<=0 → RESULT(fail)；失败弹窗可复活1次(恢复至4血,Boss血保留)

// 7.2 字块
idle --tap--> selected --入拼词槽--> flying --> consumed(命中)
selected --再点--> idle
idle --长按600ms--> 弃置确认 --> consumed(无消耗)
idle --Boss steal技能--> consumed(被窃取)

// 7.3 合成（V2.2：拖动触发 + 落位二选一 + 上阵锁定）
A(source) + B(target, 同generalId, 同level L, L<3) --拖放到B上--> 弹出落位选择
  --点source位--> 单个 level L+1 落在 source 原位置
  --点target位/默认--> 单个 level L+1 落在 target 原位置
// 禁止跨级；禁止不同武将；金色环形扩散 400ms 6帧；最高 Lv3
// 手牌卡可拖起（placed=false）；场上武将 placed=true 锁定，不可拖走换位，仅作合成目标
// 手牌→场上/手牌→手牌：source 无战场位置，直接落 target，不弹选择器

// 7.3b 基地受击
漏怪 --到达路径终点--> baseHp -= 1 --> BaseCamp.state='hit'(0.2s震动+数字闪红) --> 'normal'
baseHp == 0 --> BaseCamp.state='destroyed'(帅旗倒下) --> RESULT(fail)

// 7.4 按钮通用态
default → hover → pressed → default
default → disabled(置灰,不可点) → default
// 广告按钮：观看中=loading；未看完不生效且机会不消耗
```

---

## 8. 动效规格

| 动效 | 时长 | 缓动 |
|---|---|---|
| 字块飞入拼词槽 | 150ms | standard |
| 命中闪白 | 100ms | standard |
| 拼词成功释义卡 | 800ms | standard |
| 发字面板 pop | 300ms | bounce |
| 合成金环 | 400ms | 6 帧序列 |
| 合成落位选择弹出 | 300ms | bounce |
| 可合成目标呼吸 | 800ms | ease-in-out 无限交替 |
| 基地受击震动 | 200ms | standard |
| Boss 登场 | 2000ms | standard |

---

## 9. 验收清单（逐条自检）

```
[ ] UI 坐标恒为 750×1334，按屏宽/750 缩放，无硬编码屏幕尺寸
[ ] 所有色值/字号/间距来自 ui-tokens.json，代码中零硬编码色值
[ ] 所有可点击热区 ≥88×88（拼词格、手牌卡已外扩）
[ ] 正文字号 ≥20px，字块 92px 楷体
[ ] 8 组对比度全部达标（见第 2 节表）
[ ] 5 个界面齐全，30 图鉴卡与 bosses.json 零偏差
[ ] 字块四态、格位四态、武将三态、按钮通用态全部实现
[ ] 波次条 20 刻度每 4 组分隔；发字恰在 4/8/12/16/20 波
[ ] 换字按钮上限 2 次，用尽置灰"本关已用完"
[ ] 长按 600ms 弃置无消耗；拼错零惩罚
[ ] 合成禁止跨级/跨武将；**拖动触发**；Lv+1 落位在两个原位置中二选一（默认目标位）
[ ] 场上武将上阵后锁定，**不可拖动换位**；仅手牌卡可拖起
[ ] 手牌 8 张全部可见，卡→卡 / 卡→格位可拖动上阵或合成；手牌卡命中区外扩 88×88
[ ] 路径终点绘制统帅军营基地（160×100），顶上 ❤8 与 HUD 同步；受击闪红震动、归零倒旗；pointer-events=none
[ ] 装饰色取 color.accent（sky/meadow/earth/plum/coral/lily），正文色仍守对比度表
[ ] Boss 登场 2000ms 后正常转战斗单位，文案为"击退"非"杀死"
[ ] 真机 750×1334 与 640×1136 两种分辨率下无遮挡、无溢出
[ ] 战场区高 642，装饰元素 pointer-events=none 且不遮挡路径与格位
[ ] 批次两代滚存：T 批在 T/T+1 可用，发 T+2 时清 T 残留（240ms 淡出 + 飘字）；上批字虚线+"旧"角标
[ ] 换字同样推进一代，不误删上批残留；精英掉字标记当前代
[ ] 槽满兜底：**满 18 格时随机丢弃上一批 2 字**（可复现 seed），不足再补废字/最老字，飘字提示；跨关不继承
```

---

## 10. 与需求文档的关系

- 规则来源：`成语塔防_需求文档_v2.0.md` 第 7 章（UI 规范）、第 8 章（美术音频）、4.2.3（格位/合成落位）、4.3（发字/换字/弃字/溢出）、4.4（拼词）、4.5（合成）、4.6（基地视觉）。
- 本文件仅细化 UI 呈现层，不改变任何玩法规则；V2.2 变更均来自需求方 2026-11-19 确认。
- 视觉参考：`成语塔防_V2.0_UI设计稿.html`（注意：该稿为 50% 预览，且含第 11 节评审列出的待修项；以本规格 + token 为准）。
