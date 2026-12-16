# 设计 — REQ-20261216-002 完成语合战 V2.4.2 玩法、界面与交付验收

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

《成语合战》微信小游戏（Cocos 3.8.x）+ 浏览器预览。当前实现停留在 V2.4.2 之前的旧口径（编成公式 `2+⌈n/7⌉`、5 批发字、第 20 波仍发字、攻城 2 秒、复活回 4、退出/战败返还体力），本单把玩法数值、界面流程与交付验收对齐到已确认的 V2.4.2 口径。分析记录见条目 test-cases.md 的「用例影响说明」；完整口径来源见条目 README 背景一节。

## 方案

（技术选型、接口设计、影响面——以下为开发阶段按确认规格补全的实施设计；文末保留分析阶段的装配记录。）

### 实施设计（开发阶段补全，2026-12-16）

**第一步 UC-07 装配修复**：package.json 补 `exports["."] = "./src/index.ts"`（tests/config/package.test.mjs 守护的口径），export 分区 126 条 `atb/no-undeclared-entry-in-test` 与 `src/index.ts` 48 条 `no-unused-exports`/`no-wrong-access-level` 全部清零；lint 全仓从 178 错误到 0。tsconfig 开 `allowJs`（tests/ui 用例迁移到 `preview.mjs` 助手后从 JS 助手取推断类型，checkJs 保持关闭）。

**配置面（数据驱动，业务代码零字面量，C19）**：

- 新增 `assets/resources/config/units.json`：S01–S05 五小兵 + E01–E05 五精英（hpMul/speedMul/art/scale）+ wavePlan A–E 每四波换组（1–4/5–8/9–12/13–16/17–20）；倍率取自需求 §4.1 兵种表（小兵 hp×speed ∈ [0.99,1.01]、精英 ∈ [2.50,2.60]、单波血量均值 12.144）。
- `balance.json`：waves 增 `batchWaves:[4,8,12,16]` 与 `waveDropWaves`（15 波白名单，C11/C12）；出怪间隔 0.55−0.008×(n−1) 下限 0.32（C10）；drop 改 `waveDropCount:1`、删除 `eliteCount`（死亡掉落全部取消）；boss 用 `siegeBudgetSec:40` + `siegeSlowOnLowHp:false` 取代 `campAttackIntervalSec`（攻城间隔 = 40/10 = 4 秒，C14）；`ad.reviveBaseHp:5`；血量曲线拆成 `monsterCurve`（波次基准）与 `bossCurve`（Boss 冻结基准，与波次解耦）。
- `bosses.json`：`baseHpPerSec` 同步守城口径 0.25；`hpMul` 沿用 V2.0 校准「档次+13」。
- `levels.json` 重烘焙（tools/genLevels.ts）：每波恒 10 只、单关 200（C9）、出怪间隔 2 位小数、发字批 4 批（C11）、bossHp 走冻结基准公式；baseHpPerMonster 走校准后 monsterCurve。

**内核面**：

- BattleCore：beginWave 按 `unitForWave(wave1)` 查表生成 9 小兵 + 1 精英（精英最后出场），换组波发 `waveUnitChanged` 事件（表现层 1.2 秒提示，不暂停）；`updateWaves` 清波判定改为——白名单批波 → 发字暂停、第 20 波 → 0 字直接 `bossIntro`、其余白名单波 → `waveDrop` 事件（会话路由到拼词内核）；攻城 tick 用 `siegeBudgetSec/baseHp` 推导间隔；出生 hp/speed = units.json 倍率 × 关卡基准（round 到 0.1px/s）；`wavesToRefill` 改批波白名单口径（第 16 波后收官归 0）。
- GameSession：接线 `unitForWave` 与 `waveDrop(wave1, gridSeed×31+wave)`；删除精英掉字路由与 `starWeightOf`。
- PuzzleCore：删除 `eliteDrop`/`rollChar`；新增 `waveDrop`——补缺 → 起头 → 字频随机的 7 级放宽表（约束①连 3 次同字、②槽内 ≥3，逐级放宽，第 7 级兜底排除槽内 ≥5；连字计数按实际发出的字、批间不清零），seed = 关卡 seed×31+波号 可复现（C13 永不空发由构建期「字池 ≥10 个不同字」断言兜底）。
- GameController：删除主动退出（`leave`）与战败结算的两处体力返还——V2.4.2 只保留进关扣减，胜利奖励返还（配置恒 0）不动；`lossRefunded` 字段随之删除。
- preview：退出确认与败局叙事删除返还文案；发字面板删除「第 20 波 Boss 补给」死分支；波次条副标按白名单区分「本波清空后发字 / 距发字 N 波 / 发字已收官」；战场徽标区新增 `#unit-notice` 兵种提示（1.2 秒）；战场绘制按 units.json `scale` 缩放兵种体型；配置加载补 units.json。

