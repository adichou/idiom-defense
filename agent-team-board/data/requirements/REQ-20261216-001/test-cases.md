# 测试用例 — REQ-20261216-001 迁移游戏行为测试到浏览器 UI 用例

## 用例统计

本轮是测试体系迁移的分析，并在开发交回后完成一次重新分析：修订 SC-11 的收集器口径（解除与 SC-21 的互斥）、新增测试运行时 bin shebang 放行守护红灯（SC-63），迁移对照与场景登记不变。新增可执行用例为结构守护与运行时守护红灯（登记于本文件），浏览器行为用例由开发按下方迁移对照实现并在开发上报时逐例补登记（本文件各规格条目内已标注计划场景）。原 tests/export 共 70 个用例，去向：迁移/合并到浏览器用例 35 个、保留内核与数据守护 34 个、淘汰 1 个（预览层源码断言被真实 UI 点击取代）。现有 tests/ui 两个用例（首页、30 关战役）保持不动并被迁移用例复用。

- 登记红灯：本轮新登记 1 例（SC-63 运行时 bin shebang 放行守护，登记时为真实红灯，开发按修订口径接入 `file:../litenvi-node` 运行时依赖后实测转绿）；另有 3 例为领取时已登记引用（全部位于 `tests/config/package.test.mjs`，引用块逐字保留、不重复要求红灯），其中 SC-11 本轮修订收集器口径后已随开发实现转绿，SC-21、SC-51 已绿。
- 开发登记：开发新增 24 例已全部登记——浏览器行为用例 8 例（SC-22–24 登记 battle 三例、SC-31/32 登记 puzzle 两例、SC-41/42 登记 merge 三例），export 承接用例 16 例（登记于 SC-52）；SC-12 补登记发现配置守护引用，SC-62 以实际运行结果登记。运行时依赖接入（package.json `litenvi-node: file:../litenvi-node` + 锁文件同步）后，全部 ui/bin 用例恢复可运行。
- 用例影响（交回后修订）：SC-11 修订——收集器 `f_TEST_FILE` 纳入 `.test.ts`（原口径只认 .mjs/.cjs/.js，与 SC-21 的 tests/ui 发现项要求数学互斥，修订理由见 SPEC-01）；SC-63 新增——守护测试运行时对 serve-preview bin shebang 的放行（litenvi-node 1.2.0 预存破损的验收标准，红灯）；其余用例、迁移对照与场景登记不变。
- 迁移目标：`tests/ui/battle.test.ts`、`tests/ui/puzzle.test.ts`、`tests/ui/merge.test.ts`（开发创建；ui 分区 ESLint 规则静态把关 idiom-defense serve 启动与首页导航证据）。
- 内核承接：`tests/export/battlecore.test.ts`、`tests/export/mergecore.test.ts`、`tests/export/puzzlecore.test.ts`、`tests/export/controller.test.ts`（开发创建，承接非玩家可观察用例；genLevels / levelCurve / rng 三文件原样保留）。
- 装配：UI 用例复用 `tests/ui/support/preview.ts`（i_startPreview：vite 临时构建 → 虚拟 npm install -g → `idiom-defense serve` → lite-server 端口）与 `tests/ui/support/clock.ts`（i_installClock 统一时钟入口）；本单不新增第三方依赖，不新建开源库引入（litenvi-node 升级至放行 bin TS shebang 的运行时版本，接入方式见 design.md；Playwright 沿用，licenses.md 不适用）。

### 迁移对照（原 70 用例 → 去向）

