# BUG-20261218-003 全量测试重跑转通过：5 星关羽真实合成后逐阶应用攻击力、暴击率和攻速

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T02:44:39.284Z
- 分析：refine-6（2026-12-18，run-20261218-111610-da3e）；复核 refine-2（2026-12-19，run-20261219-084912-b2b3，重新接受后复跑验证全过）

## 问题现象

- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）
看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。

- 转通过用例：5 星关羽真实合成后逐阶应用攻击力、暴击率和攻速
- 所在测试文件：tests/ui/migration-red.test.mjs（`testFiveStarMergeStats`，失败点为原第 254 行的「迎战」按钮点击）
- 首轮错误：`locator.click: Timeout 30000ms exceeded.`，call log 全程只有 `waiting for locator('[data-action="fight"]')`——按钮在 30 秒内从未出现在页面里（不是「找到了点不动」）。
- 当次运行：fulltest-2026-12-18T02-44-34-094Z.log（not ok 36），被测提交 b780ea03330975e7ad908b514c0a8e265bd6484a
- 同日更早一次：fulltest-2026-12-18T02-03-09-459Z.log（not ok 61），同报错同位置；用例总时长 35.0 秒 ≈ 约 5 秒前置操作 + 30 秒点击超时。

已知发生记录（2026-12-18，同日三次全量测试红了两次，重跑均转通过）：

| 时间 | 日志 | 本用例 | 同日志的伴生失败 |
| --- | --- | --- | --- |
| 02:03 | fulltest-2026-12-18T02-03-09-459Z.log | not ok 61（点击 `[data-action="fight"]` 30 秒超时） | tests/ui/battle.test.ts「首关通关持久化…」not ok 51：点击 Boss 过场「迎战 ▷」按钮，`element is not stable` 后 `element was detached from the DOM` 反复重试直至 30 秒超时 |
| 02:44 | fulltest-2026-12-18T02-44-34-094Z.log | not ok 36（同上，35.0 秒） | 无（battle.test.ts 该例通过） |

两条伴生失败形态不同但同源（见 design.md 根因分析）：都发生在「到点自动推进的倒计时窗口」里点按钮——本用例是准备阶段 3 秒倒计时到点自动开战，battle 用例是 Boss 登场过场 2 秒到点自动迎战。重跑转通过的原因：重跑单独跑该文件，机器负载低，竞速赶赢了。

发生条件：全量测试运行期间机器上有多个子代理并发跑测试（02:03 那轮同日志里 30 关战役用例耗时 631 秒，02:44 那轮 330 秒，负载差近一倍）；单跑与负载低时通过。

## 复现步骤

原用例偶发、依赖机器负载；已实测出确定性复现方法（复现实验为临时脚本，跑完即删，未留在工作区）：

1. 准备：dev 工作区、修订前的原用例（本单修订前，`tests/ui/migration-red.test.mjs` 的 `testFiveStarMergeStats`）。
2. 注入页面级 CPU 节流模拟负载：`page.context().newCDPSession(page)` 后 `Emulation.setCPUThrottlingRate { rate: 12 }`（其余步骤与原用例完全一致，不改断言）。
3. 按用例原步骤执行：进第 23 关 → 拼桃园结义上阵格位 7 → 拼单刀赴会上阵格位 9 → 点击 `[data-action="fight"]`。
4. 实测结果（2026-12-18，本工作区）：`locator.click: Timeout 30000ms exceeded. waiting for locator('[data-action="fight"]')`，用例总时长 36.3 秒——与两份全量日志的报错、位置、时长形态完全一致。同一节流条件下跑修订后的用例则通过（A/B 对照，见 test-cases.md）。

当日实跑条件（偶发路径）：全量 `npm test` 期间机器上还有多个子代理并发跑各自的测试进程，页面主线程与驱动往返被拖慢，用例在点击「迎战」前的拼词、上阵耗时超过 3 秒准备窗口。

## 期望行为

<<<<<<< HEAD
### EXPECT-01 用例不再依赖「倒计时窗口内点完按钮」

修订后的用例对「迎战」按钮做容错处理（只调等待与装配，断言集合不变）：按钮在场才点（点了即提前开战），不在场即倒计时已自动开战；两种路径最后都等倍速按钮出现，确认对局已离开准备态。对 battle.test.ts 的 Boss 过场「迎战 ▷」点击同理：有限时长容错点击，错过 2 秒窗口即由自动迎战接管，后续 Boss 战推进与胜利/波次/过场观察断言不变。已实施，见 test-cases.md 影响说明与修订记录。

### EXPECT-02 业务行为保持规格口径，本单不改业务代码

「准备 3 秒到点自动开战」（需求 v2.0 §3.1 单局时间轴「[准备 3 秒]」，`assets/resources/config/balance.json` `prep.countdownSec: 3`，`BattleCore.step` prep→beginFight）、「Boss 登场过场到点自动迎战」（`balance.boss.entranceSec: 2`，`BattleCore` bossIntro introLeft→spawnBoss）、「发字暂停 8 秒自动恢复或手动继续」（§3.1，`refill.pauseSec: 8`）均为规格内行为。日志与实验均未发现业务偶发缺陷：按钮消失恰是自动开战按设计发生。BUG-20261217-002 的条目记录已有同一口径先例：「Boss 登场过场仅 2 秒即自动迎战，页面点击窗口不可依赖」。

### EXPECT-03 同型残余风险单独处置，不在本单扩大改动

发字面板「继续」点击（8 秒自动恢复窗口）在两个文件内仍为无条件点击，battle.test.ts 第 345 行、campaign.test.ts 第 100 行、puzzle.test.ts 第 197/216 行、puzzle-economy.test.mjs 第 144 行、kernel-battle.test.mjs 第 157/538 行同型；general-stats-migrated.test.mjs 第 122 行（第 2 关，非教程关）的「迎战」点击与本单同型暴露。本轮只修登记失败的两例；上述点位已单独登记 BUG-20261218-005「UI 用例对『到点自动推进』窗口内的按钮做无条件点击，高负载下偶发超时」统一收敛（修复口径可直接复用本单 `f_startFight` 与有限时长容错点击的写法，campaign.test.ts 第 107 行、battle.test.ts 原第 352 行已有 isVisible 守卫先例）。

### 界面设计

不涉及界面改动（纯测试等待与装配修订，业务代码零改动）。

#### 界面展示

不涉及界面改动。

## 验收说明

1. ATB 逐条口径两条登记用例通过（命令与结果见 test-cases.md 执行记录）。
2. 并发负载下重复运行全过：本机另起 4 个 UI 测试进程制造负载，修订后 5 星用例连续 3 遍、首关通关持久化用例连续 2 遍全过；两文件完整文件各跑 1 遍全过（3/3、3/3）。
3. CPU 节流 A/B：12 倍节流下原版用例复现登记的 30 秒点击超时（36.3 秒，报错形态与全量日志一致），修订版同条件通过。
4. lint：两个修订文件 eslint 0 错误 0 警告。

## 追加出现记录 2026-12-18T03:55:33.247Z

- 运行：fulltest-2026-12-18T03-55-24-898Z.log
- 转通过轮次：第 1 轮
- 首轮错误：locator.click: Timeout 30000ms exceeded.
