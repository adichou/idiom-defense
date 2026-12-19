# BUG-20261218-004 全量测试重跑转通过：迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T03:55:33.195Z
- 分析：refine-7（2026-12-18，run-20261218-123006-dd73；与 BUG-20261218-003 同源，根因结论直接复用该单分析，本单只核对并修订本文件用例；因依赖环境阻断 refine hold 等人工作答）→ refine-8（2026-12-18，run-20261218-124229-34e7；按人工答复续跑，补齐全部测试验证后收尾，验证结果见 test-cases.md 执行记录）→ refine-3（2026-12-19，run-20261219-084914-ff42；条目经人工驳回重排后复核续办：只读复核停放现场与引用代码事实在当日环境成立，重跑 lint 与关联用例全过，结论不变、零代码改动；上轮 litenvi-node 发布版缺口已随 1.3.0 发版解决，详见 design.md「复核记录」）

## 问题现象

- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）
看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。

- 转通过用例：迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300
- 所在测试文件：tests/ui/general-stats-migrated.test.mjs（`testMigratedLuxunSpellCurve`，失败点为原第 122 行的「开始守关」迎战按钮点击）
- 首轮错误：`locator.click: Timeout 30000ms exceeded.`，call log 全程只有 `waiting for locator('[data-action="fight"]')`——按钮在 30 秒内从未出现（不是「找到了点不动」）。
- 当次运行：fulltest-2026-12-18T03-55-24-898Z.log（not ok 24），被测提交 1e8a8dddb804c11853f06fd11a700202a507827a；用例总时长 35.2 秒 ≈ 前置操作约 5 秒 + 30 秒点击超时。
- 重跑转通过轮次：第 1 轮。

与 BUG-20261218-003 的关系：同一根因的另一个暴露点。003 的分析在其 EXPECT-03 中已把「general-stats-migrated.test.mjs 第 122 行（第 2 关，非教程关）的迎战点击」列为同型残余暴露点，本单正是该点。两者失败形态完全一致（30 秒 `waiting for locator('[data-action="fight"]')`），只是发生在不同文件的不同关卡。

发生条件：全量测试运行期间机器上有多个子代理并发跑测试进程，页面主线程与驱动往返被拖慢，用例在点击迎战前的两轮拼词（含 2×900ms 快进）与两次上阵动作延迟耗尽了剩余准备窗口；单跑与负载低时通过（重跑即转通过的原因）。

## 复现步骤

原用例偶发、依赖机器负载，不编造稳定复现结果；触发时序与已知条件如下：

1. 准备：dev 工作区、修订前的原用例（本单修订前 `tests/ui/general-stats-migrated.test.mjs` 的 `testMigratedLuxunSpellCurve`）。
2. 按用例原步骤执行：开局夹具固定第 2 关牌面 → 点「第2关，可挑战」→ 点关卡面板「开始守关」进关 → 拼火烧连营、忍辱负重两轮（每轮字块点击 + `clock.runFor(900)`）→ 两次点选上阵（格位 4、格位 3）→ 读快照断言一阶属性 → 点击 `[data-action="fight"]`。
3. 时序条件：第 2 关非教程关，准备倒计时不挂起（挂起条件仅 `levelNo === 1 && !guideStarted`）。用例在点击迎战前已快进约 2 秒虚拟时长（8×20ms + 2×900ms），3 秒倒计时（`prep.countdownSec: 3`）剩余约 1 秒墙钟；且 `clock.install` 的虚拟时钟随真实时间自走，前置操作的真实耗时同时消耗窗口。负载把这段墙钟拖过剩余窗口后，倒计时到点自动开战，迎战按钮被暂停/倍速按钮顶掉，第 122 行的无条件 `click()` 等满 30 秒假败。
4. 确定性复现方法（已实跑，见 test-cases.md 执行记录）：注入页面级 CPU 节流模拟负载——`page.context().newCDPSession(page)` 后 `Emulation.setCPUThrottlingRate { rate: 12 }`，其余步骤与原用例完全一致，不改断言。本单已在陆逊用例上完成 A/B：原版+节流复现出与登记日志同形态的失败（`Timeout 30000ms exceeded` + 全程 `waiting for locator('[data-action="fight"]')`，36.5 秒），修订版同条件通过；003 亦已在 5 星用例上用同一方法复现出同款失败（36.3 秒）。