**校验器（validateConfigs C1–C19 全集，失败输出关卡号+约束）**：新增 C9（10/200）、C10（区间+单调）、C11（4 批）、C12（15 波白名单）、C13（字池 ≥10）、C14（siegeBudgetSec/baseHp 推导与 bosses.baseHpPerSec 口径核对）、C15（bossHp ≤ DPS 下限 × W(n)，行走时间 + 60s 有效守城预算）、C16–C18（兵种 5+5、wavePlan 连续无重叠、倍率守恒与单波血量守恒；素材可读按「art 标识非空唯一」实现，PNG 解码校验随真机素材交付补）、65 字总量守恒；C5 按 V2.3 修订放宽为警告（允许跨批重复）；`reviveBaseHp` 校验改 5。

**§6.4 数值校准（verifyLevels 200 strict + 100 assisted/关）**：文档推导曲线 `125×1.066` + Boss `300×1.045/1.03` 实测 L12 起 strict 雪崩（与 V2.0 校准记录同因：武将数值沿用 V1.0，文档 DPS 假设过高）。按「调系数不改公式」重标定：每关总血量单位 Σ(9×小兵+精英) = 242.88（C18），`monsterCurve = {88.5, 1.032}` 与 V2.0 已通关校准的每关总血量逐关对齐（偏差 ≤13%）；`bossCurve = {215, 1.011, 1.022}` + `hpMul = 档次+13` 沿用 V2.0 校准（Boss 数值表不变）。复跑 30 关 strict 全 100%、平均剩余生命 ≥5.5；P50 215–357s（6 关在 300–420s 窗内，其余低于下限为软警告，与 V2.0 基线同口径——Bot 拾取近瞬时是时长下界，人类实际更长）。校准过程与结论写入 `tools/verification-report.md`。

**UI 测试装配**：campaign/home 迁移到 `support/preview.mjs`（真实执行 `idiom-defense serve` 启动命令的共享助手，开发构建含模拟广告与 `__advance`/`__render` 句柄），原 `support/preview.ts` 无消费方删除；campaign 配置读取补 `t_mock` 装配（lite 门面先装配再读）。

**开源选型（REQ-20260909-015）**：本单无新增依赖，沿用仓库既有 litenvi-node/mrmime；未创建 licenses.md。

### 分析阶段装配记录（refine 原始记录，留档）

- **分析侧测试装配**：红灯用例 `tests/ui/stamina-revive.test.mjs`（3 例，浏览器 UI 分区），装配 `tests/ui/support/preview.mjs` 沿用既有 `support/preview.ts` 口径，差异两处——按 development 模式构建并显式 `define DEV=true`（模拟激励视频与 `__advance`/`__render` 句柄仅在开发构建存在）；将多工作区共享的 node_modules 符号链接加入 lite-fs 排除清单（虚拟 npm 依赖自检需要）。bin 入口 `scripts/serve-preview.ts` 是 TypeScript，纯 node:test 进程无类型剥离管线，故以 data: 模块内联注册 loader hook（`vite.transformWithEsbuild`，只剥类型标注，不改业务代码），语义与该脚本 shebang 的 `--experimental-strip-types` 一致。
- **静态分析要点**（避免踩坑）：helper 不得用「模块级单例 early-return」开场——启动证据的按例追踪会被中断；t_unmock 清理必须从 after 钩子可达的函数体直接发起（经闭包值流间接调用不被识别）；无界目录循环会被调用图预算截断。
- **已知装配阻塞（UC-07，开发第一步已修复，见上文）**：package.json 缺 `exports["."]` 声明（`src/index.ts` 门面已就绪），导致 tests/export 分区 126 条 `atb/no-undeclared-entry-in-test` 错误、`tests/config/package.test.mjs` 守护为红、整分区用例无法运行。

## 风险与边界

