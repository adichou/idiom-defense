# 用例 — BUG-20261218-003 全量测试重跑转通过：5 星关羽真实合成后逐阶应用攻击力、暴击率和攻速

## 用例统计

- 总数：修订既有用例 2 条（`tests/ui/migration-red.test.mjs` 的 `testFiveStarMergeStats`、`tests/ui/battle.test.ts` 的 `testWinLevel1PersistenceCodexParent`），新增用例 0 条，登记红灯用例 0 条。
- 本单性质：偶发假败的用例时序缺陷（根因见 design.md），无新增业务行为，交付物即修订后的用例本身；因此不登记红灯用例，`refine done` 走 `--no-red-tests`。原因（具体）：失败条件是负载型竞速——要在当前 dev 上写出稳定红灯，必须故意耗尽 3 秒准备窗口（固定睡眠或人为注入故障），属规则禁止的凑红灯手段；改以「CPU 节流 A/B 实验 + 并发负载重复运行」作为等效验证，两项均已完成且通过。文档内不保留 code-ref-js 引用。
- 修订原则：只调等待与装配，断言集合零变化（逐条核对过：5 星用例的一阶/二阶/三阶属性断言、battle 用例的过场文本/通关/波次/持久化断言全部原样保留）。

### 影响说明（按被改动的三个交互入口反查全部测试调用点）

入口 1：`[data-action="fight"]`（迎战/开始守关按钮，仅 prep 态渲染，倒计时 3 秒到点自动开战）：

| 用例 | 实际文件/方法与位置 | 关卡与教程态 | 是否受影响与处置 |
| --- | --- | --- | --- |
| 5 星关羽真实合成后逐阶应用攻击力、暴击率和攻速 | tests/ui/migration-red.test.mjs `testFiveStarMergeStats`（原第 254 行点击） | 第 23 关，非教程，倒计时运行 | 受影响（本单登记失败点）。修订为 `f_startFight` 容错入口 |
| 首关通关持久化 | tests/ui/battle.test.ts `testWinLevel1PersistenceCodexParent`（第 315 行点击） | 第 1 关，教程态倒计时挂起，按钮不会自动消失 | 不受影响，不改 |
| 迁移：周瑜固定星级属性跨关一致等战斗控制面/失败与复活用例 | tests/ui/battle.test.ts 第 129/255 行 | 第 1 关，教程态 | 不受影响，不改 |
| 样板一红灯基线 / 样板二红灯基线 | tests/ui/migration-red.test.mjs 第 111/195 行 | 第 1 关，教程态 | 不受影响，不改 |
| 迁移：2★ 陆逊法术型攻击 40→56 | tests/ui/general-stats-migrated.test.mjs 第 122 行 | 第 2 关（openings level:2），非教程，前置两轮拼词（含 2×900ms 快进）+ 上阵 | 同型暴露（与本单失败点同构）。超出本单两文件边界，不改动，随 EXPECT-03 建议单独登记 |
| 迁移/体力/拼词/战役类用例 | stamina-revive.test.mjs 第 44 行、puzzle.test.ts 第 186 行、puzzle-economy.test.mjs 第 106/237/301 行、kernel-battle.test.mjs 第 237/667 行 | 均第 1 关，教程态倒计时挂起 | 不受影响 |
| 战役 30 关推进 | campaign.test.ts 第 107 行、kernel-battle.test.mjs 第 491–493 行 | 循环内已有 isVisible/isEnabled 守卫 | 不受影响（守卫先例） |

入口 2：`[data-action="skip-boss"]`（Boss 过场「迎战 ▷」，过场 2 秒到点自动迎战，遮罩随状态切换整体移除）：