| 原用例（tests/export/） | 去向 | 说明 |
| --- | --- | --- |
| battle.test.ts › testM1TrackSamplingAndSlots | 保留 battlecore | 轨道 1875px 采样/12px 点距/出口坐标为内核几何，页面不可测 |
| battle.test.ts › testLevel1FullConfigWins | UI battle（与 ui.test.ts › testWinLevel1ViaUiCommands 合并） | 首关通关持久化场景：结算弹窗、解锁第 2 关、图鉴收录、三星、存档重读 |
| battle.test.ts › testLevel1NoDefenseLoses | UI battle | 不设防 → 「再接再厉」失败结算 + 体力返还 |
| battle.test.ts › testBossCampDrainsBaseHp | UI battle | Boss 到终点驻留：HUD ❤ 持续扣减直至失败（与不设防场景合并观察） |
| battle.test.ts › testReviveRestoresBaseAndClearsMonsters | UI battle（与 ui.test.ts 复活广告用例合并） | 失败结算 → 看广告继续 → ❤ 恢复、战斗继续、二次复活无入口 |
| battle.test.ts › testBossSkillsStealHexSummonShield | 拆分：偷字/蛊惑 → UI；召唤/护盾 → 保留 battlecore | 偷字有 toast「偷走了 N 个字块」、蛊惑有 hero-card stunned 类；召唤亲兵与护盾只有画布渲染，DOM 不可观察 |
| battle.test.ts › testSlotOccupancyRejectsDuplicatePlacement | 拆分：同槽拒绝 → UI；越界槽位 → 保留 battlecore | 占用格拒绝有 toast；越界槽位页面无点击目标，属内核契约 |
| battle.test.ts › testIssuePauseFreezesBattleTime | UI battle | 发字面板倒计时走动而波次标签冻结，点「继续」恢复 |
| battle.test.ts › testWavesToRefillFormula | UI battle | 波次副标在 1/4/5/7/8/19/20 波显示「距发字还差 N 波/本波清空后发字」 |
| puzzle.test.ts › testOpeningIssueFillsTenTiles | UI puzzle | 开局批标签「第 1 批 · 本批 10」+ 字块槽 18 格 |
| puzzle.test.ts › testThreeStatePickOutcome | UI puzzle | 成词命中（释义卡 + 手牌 +1）/前缀保留/非法序列退回原槽 |
| puzzle.test.ts › testLongIdiomSummonsLevelTwo | 保留 puzzlecore | 长短语（过五关斩六将）无任何保底关卡，字块随机不可稳定触发 |
| puzzle.test.ts › testComboTriggersRewardSummon | UI puzzle | 连击徽标 ×N → 文思泉涌 toast + 下一张手牌 Lv2 |
| puzzle.test.ts › testTwoGenerationCarryover | UI puzzle | 旧字「上一批」标记、批次标签「上批 N（旧）」、第三批后旧字回收 toast |
| puzzle.test.ts › testOverflowDeterministicBySeed | 保留 puzzlecore | seed 复现断言不可 UI 观察；超容 toast 在批次用例附带观察 |
| puzzle.test.ts › testEliteDropGenerationAndFullTray | 拆分：掉字标记 → UI；满槽作废 → 保留 puzzlecore | 掉字新旧代标记可观察；满槽 eliteDrop 作废为内核分支（超容 toast 另有 UI 观察） |
| puzzle.test.ts › testDiscardReleasesSlotFreely | UI puzzle | 长按弃字气泡：弃置释放槽位、取消保留、空位不可再弃 |
| puzzle.test.ts › testBossStealPrefersDeadTiles | 保留 puzzlecore | 「优先偷废字」为内核选择逻辑，UI 只能观察偷字发生 |
| puzzle.test.ts › testRerollAdvancesGenerationWithGuarantee | UI puzzle | 发字面板「换一批」→ 新批含保底成语字、批次推进一代 |
| puzzle.test.ts › testLevel1SessionCanSpellOpeningIdioms | 承接 campaign.test.ts | 战役用例逐关拼词通关已覆盖开局可拼性 |
| puzzle.test.ts › testDeadTileReplacementSwapsUsedIdiomChars | UI puzzle | 已拼成语的专属字不再出现在新批（读取新批字块文本核对） |
| puzzle.test.ts › testDeadTileReplacementKeepsCharsWhenNoSwap | 保留 puzzlecore | 成语全部拼尽、无字可换的批内保形边界 |
| puzzle.test.ts › testDeadTileReplacementFillsGuaranteeChars | UI puzzle | 批内保底成语缺字自动补齐（C4 的页面落点） |
| puzzle.test.ts › testEliteDropDrawsFromUnusedIdiomChars | 保留 puzzlecore | 需定制字池权重，页面无法构造 |
| merge.test.ts › testHandLimitEightCards | 保留 mergecore | 8 张手牌满需不防守活到第 20 波，页面不可构造 |
| merge.test.ts › testDeployToEmptySlotLocksCard | UI merge | 点选手牌 → 点空格位上阵锁定 |
| merge.test.ts › testHandToFieldMergeNoPicker | UI merge | 手牌拖到同将同级场上位 → 直接升阶、不弹选择器 |
| merge.test.ts › testMergeRejectBranches | UI merge | 拖到异将/异级 → toast「相同武将才能合成/相同等级才能合成」 |
| merge.test.ts › testFieldMergeChoiceFlow | UI merge（并入 ui.test.ts 战场实体一致性） | 场上拖拽 → 落位二选一光环 → 留 A/留 B → 战场实体与阵位一致 |
| merge.test.ts › testFieldMergeDefaultAndCancel | 拆分：默认落 target → UI；取消与挂起重试 → 保留 mergecore | 选择器无取消入口（仅留 A/留 B），cancelMergeChoice/mergePending 页面不可达 |
| merge.test.ts › testHandToHandMergeStaysInSlotB | UI merge | 手牌拖到另一张手牌 → B 格升阶留驻 |
| merge.test.ts › testMaxLevelMergeRejected | UI merge | lv3 无合成目标高亮 + toast「已达到最高等级」 |
| merge.test.ts › testAdUpgradeConstraints | UI merge（并入 ui.test.ts 广告取消/家长模式） | 升级按钮仅 lv1 且剩余次数 >0；看完扣次数；家长模式隐藏并持久化 |
| ui.test.ts › testTutorialBlocksStartBeforeDeploy | UI battle | 引导条文案 + 未上阵时开战按钮禁用 → 拼词上阵后可开战 |
| ui.test.ts › testMeaningCardDurationAndInputBlock | UI puzzle | 释义卡至少展示配置时长，期间点击字块不透传 |
| ui.test.ts › testFieldMergeBattleEntityConsistency | UI merge | 并入场上合成落位二选一（generalsView 与阵位一致改为页面观察） |
| ui.test.ts › testDiscardViaUiReleasesSlot | UI puzzle | 并入长按弃字 |
| ui.test.ts › testPauseAndSuspendFreezeClock | 拆分：暂停弹窗 → UI battle；后台挂起 → 保留 controller | visibilitychange 挂起页面不可真实触发，保留内核用例 |
| ui.test.ts › testRerollAdOnlyDuringIssuePause | UI battle | 非发字期换字 toast 拒绝；发字期放行；看完才扣次数 |
| ui.test.ts › testLeaveRefundsStaminaOnce | UI battle | 退出确认返还一次预扣体力，两次退出不重复返还 |
| ui.test.ts › testMockAdCancelAndParentMode | UI merge / UI battle | 广告中途关闭不发奖；家长模式开关持久化并隐藏广告入口 |
| ui.test.ts › testWinLevel1ViaUiCommands | UI battle（与 battle.test.ts A1 合并） | 见首关通关持久化场景 |
| ui.test.ts › testLoseRefundAndAbandonedReviveAd | UI battle | 失败结算即返还；复活广告取消 → 回结算、不扣次数、放弃不重复返还 |
| ui.test.ts › testRefundOncePerLevelAfterRevive | UI battle | 复活后再败不重复返还 |
| ui.test.ts › testGiveBackAndClearReturnTiles | UI puzzle | 拼词槽单字退回与「清空」全部退回候选区 |
| ui.test.ts › testPreviewActionsWiredToGiveBack | 淘汰 | 预览层 return/clear 源码断言由真实点击用例取代（本表留痕） |
| ui.test.ts › testCodexBossesGroupedAndLocked | UI battle（战斗周边界面组） | 图鉴 30 卡按档分组、未解锁灰显、页签切换、关闭回主页 |
| ui.test.ts › testV1SaveMigration | 保留 controller | v1 存档迁移为 LocalSave 内核行为 |
| ui.test.ts › testOfflineStaminaRecoveryAndClockRollback | 保留 controller | 离线按整周期恢复、时间回拨重置基准 |
| ui.test.ts › testBrokenStorageGracefulFallback | 保留 controller | 存储禁用/损坏兜底 |
| genLevels.test.ts（8 例） | 原样保留 | 生成契约 C1–C8 精确断言 |
| levelCurve.test.ts（7 例） | 原样保留 | 星级查表、升阶曲线、怪物曲线精确数值 |
| rng.test.ts（5 例） | 原样保留 | 确定性随机序列契约 |