## 期望行为

### EXPECT-01 用例不再依赖「倒计时窗口内点完按钮」

修订后的用例对迎战按钮做容错处理（只调等待与装配，断言集合零变化）：按钮在场才点（点了即提前开战），不在场即倒计时已自动开战；两种路径最后都等倍速按钮出现，确认对局已离开准备态。修法沿用 003 在 migration-red.test.mjs 新增的 `f_startFight` 口径，本单在 general-stats-migrated.test.mjs 内新增同名助手并让「迁移：2★ 陆逊…」改用该入口。已实施，见 test-cases.md。

### EXPECT-02 业务行为保持规格口径，本单不改业务代码

「准备 3 秒到点自动开战」（需求 v2.0 §3.1 单局时间轴「[准备 3 秒]」，`assets/resources/config/balance.json` `prep.countdownSec: 3`，`BattleCore.step` prep→beginFight）与「倒计时仅新手引导挂起」（`GameController.tick` 仅 `levelNo === 1 && !guideStarted` 挂起）均为规格内行为。日志与 003 的实验均未发现业务偶发缺陷：按钮消失恰是自动开战按设计发生。本单零业务源码改动。

### EXPECT-03 同文件无其他同型点位；建议抽共享 helper 统一收敛

核查了 tests/ui/general-stats-migrated.test.mjs 全部 3 条用例（明细见 test-cases.md 影响说明）：除第 122 行外无其他「在自动推进窗口内无条件点击会消失按钮」的写法——另两条用例要么不进战斗（升星节点面板检查），要么只点关卡面板的「开始守关」按钮（`data-action="start"`，主界面按钮，无倒计时竞速）且其后不依赖任何会自动消失的按钮。建议（不在本单实施）：把 `f_startFight` 抽为 tests/ui/support 下的共享 helper，供 003 修订的 migration-red.test.mjs、battle.test.ts（限时容错点击）与本文件后续统一复用，避免三处重复定义；该抽取应随 003 的 EXPECT-03「测试对自动推进窗口的无条件点击」统一收敛条目一并做，本单不动 003 已修订的两个文件。

### 界面设计

不涉及界面改动（纯测试等待与装配修订，业务代码零改动）。

#### 界面展示

不涉及界面改动。

## 验收说明

1. ATB 逐条口径：修订用例通过（1/1 pass；命令与结果见 test-cases.md 执行记录，2026-12-18 续跑实跑）。
2. 整文件回归 3/3 通过；并发负载（另起 3 个 UI 测试进程，与本用例共 4 进程同时跑）下本用例重复 5 轮全过，20 个进程退出码全 0。
3. CPU 节流 A/B：12 倍节流下原版用例复现登记失败（30 秒 `waiting for locator('[data-action="fight"]')`，36.5 秒）、修订版同条件通过（7.7 秒）；临时实验文件跑完即删，工作区只保留修订版。
4. lint：`npm run lint`（eslint . --max-warnings 0）0 错误 0 警告；插件经共享链接解析为本地源码版 `/Users/adichou/Documents/src/atb-eslint-plugin/scripts/config.mjs`。
5. 环境记录：本单分析期间主仓 node_modules 于 12-18 12:29 被重装为 npm 发布版 litenvi-node 1.2.0，其 lite-cmd-node 不支持本项目 bin 的 `#!/usr/bin/env -S node --experimental-strip-types` shebang（源码版已支持），所有 UI 用例预览启动失败，测试验证一度被阻断，曾按 litenvi 能力缺口流程 refine hold 等待人工处置。人工答复选 A：恢复主仓本地调试链接；重装本身是 BUG-20261217-003 合回后 ATB 依赖安装步骤所致（ATB 仓库已登记 BUG-20261218-005 跟进），链接（litenvi-node 与 atb-eslint-plugin 两条）已由调度员重建，续跑时已核实主仓两条链接与工作区经共享链接的解析全部指向本地源码版，详见 design.md「环境记录」。