| 用例 | 实际文件/方法与位置 | 是否受影响与处置 |
| --- | --- | --- |
| 首关通关持久化 | tests/ui/battle.test.ts `testWinLevel1PersistenceCodexParent`（原第 343 行点击） | 受影响（02:03 日志 not ok 51）。修订为 1.5 秒限时容错点击 |
| 30 关均从第 1 波推进到第 20 波并击退 Boss | tests/ui/kernel-battle.test.mjs 第 531–536 行 | 不受影响：已有 600ms 限时容错点击先例（`.click({timeout:600}).then(() => true, () => false)`，注释明示「点击窗口错过也等价通过」），与本单修订同口径 |
| 战役 30 关推进 | tests/ui/campaign.test.ts 第 98 行 `boss.click()` | 同型暴露（2 秒窗口无守卫）。超边界不改动，随 EXPECT-03 建议单独登记 |

入口 3：`[data-action="continue-issue"]`（发字面板「继续」，面板 8 秒到点自动恢复）：

| 用例 | 实际位置 | 判定 |
| --- | --- | --- |
| migration-red `testFiveStarMergeStats` 及样板一 | tests/ui/migration-red.test.mjs 第 142/147/257 行 | 同型残余风险：点击紧跟面板可见检查、窗口 8 秒（2.7 倍于本单窗口），当日日志未发生该点失败；不改动，随 EXPECT-03 建议单独登记 |
| 首关通关持久化 | tests/ui/battle.test.ts 第 345 行 | 同上 |
| 其他文件 | campaign.test.ts 第 100 行、puzzle.test.ts 第 197/216 行、puzzle-economy.test.mjs 第 144 行、kernel-battle.test.mjs 第 157/538 行 | 同上 |

### 执行记录（ATB 逐条口径，均在条目工作区实际执行）

| 命令 | 结果 |
| --- | --- |
| `node --test --test-name-pattern '^5 星关羽真实合成后逐阶应用攻击力、暴击率和攻速$' tests/ui/migration-red.test.mjs` | 通过（ok 1，5.5 秒，退出码 0） |
| `node --import tsx --test --test-name-pattern '^首关通关持久化：引导开战、Boss 过场与守城结算、解锁图鉴与家长模式（A1/§14.2）$' tests/ui/battle.test.ts` | 通过（ok 1，12.9 秒，退出码 0） |
| `node --test tests/ui/migration-red.test.mjs`（全文件回归） | 3/3 通过 |
| `node --import tsx --test tests/ui/battle.test.ts`（全文件回归） | 3/3 通过 |
| 并发负载（另起 4 个 UI 测试进程）下 5 星用例连续 3 遍、首关通关持久化连续 2 遍 | 5/5 通过 |
| CPU 节流 A/B（临时实验脚本，跑完已删）：12 倍节流下原版用例 | 复现登记失败：`locator.click: Timeout 30000ms exceeded … waiting for locator('[data-action="fight"]')`，总时长 36.3 秒，与全量日志形态一致 |
| CPU 节流 A/B：12 倍节流下修订版用例 | 通过 |
| `eslint tests/ui/migration-red.test.mjs tests/ui/battle.test.ts` | 0 错误 0 警告（dev 上 preview/main.ts:1228 的 1 处预存错误归 REQ-20261217-001，与本单无关，未触碰） |
| 2026-12-19 复核（refine-2，条目重新接受后复跑）：两条登记用例、两文件全量回归、两修订文件 eslint | 全部通过：5 星用例 5.5 秒过、首关持久化 14.6 秒过，回归 3/3、3/3，eslint 退出码 0 |
| 2026-12-19 开发上报前复跑（dev 已将两文件改名 .ts，合并 dev 后按新名复跑，`--import tsx`）：`node --import tsx --test --test-name-pattern '^5 星关羽…$' tests/ui/migration-red.test.ts`、`node --import tsx --test --test-name-pattern '^首关通关持久化…$' tests/ui/battle.test.ts`、`npx eslint tests/ui/migration-red.test.ts tests/ui/battle.test.ts` | 全部通过：5 星用例 4.5 秒过、首关持久化 10.3 秒过，eslint 0 错误 0 警告 |

## 具体用例

### EXPECT-01 用例不再依赖「倒计时窗口内点完按钮」

#### 正常流程