### 场景登记

- SCEN-01 玩家点选字块拼出成语 → 释义卡 + 手牌生成（对应：SPEC-03 SC-31）
- SCEN-02 玩家拼错前缀/非法序列 → 字块退回原槽或 toast 提示（对应：SPEC-03 SC-31）
- SCEN-03 玩家长按字块弃置 → 确认气泡 → 释放槽位（对应：SPEC-03 SC-32）
- SCEN-04 玩家拖手牌上阵/合成 → 格位占用、升阶或拒绝 toast（对应：SPEC-04 SC-41）
- SCEN-05 玩家场上拖拽合成 → 落位二选一 → 战场实体一致（对应：SPEC-04 SC-42）
- SCEN-06 玩家经历发字暂停 → 倒计时/换字/继续（对应：SPEC-02 SC-22）
- SCEN-07 Boss 登场过场 → 迎战 → 驻留扣血 → 胜负结算（对应：SPEC-02 SC-21、SC-23）
- SCEN-08 玩家失败 → 复活广告 → 返还与不重复返还（对应：SPEC-02 SC-23）
- SCEN-09 玩家暂停/倍速/退出 → 时钟冻结与体力返还（对应：SPEC-02 SC-22、SC-24）
- SCEN-10 玩家打开图鉴/设置 → 分组、灰显、家长模式持久化（对应：SPEC-02 SC-24）
- SCEN-11 内核精确契约（几何/数值/seed/生成）不由页面验证，保留分区承接（对应：SPEC-05 SC-51）
- SCEN-12 测试体系自身的一致性（发现配置、保留清单、迁移文件就位）由结构守护红灯承接（对应：SPEC-01 SC-11、SC-12）

