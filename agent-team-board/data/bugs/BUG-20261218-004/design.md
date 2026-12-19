# 设计 — BUG-20261218-004 全量测试重跑转通过：迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261217-002（`atb list` 核验真实存在）。登记失败用例的无条件迎战点击由 098bd8e「fix: 将所有 export 用例完整迁移为浏览器 UI 测试 BUG-20261217-002」迁入本文件时写成（`git log -S 'data-action="fight"'` 定位；该提交同时迁入同文件的另两条用例）。用例写法与 BUG-20261218-003 的两条失败用例同型——都在「到点自动推进」的窗口里无条件点击一个会按时消失的按钮。

## 根因分析

结论先行：**与 BUG-20261218-003 同源，是（a）用例自身的等待条件不稳，不是（b）业务偶发缺陷**。本单直接复用 003 的根因结论与实验证据（其 design.md 根因分析 1–6 条），不在本单从零重查；本单补充的工作是把该结论对本文件本用例逐点核对完毕，证据分级标注如下。

1. 【日志证实】失败形态与时长。fulltest-2026-12-18T03-55-24-898Z.log not ok 24：call log 全程只有 `waiting for locator('[data-action="fight"]')`——按钮 30 秒内从未出现（若只是禁用会出现 "element is not enabled"）；用例总时长 35.2 秒 ≈ 前置操作约 5 秒 + 30 秒超时；堆栈定位 `testMigratedLuxunSpellCurve (general-stats-migrated.test.mjs:122:49)`。该文件自被测提交 1e8a8dd 至本单工作区基线（16c1e81）零变化（`git diff 1e8a8dd HEAD -- tests/ui/general-stats-migrated.test.mjs` 为空），日志失败行与当前源码第 122 行逐字对应。
2. 【源码证实】本用例确为「非教程关倒计时运行 + 无条件点迎战按钮」：
   - 用例装配：openings 夹具固定第 2 关（`general-stats-migrated.test.mjs:78-88` 存档 `maxUnlockedLevel: 2`）——第 2 关 ≠ 第 1 关，不满足教程挂起条件。
   - 挂起条件仅教程关：`assets/scripts/ui/GameController.ts:107-109` `get tutorial() { return this.session?.levelNo === 1 && !this.guideStarted; }`；`GameController.ts:227-231` prep 态 `if (!this.tutorial && !this.suspended) s.step(dt)`（注释明示「准备 / 发字暂停 / Boss 过场走真实时间」§4.6）。
   - 倒计时 3 秒自动开战：`assets/resources/config/balance.json:96` `prep.countdownSec: 3`；`assets/scripts/battle/BattleCore.ts:206` `this.prepLeft = opts.balance.prep.countdownSec`；`BattleCore.ts:304-308` prep 态 `prepLeft -= dt; if (this.prepLeft <= 0) this.beginFight()`（需求 v2.0 §3.1「[准备 3 秒]」）。
   - 按钮生命周期：`preview/main.ts:387-397` `#hud-controls` 仅在 `s.state === "prep"` 渲染 `[data-action="fight"]`（文案「开始守关」），离开 prep 即整体替换为暂停/倍速按钮——按钮消失 = 自动开战按设计发生。
   - 窗口算账：用例点击迎战前快进虚拟时长 = 8×`runFor(20)` + 2×`runFor(900)` = 2040ms；3 秒倒计时剩余约 960ms 墙钟，且 003 已实验证实 `clock.install` 的虚拟时钟随真实时间自走（其 design.md 第 3 条），前置操作的真实耗时同时消耗窗口。高负载下这段墙钟被拖过窗口，按钮被移除，第 122 行无条件 `click()` 等满 30 秒。
3. 【复用证实 + 本单实证】时钟自走性质由 003 的实验证实（其 design.md 第 3 条）；12 倍 CPU 节流 A/B 复现由 003（5 星用例，36.3 秒同形态失败）与本单（2026-12-18 续跑，陆逊用例：原版+节流复现 30 秒 `waiting for locator('[data-action="fight"]')` 失败、36.5 秒；修订版+同条件节流 7.7 秒通过）各自完成，机制对本单点位成立。
4. 【核查证实】同文件另两条用例无同型点位（明细见 test-cases.md 影响说明）：升星节点用例不进战斗；周瑜用例点的是关卡面板「开始守关」按钮（`preview/main.ts:264` `data-action="start"`，主界面按钮，无倒计时竞速），进关后不再点击任何会自动消失的按钮，其快照断言不受自动开战影响。

## 方案

只调用例的等待与装配，不改业务代码、不改断言集合（与任务边界一致）：