##### SC-01 第 23 关开战入口容错（修订 testFiveStarMergeStats）

- 对应预期行为：EXPECT-01；单号：BUG-20261218-003。
- 前置数据：存档 `maxUnlockedLevel: 23`，开局夹具固定第 23 关牌面（既有 openings 装配不变）。
- 真实入口操作：进关 → 两轮真实拼词与上阵（桃园结义→格位 7、单刀赴会→格位 9）→ `f_startFight`：迎战按钮在场才点（限时 2 秒、失败容忍），不在场即视为倒计时已自动开战 → 等倍速按钮出现确认离开准备态 → 倍速 → 推进至发字面板点继续 → 拼过五关斩六将上阵 → 两次场上拖拽合成（留 B 位）。
- 预期（断言集合与修订前逐字一致）：一阶 5★ 关羽 atk 100/暴击 0.06；二阶 atk 140/暴击 0.26/攻速 1.265；三阶 atk 224/暴击 0.56/攻速 1.518。
- 实际文件/方法：tests/ui/migration-red.test.mjs `testFiveStarMergeStats`（新增文件级 `f_startFight` 助手，仅此用例改用）。
- 执行结果：ATB 口径通过；负载下 3/3；12 倍 CPU 节流下通过（原版同条件复现登记失败）。

##### SC-02 Boss 过场迎战点击限时容错（修订 testWinLevel1PersistenceCodexParent）

- 对应预期行为：EXPECT-01；单号：BUG-20261218-003。
- 前置数据：默认新档第 1 关。
- 真实入口操作：引导拼词上阵开战 → 自动对局循环推进至 Boss 登场 → 读过场文本做 4 项既有断言 → 「迎战 ▷」按钮 1.5 秒限时容错点击（错过窗口由 2 秒自动迎战接管）→ 循环继续至守城成功。
- 预期（断言集合与修订前逐字一致）：过场显示卫懿公/春秋·卫/一档/玩物丧志；第 1 波打到第 20 波并迎战 Boss；守城成功结算、解锁第 2 关、图鉴与家长模式、存档重读一致等全部保留。
- 实际文件/方法：tests/ui/battle.test.ts `testWinLevel1PersistenceCodexParent`。
- 执行结果：ATB 口径通过；负载下 2/2；全文件 3/3。与 kernel-battle.test.mjs 第 531–536 行既有先例同口径。

#### 异常流程

##### SC-03 按钮在场却点不动不得吞错（反例守卫）

- 对应预期行为：EXPECT-01；单号：BUG-20261218-003。
- 说明：`f_startFight` 的点击 `.catch` 只容忍「倒计时到点按钮消失」这一种竞速；若按钮因真实缺陷不可点击，倍速按钮的 5 秒等待仍会失败判红，不会把业务缺陷吞成绿。该性质由修订代码结构保证（等待倍速按钮是唯一出口），未单独造故障注入用例：业务代码零改动且既有断言已覆盖各状态，豁免专用用例。

### EXPECT-02 业务行为保持规格口径，本单不改业务代码

豁免专用用例：准备 3 秒自动开战（§3.1）、Boss 过场 2 秒自动迎战、发字 8 秒自动恢复均为既有规格行为，已由 SC-01/SC-02 修订用例的既有断言链（推进到发字、迎战 Boss、守城成功）实跑覆盖；本单未改动任何业务源码（`git status` 仅两个测试文件），无需新增用例。

### EXPECT-03 同型残余风险单独处置

未覆盖范围：发字「继续」8 秒窗口的无条件点击（两个文件内 5 处 + 其他文件 6 处）、general-stats-migrated.test.mjs 第 122 行第 2 关迎战点击、campaign.test.ts 第 98 行 Boss 过场点击，本单不改（边界限制），已在 README EXPECT-03 与上方影响说明留档，已单独登记 BUG-20261218-005 统一收敛；修复口径可复用本单 `f_startFight` 写法与 kernel-battle 第 531–536 行的限时容错点击先例。