### 未覆盖范围

- 真机/微信环境、触屏长按与拖拽的手势差异：本轮只覆盖无头 Chromium 的鼠标指针事件，真机验证不在仓库用例范围。
- 画布渲染内容（怪物数量、护盾光环、弹道）：canvas 无 DOM 断言面，对应内核行为由保留分区承接。
- 首页/战役用例之外的视觉回归（截图比对）：项目无既有基线，不新增。
- 性能与耗时阈值：无性能规格，不自造阈值。

## 具体用例

### SPEC-01 测试发现配置与保留入口一致

迁移完成后 npm test 的测试发现配置与磁盘保留入口一致——发现配置引用的每个 tests/ 通配都能命中真实测试文件，tests/ 目录下每个测试文件（含 TS 测试文件 *.test.ts 与 tests/config、tests/bin）都被发现配置覆盖，孤儿入口与失效通配都判定为不一致，根 README 与 docs 的 npm test 运行说明同步为最终保留入口。

本条目的守护用例读取真实清单与真实目录树：`scripts.test` 的 tests/ 发现项逐个转成正则/前缀匹配，与递归收集的磁盘测试文件双向核对（文件必须有发现项、发现项必须命中文件）。交回后修订：首轮登记的收集器只认 .mjs/.cjs/.js 文件，导致 `tests/export/*.test.ts`、`tests/ui/*.test.ts` 任何 .ts 发现项永远判为「失效通配」，与 SC-21 要求的 tests/ui 发现项数学互斥；本轮把收集口径纳入 `.test.ts`，两例不再互斥。开发落点（已由开发完成，本轮在其工作区实测验证）：`scripts.test` 扩为 `tests/export/*.test.ts tests/ui/*.test.ts tests/config/*.test.mjs tests/bin/*.mjs` 口径（允许等效形态，如目录发现），并同步根 README「常用命令」与 docs/调试与协作指南 §1.1 的用途描述与用例数量口径。运行命令：

```bash
node --test --test-name-pattern '^npm test 发现配置覆盖全部测试文件且无失效通配$' tests/config/package.test.mjs
```

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testTestScriptCoversAllTestFiles"
}
```

##### SC-11 发现配置双向覆盖（本轮修订收集器口径，随开发实现转绿）

场景：迁移完成后从真实清单与真实 tests/ 目录核对发现配置一致性。输入：package.json scripts.test 的 tests/ 发现项 + 递归收集的全部 *.test.[cm]js、*.test.ts 与 *-tests.mjs 文件。修订说明：收集器 `f_TEST_FILE` 由 `/(?:\.test\.[cm]?js|-tests\.mjs)$/` 修订为 `/(?:\.test\.[cm]?js|\.test\.ts|-tests\.mjs)$/`（仅测试口径修订，不放宽任何断言）。预期 1：每个测试文件都有发现项（不得有孤儿入口）。预期 2：每个发现项命中真实文件（迁移中删除 tests/export 内文件后若通配未同步即失败）。修订后在开发停放工作区实测：四个清单守护用例全绿。文档同步部分（根 README、docs 运行说明）不在本用例断言面内，由开发按验收条件 5 人工核对。

##### SC-12（开发登记）迁移后全量 npm test 跑通发现配置

场景：开发完成后 `npm test` 按新发现配置运行全量用例（export 保留分区 + ui 全部 + config 守护 + bin 命令测试）并全绿；本 SC 在开发新增/修订用例时由开发者补登记 code-ref-js 引用。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testTestScriptCoversAllTestFiles"
}
```