- 数值改动会让既有 export 分区与 30 关浏览器用例的旧口径断言失效（清单见条目 test-cases.md「用例影响说明」），开发落地时需逐个修订并复跑。（已按清单逐个修订并复跑，结果见 test-report）
- 微信真机验收（广告、性能、包体、适配）不在浏览器预览能力范围内，按测试母版在交付阶段执行（UC-01/02/03）。
- P50 窗口（300–420s）为软指标：200 只/关 + 出怪 0.32–0.55s 的节奏下，Bot 下界时长天然偏短，本次 215–357s 与 V2.0 已验收基线同口径；若交付阶段人工判定需要进窗，可在 §6.4 口径内再调 monsterCurve 系数复跑（不影响硬指标）。

## 实施记录（同步 dev 冲突解决轮，2026-12-17）

同步 dev（REQ-20261216-001「迁移游戏行为测试到浏览器 UI 用例」已合入）产生冲突，按「两边意图都保留」解决后复验。合并动作由看板系统在工作区内完成落账（park 合并提交），本单只整理解决内容并复验：

1. **package.json**：取 001 的结构与接法——`exports['.'] = './src/index.ts'` 置顶、`scripts.test` 覆盖 export/ui/config/bin 四分区、`mrmime` 移入 devDependencies、`litenvi-node: "file:../litenvi-node"`（含 bin TS shebang 支持，001 的 SC-63 守护转绿）；`npm install` 同步 package-lock.json（相对符号链接落在共享 node_modules，不写死机器路径）。本单的 exports 声明与 001 相同，不损失内容。因本单的 `tests/ui/stamina-revive.test.mjs` 同步进来后是 001 发现配置守护（SC-11）判定的孤儿入口，`scripts.test` 补 `tests/ui/*.test.mjs` 发现项——这是按守护规则补覆盖，不放宽任何断言。
2. **四个被拆分的测试文件（UD 冲突）**：本单对原 battle/puzzle/ui.test.ts 的全部修改按 001 的迁移对照落进承接文件，原文件按 dev 结果删除（`git rm`）——battle.test.ts 的用例与新增编成/兵种/补给用例整体平移到 `battlecore.test.ts`（含 V2.4.2 的攻城 4 秒、复活回 5、65 字守恒、第 20 波直接过场断言与 unitForWave 装配），puzzle.test.ts 的精英掉字改写平移到 `puzzlecore.test.ts`（`testWaveDropGenerationAndFullTray`、`testWaveDropFillsGapFirst`，与 001 留下的两个 `eliteDrop` 承接用例同位替换——本单已删除 `eliteDrop` 机制），ui.test.ts 的体力/广告/存档内核用例平移到 `controller.test.ts`（方法名不变）；merge.test.ts 仅 units 装配，落入 `mergecore.test.ts`。一条不少、断言不弱化。
3. **tests/ui/support/preview.ts（DU 冲突）**：保留 dev 修改后的版本——001 的设计写明其浏览器用例以 `i_startPreview`（preview.ts）为装配入口，本单「无消费方删除」的前提不再成立；本单的 `preview.mjs` 继续服务 campaign/home/stamina-revive。两个装配入口并存，`litenvi-node` 升级后两者都实测可启动。
4. **001 浏览器用例的 V2.4.2 适配**（合并后运行在 V2.4.2 数值上，旧口径断言失效，按本单已确认规格修订）：battle.test.ts 的退出/战败改「不返还」断言（与 SC-02/SC-03 同口径）、复活改 ❤5、退出按钮改「确认退出」；进关防守补拼「水淹七军」上阵第二人（内核模拟实测单人清不到第 4 波发字、双人可无损推进）；battle/puzzle/merge 的 `f_reachIssue` 推进预算 160→400 轮（内核模拟实测第 4/8/12 波发字约在 470/980/1430 模拟秒）。001 用例的方法名保持其登记不变；批次保底数据（单刀赴会/败走麦城/大意失荆州）经核对与本单重烘焙 `levels.json` 一致，无需改断言。
5. **其余自动合并文件**：README（目录树与 npm test 说明）、docs 两篇（37 项口径修正）、`src/index.ts`（门面注释改保留分区口径，本单导出面不受影响）、`tests/config/package.test.mjs`（001 的守护全集）逐个核对，合并结果合理，未再调整。