1. `tests/ui/general-stats-migrated.test.mjs`：新增文件级 `f_startFight(page)` 容错助手（与 003 在 migration-red.test.mjs 新增的实现同口径）——`[data-action="fight"]` 在场才点（点击限时 2 秒、失败容忍），随后等 `[data-action="speed"]` 出现确认离开准备态（手动开战与倒计时自动开战两条路径都覆盖）；仅「迁移：2★ 陆逊…」（`testMigratedLuxunSpellCurve`）的第 122 行改用该入口。另两条用例不受影响不改动。
2. 共享 helper 建议（本单不实施）：`f_startFight` 与 003 修订的 battle.test.ts「迎战 ▷」1.5 秒限时容错点击适合抽成 tests/ui/support 下的共享 helper（如 `support/fight.mjs`），但本单不动 003 已修订的两个文件（避免两边冲突）；建议随 003 EXPECT-03 的「测试对自动推进窗口的无条件点击」统一收敛条目一并抽取，届时三个文件一起改用。
3. 残余同型点位（发字「继续」8 秒窗口无条件点击等）沿用 003 EXPECT-03 的清单与建议，本单不扩大改动。

**开源选型（REQ-20260909-015）**：本单为测试等待与装配修订，未引入任何新依赖，无需 licenses.md。

## 环境记录（2026-12-18，refine-7 记录阻断，refine-8 续跑记录恢复）

本单测试验证在分析期间被依赖环境阻断，事实记录如下（refine-7 阶段均为只读观察，未做任何修复动作）：

- 项目 bin `scripts/serve-preview.ts:1` shebang 为 `#!/usr/bin/env -S node --experimental-strip-types`（1e8a8dd 被测提交时已是该形态）；UI 用例预览启动（tests/ui/support/preview.mjs `i_startPreviewDev`）经 litenvi-node `lite-cmd-node` 的虚拟 npm 安装执行该 bin。
- 源码版 litenvi-node（/Users/adichou/Documents/src/litenvi-node，版本号同为 1.2.0）的 `lite-cmd-node.mjs:835` 已支持该 shebang（`typescriptNode` 正则）；npm 发布版 1.2.0（registry tarball）的同文件 :830-836 无该分支，bin 执行报「lite-cmd-node：bin 仅支持标准 Node shebang 或 #!/bin/sh」退出 1。
- 提交 eb88435（2026-12-17，人工作业）已把依赖从 `file:../litenvi-node` 改为 registry `"1.2.0"`，但主仓 node_modules 一直保留着此前的源码链接实装；2026-12-18 12:29 主仓 node_modules 被重装（时间戳与 node_modules/.package-lock.json 均为 12:29，非本代理所为），按已提交锁文件装成 registry 版，缺口就此暴露——今日 03:55 全量测试（51 例 49 过）仍在可用实装上运行，12:30 本单首次试跑即报上述错误，两侧事实相互印证。
- 影响面：所有经 `i_startPreviewDev` 的 UI 用例（不止本单文件）。属 litenvi-node 发布版相对项目 bin 的能力缺口（v2 GAP 口径），且修复动作超出本单授权（主仓只读、依赖链接与 package.json/lock 不得改），已按流程 `refine hold` 等待人工处置；hold 同时问明是否允许「本工作区局部 node_modules 覆盖」用于补跑验证。
- lint 不经 litenvi-node，已用当前 node_modules 的 atb-eslint-plugin 实跑通过（0 错 0 警）。

### 处置结果（2026-12-18，refine-8，人工答复已登记看板）

- 重装原因（人工侧已查明）：12:29 的主仓 node_modules 重装是 BUG-20261217-003 合回 dev 后 ATB 的依赖安装步骤所致（按已提交锁文件装成 registry 版），非本单任何代理所为；该依赖安装步骤会覆盖本地调试链接的问题已在 ATB 仓库登记 BUG-20261218-005 跟进。
- 人工答复 q1 选 A：把主仓 node_modules/litenvi-node 恢复为指向 /Users/adichou/Documents/src/litenvi-node 的本地调试链接（不采用 B 等 litenvi-node 发版）；调度员已用 `atb deps debug` 把 litenvi-node 与 atb-eslint-plugin 两条链接重建完毕。答复 q2：不适用，无需在工作区建局部 node_modules 覆盖；若再遇主仓依赖被换回 npm 版，不自行改动主仓或建局部覆盖，如实带回。
- 续跑时只读核实（未做任何改动）：主仓 `node_modules/litenvi-node` 与 `node_modules/atb-eslint-plugin` 均为相对符号链接 `../../litenvi-node`、`../../atb-eslint-plugin`，解析到 /Users/adichou/Documents/src/ 下的本地源码目录（litenvi-node 1.2.0 type: module，`lite-fs.mjs`/`lite-browser.mjs` 子路径自工作区导入成功）；本工作区无自己的 node_modules，依赖经共享链接 `idiom-defense-worktrees/node_modules`（指向主仓 node_modules）解析，无需任何局部覆盖。

## 复核记录（2026-12-19，refine-3，run-20261219-084914-ff42）

条目于 12-18 15:17 被人工驳回退回待接受、12-19 07:25 重新接受后重排分析，本轮为停放现场复核（零代码改动）：