开发登记说明：发现配置 ↔ 磁盘入口一致性的可执行用例即上引守护（SC-11 同例）；全量运行的验收证据为 `npm test`（pretest 先跑 lint）四分区全绿，运行记录见 test-report.md 与 `runtime/dispatch/runs/run-20261216-003/npm-test-full.log`。

### SPEC-02 战斗行为迁移（tests/ui/battle.test.ts）

原 battle.test.ts 与 ui.test.ts 中玩家可触发的战斗行为迁移为 tests/ui/battle.test.ts 真实浏览器用例，覆盖波次推进与胜负结算、发字暂停与换字广告、Boss 登场过场与驻留扣血、复活、暂停弹窗与倍速、退出与体力返还、失败返还与复活广告取消、首关引导先拼词上阵才可开战、通关持久化与图鉴设置等战斗周边界面，断言页面可见反馈，30 关主流程继续复用现有战役用例逐关验证从第 1 波推进至第 20 波并击退 Boss。

登记的红灯是迁移完成度的结构守护：三个迁移目标文件（battle / puzzle / merge）必须存在于 tests/ui 且被发现配置覆盖，当前文件未创建即红灯。用例行为本身按上表场景实现后，由开发补登记 code-ref-js；ui 分区 ESLint 规则静态把关每个文件真实执行 idiom-defense serve 并导航到首页，无头模式沿用 `browser.t_open({ headless: true })` 既有口径。运行命令：

```bash
node --test --test-name-pattern '^UI 迁移用例文件已就位$' tests/config/package.test.mjs
```

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testMigratedUiEntriesExist"
}
```

##### SC-21 迁移目标文件就位（红灯：开发创建 tests/ui/battle.test.ts 后转绿）

场景：战斗迁移的落地标记。输入：tests/ui/battle.test.ts 存在性 + scripts.test 含 tests/ui 发现项。预期 1：文件存在（当前红灯：尚未创建）。预期 2：发现配置包含 tests/ui 入口（当前已满足，绿灯断言作辅助证据）。

##### SC-22（开发登记）发字暂停、换字、暂停弹窗、倍速与体力返还

场景：战斗控制面用例组——发字面板倒计时走动而波次标签冻结、「换一批」广告放行与次数扣除、非发字期换字 toast 拒绝、暂停弹窗期波次标签冻结、倍速按钮 1×/2× 切换、退出确认返还一次体力。预期全部落在 #wave-label/#batch-label/#hud-hp 文本、toast 文案与按钮可用态。

```code-ref-js
{
  "path": "tests/ui/battle.test.ts",
  "method": "testBattleControlsAndExitRefund"
}
```

##### SC-23（开发登记）Boss 登场、驻留扣血、复活与失败返还

场景：不设防 → BOSS 来袭过场（名字/档次/迎战按钮）→ Boss 驻留 ❤ 递减 → 「再接再厉」失败结算即返还体力 → 复活广告看完 ❤ 恢复且战斗继续 → 再败不重复返还 → 复活广告中途关闭仍可放弃返回。

```code-ref-js
{
  "path": "tests/ui/battle.test.ts",
  "method": "testLoseRefundAndReviveAds"
}
```

##### SC-24（开发登记）首关通关持久化与图鉴设置

场景：引导先拼词上阵才可开战 → 守城成功结算（星级/用时/成语回顾/击退叙事）→ 解锁第 2 关、体力连扣两次、图鉴收录成语/武将/Boss、存档重读一致；图鉴 30 卡分组与未解锁灰显、家长模式开关持久化。

```code-ref-js
{
  "path": "tests/ui/battle.test.ts",
  "method": "testWinLevel1PersistenceCodexParent"
}
```

### SPEC-03 拼词行为迁移（tests/ui/puzzle.test.ts）

原 puzzle.test.ts 与 ui.test.ts 中玩家可触发的拼词行为迁移为 tests/ui/puzzle.test.ts 真实浏览器用例，覆盖开局批次字数与批次标签、选字成词命中与释义反馈、错误前缀退字、退字与清空、长按弃字、连击文思泉涌、两代字块新旧标记与过期回收、换字保底成语、拼词减速与废字提示、已拼成语字不再投放，断言字块经济与拼词反馈的页面结果。

结构守护红灯与 SPEC-02 共用（三个迁移目标文件一并守护）；本规格的专用行为断言由开发实现后补登记。运行命令同 SPEC-02。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testMigratedUiEntriesExist"
}
```