验证（run-20261216-005）：`npm run lint` 0 错误 0 警告；`npm run typecheck` 通过；export/config/bin 57 例全绿；ui 分区 stamina-revive 3 + home 1 + battle 3 + puzzle 2 + merge 3 全绿；30 关浏览器战役全胜。

## 实施记录（合回被拒修复轮：预览构建目录清理不可靠，run-20261217-006，2026-12-17）

两次合回都被系统以「验证期间条目工作区持续变化，未合回」拒绝。排查结论与修法如下，只改 `tests/ui/support/preview.mjs` 一个文件，不动业务源码、用例断言与 lint 配置。

**根因（有实证）**：`preview.mjs` 用单个模块级变量 `started` 保存「当前预览实例」，`i_startPreviewDev` 每次调用直接覆盖它，而 `i_stopPreviewDev` 只清理最后一个实例。`stamina-revive.test.mjs` 的三个用例各自启动一次预览、文件级 `after` 只收尾一次，于是每次完整跑必漏 2 个构建目录（前两次启动的），第 3 个被正常清掉。实证：工作区 6 个泄漏目录的时间戳两两成对（01:06:42/44、01:11:12/14、01:15:42/44，每对相隔约 2 秒），与合回验证账本日志里 stamina 文件「4 例 6 秒内串行跑完、全部通过」的节奏吻合——泄漏发生在用例全部通过的运行里，与用例成败无关；campaign/home 是一例一停，不泄漏。次生缺口：启动中途抛错时 home/campaign 的 `t.after` 尚未注册也会泄漏目录；进程被信号终止时 node:test 根本不执行 `after` 钩子，而构建目录写在项目根里，任何一种中断都会以未跟踪目录形式改变工作区，触发合回守卫。

**修法（三层，逐层兜底）**：

1. **多实例追踪**：`started` 单槽位改为 `f_previews` 实例集合，每次启动在创建目录后立即登记；`i_stopPreviewDev` 停掉集合内全部实例、复位全部门面、逐目录删除。启动中途失败在 catch 里就地收尾再上抛（此时调用方的 `t.after` 还没注册）。停服等待设 5 秒上限，防止异常情况下 after 钩子整体卡死。
2. **构建目录移出项目根**：outDir 从项目根的 `.ui-preview-dev-*` 改到系统临时目录的 `idiom-defense-ui-preview/build-*`。lite-fs 排除清单同时收录 tmpdir 原始路径与其 realpath（macOS 的 /var/folders 是符号链接，serve 入口先 realpath 再读文件，只收录一种形态会让资源读取被误判为内存卷路径而 404——复跑时实测发现并修正）。这样即使进程被 SIGKILL、任何钩子都没跑，工作区也保持干净，临时目录残留无害。
3. **兜底清扫**：进程 `exit` 事件同步删除未回收目录（覆盖 runner 直接退出等路径）；每次启动先清扫基地里修改时间早于 1 小时的历史残留（本单最长用例约 7 分钟，不会误删并行运行中的目录），扫描限一层、限 200 项。尽力而为步骤的失败经 `f_noteIgnoredFailure` 打进测试输出后继续，不吞错（`atb/no-silent-catch`）、不用 `node:os`（黑名单，改用 lite-os 门面）。

**与 001 的 preview.ts 是否收敛**：不收敛。001 的 `i_startPreview` 以 TestContext 按例挂 `t.after`，生命周期模式与本单的文件级共享收尾不同；同步 dev 冲突解决轮已在实施记录第 3 条明确两入口并存（001 的浏览器用例以 preview.ts 为装配入口，本单 campaign/home/stamina-revive 用 preview.mjs）；收敛需要改动 001 已合入的用例文件，超出本单范围。

**验证（run-20261217-006 修复轮）**：`npm run lint` 0 错误 0 警告；`npm run typecheck` 通过；关联界面用例 home 1 + stamina-revive 3 + battle/puzzle/merge 8 例全绿；campaign 30 关浏览器战役通过（约 6.6 分钟）。跑后 `git status --short` 仅剩本单修改的 `tests/ui/support/preview.mjs`，无新增未跟踪文件；临时基地在用例跑完后为空（4 个实例全部回收）。中断演练：启动 stamina 用例约 5 秒时 SIGKILL 终止进程，工作区零新增目录，残留仅落在临时基地（项目外）。历史泄漏的 6 个目录已删除。