1. 停放现场核实：工作区分支 `atb/BUG-20261218-004`（基线 16c1e81）上文档提交 169d920 与用例修订提交 24787be 完整在位，工作区干净；`f_startFight`（tests/ui/general-stats-migrated.test.mjs:33-39，调用点 :138）与本文档方案第 1 条逐字一致，断言集合零变化。
2. 引用代码事实在当前 HEAD 重验成立：`assets/resources/config/balance.json:96` `prep.countdownSec: 3`；`assets/scripts/ui/GameController.ts:108` 教程挂起条件；`preview/main.ts:388-391` `#hud-controls` 仅 prep 态渲染 fight 动作按钮。
3. 环境复核（只读，未改动主仓）：主仓 node_modules 于 12-19 02:16 再次被重装（REQ-20261218-002 发布工作合回后 ATB 依赖安装步骤所致，与 BUG-20261218-005 登记的机制相同），litenvi-node 与 atb-eslint-plugin 两条调试链接再次被冲掉、现为 registry 安装目录。本次未构成阻断：registry 发布版 litenvi-node 1.3.0 的 `lite-cmd-node.mjs:835` 已包含 `typescriptNode` shebang 分支（refine-7 遇到的发布版缺口已随上游发版解决），UI 用例预览可直接启动。按人工既有答复口径（q2），未自行重建链接或建局部覆盖；链接是否恢复由调度员按既有约定处理。
4. 重跑验证（结果见 test-cases.md 执行记录 12-19 复核行）：`npm run lint` 0 错 0 警；逐条口径 1/1 pass（2.5 秒）；整文件 3/3 pass（6.4 秒）。12-18 的并发负载与 CPU 节流 A/B 记录继续有效，本轮未重做（机制证据已由 003 与本单各自实证一次，见根因分析第 3 条）。
5. 与 REQ-20261218-001（统一测试文件为 TypeScript）的关系：本单修订落在 .mjs 测试文件上；该需求后续把 tests/ui 的 .mjs 迁为 .ts 时，须把 `f_startFight` 的「prep 窗口在场才点 + 等倍速按钮确认离开准备态」容错口径原样随迁，不得在转换中退回无条件点击。转换属该需求范围，本单不做。

## 实施记录（2026-12-19，开发轮，run-20261219-030）

- 零代码改动：停放工作区分支 `atb/BUG-20261218-004` 已含用例修订（原 24787be），并已合并 dev（b34dff2）；期间 REQ-20261218-001 把 tests/ui 的 .mjs 统一迁为 .ts，本单修订已按 design.md 复核记录第 5 条口径原样随迁——`f_startFight`「prep 窗口在场才点（限时 2 秒、失败容忍）+ 等倍速按钮确认离开准备态」完整保留在 `tests/ui/general-stats-migrated.test.ts:34`，唯一调用点 `:141`（`testMigratedLuxunSpellCurve`），断言集合零变化，工作树干净。
- 验证（结果见 test-cases.md 执行记录 12-19 开发轮三行）：`npm run lint` 0 错 0 警；关联用例 1/1 pass；整文件 3/3 pass。.ts 统一后用例需按项目 `test` 脚本口径经 `--import tsx` 装载运行（裸 `node --test` 不识别 .ts 扩展，属装载方式差异）。
- 12-18 的并发负载与 CPU 节流 A/B 记录继续有效（机制已由 003 与本单各自实证，见根因分析第 3 条），本轮未重做。

## 风险与边界

- 修订后用例的断言集合零变化：一阶（G_LUXUN/level 1/2★/atk 40/spell/300/攻速 1.22）与二阶（level 2/atk 56/spell/300/攻速 1.22×1.15）deepEqual 断言逐字保留。
- `f_startFight` 的点击 `.catch` 只容忍「倒计时到点按钮消失」这一种竞速；若按钮在场却因真实缺陷点不动，倍速按钮的等待（5 秒）仍会失败判红，不会把业务缺陷吞成绿。
- 验收口径是「ATB 逐条 + 整文件 + 并发负载重复 + CPU 节流 A/B」；四项已于续跑（refine-8，环境恢复后）全部实跑通过，命令与结果在 test-cases.md 执行记录中逐条列明，A/B 的临时实验文件已删除。
- 本单与并行收尾的 BUG-20261217-003（package.json、src/index.ts 删除、tsconfig.json、PuzzleCore.ts、根 README.md）无交集，未触碰其范围；003（BUG-20261218-003）停放工作区的文件改动亦未触碰。
- 与 BUG-20261218-003 的关系（同源同口径、文件不重叠）：两条是同一用例时序缺陷的两个暴露点，修法同口径（prep 窗口内按钮在场才点 + 等倍速按钮确认离开准备态）；003 修订的是 tests/ui/migration-red.test.mjs 与 tests/ui/battle.test.ts，本单只改 tests/ui/general-stats-migrated.test.mjs，三者互不重叠，无合并冲突面。003 的停放工作区（/Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261218-003）与其条目文档本单只读未动。`f_startFight` 抽成 tests/ui/support 共享 helper 的建议保留（README EXPECT-03），本单不实施。