##### SC-31（开发登记）拼词三分支、退字清空与长按弃字

场景：点选字块成词 → 释义卡与手牌；错误前缀 → 字块退回原槽（字块回到候选区、拼词槽不变）；拼词槽单字退回与「清空」全部退回；长按 0.6s 出弃置气泡 → 弃置释放/取消保留/空位不可弃。输入为第 1 关开局批真实字池（桃园结义等保底词）。

```code-ref-js
{
  "path": "tests/ui/puzzle.test.ts",
  "method": "testSpellBranchesGiveBackDiscard"
}
```

##### SC-32（开发登记）批次经济与提示反馈

场景：开局批「本批 10」、换一批后保底成语字齐全且批次推进、两代字块「上一批」虚线标记与过期回收 toast、连击 ×2 → 文思泉涌 · 下次召唤 Lv2、拼词减速「拼词减速中」随拼词槽显隐、废字「无法参与成语」灰显、已拼成语字不再投放。

```code-ref-js
{
  "path": "tests/ui/puzzle.test.ts",
  "method": "testBatchEconomyAndFeedback"
}
```

### SPEC-04 合成行为迁移（tests/ui/merge.test.ts）

原 merge.test.ts 与 ui.test.ts 中玩家可触发的合成行为迁移为 tests/ui/merge.test.ts 真实浏览器用例，覆盖手牌点选上阵与占用拒绝、手牌与场上合成、场上合成落位二选一且战场实体一致、手牌间合成、广告升级仅限手牌 lv1 且每关限 2 次、家长模式隐藏升级入口、满级与异将异级合成拒绝提示，断言合成条件与落位结果的页面状态。

结构守护红灯与 SPEC-02 共用；拖拽用真实指针事件（pointerdown → 位移 >8px → elementFromPoint 落点），不用合成 click 冒充。运行命令同 SPEC-02。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testMigratedUiEntriesExist"
}
```

##### SC-41（开发登记）上阵、拒绝分支与手牌间合成

场景：点选手牌 → 空格位上阵锁定（同槽再点 toast 拒绝）；手牌拖到同将同级场上位直接升阶不弹选择器；拖到异将/异级 toast「相同武将才能合成/相同等级才能合成」；手牌拖到另一张手牌 → B 格升阶；拖到空白处取消不落位。

```code-ref-js
{
  "path": "tests/ui/merge.test.ts",
  "method": "testDeployHandMergeAndRejects"
}
```

##### SC-42（开发登记）场上合成二选一与广告升级

场景：场上拖拽 → 「合成落位 · 二选一」光环与面板 → 留 A/留 B 各自落位、另一位清空、合成后战场实体与阵位一致；升级按钮仅 lv1 手牌且每关 2 次、看完模拟广告才升 lv2 并扣次数、中途关闭不发奖；开启家长模式后升级/复活广告入口隐藏且设置持久化。

```code-ref-js
{
  "path": "tests/ui/merge.test.ts",
  "method": "testFieldMergeChoicePicker"
}
```

```code-ref-js
{
  "path": "tests/ui/merge.test.ts",
  "method": "testAdUpgradeAndParentMode"
}
```

### SPEC-05 内核与数据守护保留（tests/export 收敛）

非玩家可观察的内核行为保留在 tests/export 继续验证——battlecore（轨道采样几何、Boss 技能内核时序、越界槽位契约）、mergecore（手牌上限 8 张、合成取消与挂起重复请求拒绝）、puzzlecore（长短语难度③、溢出 seed 可复现、偷字偏好、废字替换边界、精英掉字池与满槽作废）、controller（存档迁移、存储兜底、离线体力恢复、后台挂起冻结）以及原样保留的 genLevels / levelCurve / rng 数据守护，全部经公开门面 idiom-defense 使用内核且断言精度保持不变，package.json 补齐缺失的 exports['.'] = './src/index.ts' 声明使保留分区可解析运行。

守护用例核对 tests/export 目录与保留清单完全一致（迁移来源文件移除、承接文件就位），并核对清单真实声明 exports['.'] 门面。当前双重红灯：目录仍是迁移前 7 文件（缺 4 个承接文件、多 4 个待迁文件），且 package.json 从未声明 exports——这也是原 70 个 export 用例当前无法加载运行的根因（`Cannot find package 'idiom-defense'`）。运行命令：

```bash
node --test --test-name-pattern '^export 分区只保留内核与数据守护入口$' tests/config/package.test.mjs
```

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testExportPartitionRetainsOnlyKernelEntries"
}
```

