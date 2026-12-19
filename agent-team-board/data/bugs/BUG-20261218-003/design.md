# 设计 — BUG-20261218-003 全量测试重跑转通过：5 星关羽真实合成后逐阶应用攻击力、暴击率和攻速

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-001（`atb list` 核验真实存在，状态 merged）。两条登记失败用例（migration-red.test.mjs 的 `testFiveStarMergeStats`、battle.test.ts 的 `testWinLevel1PersistenceCodexParent`）都在 46db695「feat: 迁移游戏行为测试到浏览器 UI 用例 REQ-20261216-001」迁入时写成了对自动推进窗口内按钮的无条件点击；此后 d76985e（BUG-20261217-001）改写 migration-red.test.mjs 时保留了该写法。

## 根因分析

结论先行：**是（a）用例自身的等待条件不稳，不是（b）业务偶发缺陷**。用例在「到点自动推进」的倒计时窗口里无条件点击一个会按时消失的按钮；窗口由规格决定、按真实时间推进，机器负载把用例的点击动作延迟放大到窗口之外，按钮被替换，点击等满 30 秒超时。两条伴生失败同源。证据分级标注如下。

1. 【日志证实】失败形态与时长。两份全量日志中本用例都在同一位置失败：call log 全程只有 `waiting for locator('[data-action="fight"]')`，说明按钮 30 秒内从未出现（若只是禁用，会出现 "locator resolved … element is not enabled"）；用例总时长 35 秒 ≈ 前置操作约 5 秒 + 30 秒超时。02:03 那轮 battle.test.ts 同报「迎战 ▷」按钮 `element is not stable` → `element was detached from the DOM`，按钮节点被移除只可能来自遮罩整体重建/移除。
2. 【源码证实】窗口与按钮的生命周期。
   - 准备阶段：`balance.json` `prep.countdownSec: 3`；`BattleCore.step()` prep 态 `prepLeft -= dt`，归零即 `beginFight()` 自动开战（需求 v2.0 §3.1「[准备 3 秒]」）；`GameController.tick()` 仅新手引导（`levelNo === 1 && !guideStarted`）挂起倒计时，第 23 关不挂起。`preview/main.ts` `syncBattle()`：`#hud-controls` 只在 prep 态渲染 `[data-action="fight"]`，离开 prep 即整体替换为暂停/倍速按钮。
   - Boss 过场：`balance.json` `boss.entranceSec: 2`；`BattleCore.step()` bossIntro 态 `introLeft -= dt`，归零即 `spawnBoss()`（状态切 bossFight）；`preview/main.ts` `render()` 按 `overlayRoot.dataset.key` 比对，遮罩 key 从 `boss|<id>` 翻转为空串时整体移除——按钮 detached 由此而来。
   - 用例侧：两用例在点击前有多次拼词（每次含 `clock.runFor(900)`）与上阵操作，无条件 `click()` 默认等 30 秒。
3. 【实验证实】时钟装配是「跟真实时间自走」的。`i_installClock` 用 Playwright `page.clock.install()`（playwright-core 1.64.1，与项目依赖一致）：不推进时钟、真实等待 1.5 秒后，`Date.now()` 自走 1.5 秒、`setTimeout(50)` 与 rAF 自行触发。即测试里的真实操作（点击往返、waitFor 轮询）期间游戏倒计时一直在走，`runFor/fastForward` 再额外快进。因此倒计时窗口的实际长度 ≈ 3 秒墙钟 − 用例已快进的虚拟时长。
4. 【实验证实】A/B 复现与修复有效。原版用例注入 12 倍 CPU 节流后复现与日志一字不差的失败（36.3 秒，`waiting for locator('[data-action="fight"]')` 30 秒超时）；修订版同条件通过。负载相关性另有日志旁证：同日 02:03 轮 30 关战役用例耗时 631 秒、02:44 轮 330 秒，负载重的 02:03 轮连 battle 用例一起红，负载低的 02:44 轮只有窗口更紧（3 秒 vs 2 秒还叠加 4 项过场文本断言）的本用例红。
5. 【实验旁证】battle 用例无法用 CPU 节流复现的原因：节流同时放慢了页面主线程，而游戏时钟每帧 dt 被 `maxFrameDelta: 0.1` 钳制，节流下过场 2 秒（虚拟）被拉长为约 4–8 秒墙钟，点击反而赶得上。真实事故的多进程 CPU 争抢是非对称的（驱动侧往返显著变慢、页面 rAF 仍近实时），该条件只能由当日实跑日志证实。`element is not stable` 一项的精确帧间盒子变化来源日志无更多细节，属推断（负载下 rAF 稀疏，遮罩插入后的首次布局稳定过程与 0.2–0.3 秒级入场动画在两帧间盒子必不同即被判不稳定）；其后的 detached 有源码链路支撑，不影响根因结论。
6. 【先例口径】BUG-20261217-002 条目 test-cases.md 已写明「Boss 登场过场仅 2 秒即自动迎战，页面点击窗口不可依赖，过场点迎战交互由既有 battle 通关链路覆盖」，与本次结论同源；campaign.test.ts 第 107 行、battle.test.ts 原第 352 行、kernel-battle.test.mjs 第 491–493 行已有「isVisible 守卫后再点」的先例写法。

## 方案

只调用例的等待与装配，不改业务代码、不改断言集合（与任务边界一致）：

1. `tests/ui/migration-red.test.mjs`：新增 `f_startFight(page)` 容错助手——`[data-action="fight"]` 在场才点（点击限时 2 秒、失败容忍），随后等 `[data-action="speed"]` 出现确认离开准备态（手动开战与倒计时自动开战两条路径都覆盖）；仅第 23 关的 `testFiveStarMergeStats` 改用该入口。第 1 关的两个用例（样板一/样板二）不受影响不改动：教程关倒计时挂起，「迎战」按钮不会自动消失。
2. `tests/ui/battle.test.ts`：`testWinLevel1PersistenceCodexParent` 的 Boss 过场「迎战 ▷」点击改为有限时长（1.5 秒）容错点击，错过窗口由自动迎战接管；该用例的 `fight.click()`（第 315 行）在教程关不受倒计时影响，不改。
3. 残余同型点位（发字「继续」的 8 秒窗口无条件点击、general-stats-migrated.test.mjs 第 2 关迎战点击、campaign 等文件）不在本单扩大改动，建议单独登记统一收敛（见 README EXPECT-03）。

**开源选型（REQ-20260909-015）**：本单为测试等待与装配修订，未引入任何新依赖，无需 licenses.md。

## 风险与边界

- 修订后用例的断言集合零变化：5 星用例的属性断言、合成断言，battle 用例的通关/持久化断言全部保留。
- `f_startFight` 的点击 `.catch` 只容忍「倒计时到点按钮消失」这一种竞速；若按钮在场却因真实缺陷点不动，倍速按钮的等待（5 秒）仍会失败，不会把业务缺陷吞成绿。
- 验收口径是「并发负载下重复运行全过 + ATB 逐条口径通过」，已完成（数据见 test-cases.md 执行记录）；当日实跑环境的负载强度无法完全复原，以 CPU 节流 A/B 作为等效对照。
- 本单修订与 REQ-20261217-001（改 `__idiomObservation` 命名、preview/、eslint 配置）无交集，未触碰其范围；BUG-20261217-003 停放工作区的文件改动亦未触碰。