##### SC-51 export 分区收敛与门面可解析（红灯：开发完成收敛 + 补 exports 后转绿）

场景：迁移完成后的保留分区形态。输入：tests/export 目录清单 + package.json exports。预期 1：目录恰为 battlecore/controller/genLevels/levelCurve/mergecore/puzzlecore/rng 七文件（当前红灯：缺承接文件、多迁移来源文件）。预期 2：exports['.'] === './src/index.ts'（当前红灯：exports 字段缺失——预存破损，dev 补声明后保留分区 `import 'idiom-defense'` 恢复可解析）。

##### SC-52（开发登记）保留用例经门面加载运行且断言精度不变

场景：承接文件与三个数据守护文件在补齐 exports 后由 `npm test` 真实运行，genLevels/levelCurve/rng 用例内容零改动、承接用例保持原断言精度；开发实现时以实际运行的 code-ref-js 登记承接文件入口用例。

```code-ref-js
{
  "path": "tests/export/battlecore.test.ts",
  "method": "testM1TrackSamplingAndSlots"
}
```

```code-ref-js
{
  "path": "tests/export/battlecore.test.ts",
  "method": "testBossCampDrainsBaseHp"
}
```

```code-ref-js
{
  "path": "tests/export/battlecore.test.ts",
  "method": "testBossSkillsSummonShieldKernelTiming"
}
```

```code-ref-js
{
  "path": "tests/export/battlecore.test.ts",
  "method": "testOutOfBoundSlotRejected"
}
```

```code-ref-js
{
  "path": "tests/export/mergecore.test.ts",
  "method": "testHandLimitEightCards"
}
```

```code-ref-js
{
  "path": "tests/export/mergecore.test.ts",
  "method": "testFieldMergeCancelAndPendingRejected"
}
```

```code-ref-js
{
  "path": "tests/export/puzzlecore.test.ts",
  "method": "testLongIdiomSummonsLevelTwo"
}
```

```code-ref-js
{
  "path": "tests/export/puzzlecore.test.ts",
  "method": "testOverflowDeterministicBySeed"
}
```

```code-ref-js
{
  "path": "tests/export/puzzlecore.test.ts",
  "method": "testBossStealPrefersDeadTiles"
}
```

```code-ref-js
{
  "path": "tests/export/puzzlecore.test.ts",
  "method": "testDeadTileReplacementKeepsCharsWhenNoSwap"
}
```

```code-ref-js
{
  "path": "tests/export/puzzlecore.test.ts",
  "method": "testEliteDropDrawsFromUnusedIdiomChars"
}
```

```code-ref-js
{
  "path": "tests/export/puzzlecore.test.ts",
  "method": "testEliteDropVoidWhenTrayFull"
}
```

```code-ref-js
{
  "path": "tests/export/controller.test.ts",
  "method": "testV1SaveMigration"
}
```

```code-ref-js
{
  "path": "tests/export/controller.test.ts",
  "method": "testOfflineStaminaRecoveryAndClockRollback"
}
```

```code-ref-js
{
  "path": "tests/export/controller.test.ts",
  "method": "testBrokenStorageGracefulFallback"
}
```

```code-ref-js
{
  "path": "tests/export/controller.test.ts",
  "method": "testSuspendFreezesClockUntilManualResume"
}
```

### SPEC-06 装配一致与质量门槛

全部 UI 用例沿用既有装配——测试经 i_startPreview 在虚拟 Node 中执行 idiom-defense serve、经 lite-server 取端口、lite-browser 以无头 Chromium 打开首页、经统一时钟入口推进对局，时钟安装只走 helper 不在用例里直接调用，页面交互用真实点击拖拽不用合成事件，失败诊断指明关卡、操作或预期反馈；测试运行时 litenvi-node 的虚拟 bin 执行器须放行项目 bin 的 `#!/usr/bin/env -S node --experimental-strip-types` shebang（当前锁定的 1.2.0 拒绝该形态，属预存破损，须升级该运行时依赖解除，不改动 CLI 的 shebang 形态）；迁移完成后相关 ESLint（0 错误 0 警告）、typecheck 与 npm test 全量通过。

装配与交互边界大部分由 ESLint 静态把关（ui 分区规则核验 serve 启动与首页导航、no-direct-page-clock-in-test 禁止用例内直接 clock.install、no-fake-page-interactions-in-test 禁止合成点击与 force），结构守护红灯确认迁移文件就位后被这些规则覆盖；质量门槛（lint/typecheck/全量）是开发完成的验收门，不是分析期红灯。运行命令同 SPEC-02。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testMigratedUiEntriesExist"
}
```

##### SC-61 迁移文件纳入 ui 分区静态约束（红灯同 SPEC-02，文件创建后由 ESLint 规则持续把关）

场景：迁移文件就位后即落入 ui 分区规则管辖——每个文件必须真实执行 idiom-defense serve 并导航到 http://127.0.0.1:{port}/，时钟安装只经 i_installClock helper，交互只用真实指针/点击。预期：文件创建后 `npm run lint` 对其零诊断；分析期红灯为本文件未创建。

##### SC-62（开发登记）迁移后 lint/typecheck/全量测试通过

场景：迁移完成的验收门——`npm run lint` 0 错误 0 警告（含消除预存的 mrmime 运行时依赖告警）、`npm run typecheck` 通过（迁移删除 ui.test.ts 即消除其 2 处隐式 any）、`npm test` 按新发现配置全绿；开发实现时以实际运行结果登记。

开发登记说明：验收门证据（复工轮实测，运行 `npm test`，pretest 先跑 lint）——`npm run lint` 0 错误 0 警告、`npm run typecheck` 通过、`npm test` 全量 53 例全绿；运行记录见 test-report.md 与 `runtime/dispatch/runs/run-20261216-003/`。

本规格新增一条运行时前提守护（交回后修订）：ui/bin 分区用例的虚拟启动依赖 litenvi-node 的 bin 执行器放行 serve-preview.ts 的 TS shebang 形态，1.2.0 在 spawn 时即拒绝（`bin 仅支持标准 Node shebang 或 #!/bin/sh`），全部 ui/bin 用例因此无法运行——既有首页用例同红，属预存破损而非本次迁移引入。守护用例以临时夹具包经虚拟安装后 spawn 验证放行形态，当前真实红灯。运行命令：

```bash
node --test --test-name-pattern '^测试运行时放行 serve-preview 的 TypeScript bin shebang$' tests/config/package.test.mjs
```

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testRuntimeBinExecutorAcceptsServePreviewShebang"
}
```

##### SC-63 测试运行时放行 serve-preview 的 TS bin shebang（红灯：升级 litenvi-node 后转绿）

场景：ui/bin 分区用例经 i_startPreview 虚拟安装并 spawn 项目 bin 的运行时前提。输入：真实清单声明的 litenvi-node 运行时依赖 + 临时夹具包（bin 入口声明 `#!/usr/bin/env -S node --experimental-strip-types`、脚本输出标记文本）经虚拟 npm 全局安装后异步 spawn。预期 1：清单声明 litenvi-node 运行时依赖。预期 2：bin 执行器放行该 shebang 并真实执行脚本（退出码 0、输出含标记）。当前红灯：litenvi-node 1.2.0 执行器报「bin 仅支持标准 Node shebang 或 #!/bin/sh」退出 1（沙箱已对照验证：1.2.0 拒绝、含该能力的新版执行器放行并真实执行 .ts，见 design.md）。修复口径：升级 litenvi-node 至含 bin TypeScript shebang 支持的版本（上游 litenvi-node REQ-20261216-003 已实现；发布前以本地项目来源 `file:../litenvi-node` 接入，发布后切回 registry 精确版本），不改动 CLI 的 shebang 形态（本机 Node 22.12 无默认类型剥离，改 shebang 会破坏真实 CLI 直用）；升级后本用例转绿、ui/bin 用例恢复可运行。
