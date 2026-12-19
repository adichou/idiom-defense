# 用例 — BUG-20261218-004 全量测试重跑转通过：迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300

## 用例统计

- 总数：修订既有用例 1 条（`tests/ui/general-stats-migrated.test.mjs` 的 `testMigratedLuxunSpellCurve`），新增用例 0 条，登记红灯用例 0 条。
- 本单性质：偶发假败的用例时序缺陷（根因见 design.md，与 BUG-20261218-003 同源），无新增业务行为，交付物即修订后的用例本身；因此不登记红灯用例，`refine done` 走 `--no-red-tests`。原因（具体）：失败条件是负载型竞速——要在当前 dev 上写出稳定红灯，必须故意耗尽第 2 关的 3 秒准备窗口（固定睡眠或人为注入故障），属规则禁止的凑红灯手段；改以「CPU 节流 A/B 实验 + 并发负载重复运行」作为等效验证（003 已用同款 A/B 在同源 5 星用例上证实机制），两项已在续跑中补齐实跑：12 倍节流下原版复现登记失败、修订版同条件通过，负载 5 轮目标用例全过（见执行记录）。文档内不保留 code-ref-js 引用。
- 修订原则：只调等待与装配，断言集合零变化（逐条核对过：一阶 G_LUXUN/level 1/2★/atk 40/spell/300/攻速 1.22 与二阶 level 2/atk 56/spell/300/攻速 1.22×1.15 的 deepEqual 断言逐字保留）。

### 影响说明（按被改动的迎战入口反查全部调用点；跨文件反查沿用 003 条目影响说明，本单只补本文件）

入口：`[data-action="fight"]`（迎战/开始守关按钮，仅 prep 态渲染，倒计时 3 秒到点自动开战）——003 条目已反查全部测试文件（其影响说明入口 1 表格），其中本文件被列为「同型暴露、超 003 边界不改动」，本单即该点的收敛：

| 用例 | 实际文件/方法与位置 | 关卡与教程态 | 是否受影响与处置 |
| --- | --- | --- | --- |
| 迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300 | tests/ui/general-stats-migrated.test.mjs `testMigratedLuxunSpellCurve`（原第 122 行点击，日志 not ok 24 堆栈 :122:49） | 第 2 关（openings 夹具），非教程，倒计时运行；点击前已快进约 2.04 秒虚拟时长，剩余窗口约 1 秒墙钟 | 受影响（本单登记失败点）。修订为 `f_startFight` 容错入口 |
| 迁移：周瑜固定星级属性跨关一致 | 同文件 `testMigratedZhouyuFixedStats`（修订后第 187 行 `getByRole('button', { name: /开始守关/ })`） | 第 6/9 关，非教程 | 不受影响：该按钮是关卡面板的「开始守关」（`preview/main.ts:264` `data-action="start"`，主界面按钮，无倒计时竞速），非 prep 态迎战按钮；进关后用例只做字块点击、上阵与快照读取，不点击任何会自动消失的按钮，拼词与上阵在自动开战后仍可用（003 的 5 星用例在战斗中拼「过五关斩六将」并上阵即先例），快照断言不受开战影响 |
| 迁移：第 6/16/23 关结识周瑜/岳飞/项羽，26–30 关无新解锁武将 | 同文件 `testMigratedStarUnlockNodesAndFinalLevels` | 不进战斗（仅关卡面板文案断言） | 不受影响 |
| 003 已修订两文件（migration-red 5 星用例、battle 首关通关持久化）及其他文件的迎战/过场点击 | 见 BUG-20261218-003 条目 test-cases.md 影响说明 | — | 沿用其结论；本单不动该两文件，共享 helper 抽取建议见 README EXPECT-03 |

同文件其他 unconditional 点击排查：文件内另有的 `clock.runFor` 前后点击均为字块/手牌/格位/拖拽/合成选择（`data-tile`、`.hcard`、`.grid-slot`、`.merge-pick` 按钮），不随任何倒计时窗口消失（战斗中同样可用），无本型风险。

### 执行记录（ATB 口径；均在条目工作区执行；2026-12-18 续跑 refine-8 补齐，2026-12-19 refine-3 复核重跑末三行，环境情况见 design.md 环境记录与复核记录）

| 命令 | 结果 |
| --- | --- |
| `npm run lint`（= `eslint . --max-warnings 0`） | 通过（退出码 0，0 错误 0 警告；插件解析为本地源码版 `/Users/adichou/Documents/src/atb-eslint-plugin/scripts/config.mjs`，经 `import.meta.resolve('atb-eslint-plugin/config.mjs')` 核实） |
| `node --test --test-name-pattern '^迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300$' tests/ui/general-stats-migrated.test.mjs` | 通过（1/1 pass，0 fail，用例本体 2.6 秒） |
| `node --test tests/ui/general-stats-migrated.test.mjs`（整文件 3 例回归） | 通过（3/3 pass，0 fail，无其他用例红；总时长 6.2 秒） |
| 并发负载（另起 3 个无 fight 点击的 UI 测试进程 home.test.ts / save.test.ts / long-idiom.test.ts，与本用例共 4 进程同时跑）重复 5 轮 | 通过（5/5 轮目标用例 pass；20 个进程退出码全 0，负载进程亦无红） |
| CPU 节流 A/B（12 倍节流 `Emulation.setCPUThrottlingRate`，临时实验文件跑完即删） | **A/B 分明**：A 侧 git HEAD 原版+节流复现登记失败（`locator.click: Timeout 30000ms exceeded.`，call log 全程 `waiting for locator('[data-action="fight"]')`，总时长 36.5 秒，与本单登记日志同形态同误差范围）；B 侧修订版+同条件节流通过（1/1 pass，7.7 秒）。两份临时文件与各自源版本 diff 仅标题改名与节流注入（注入点均为目标用例 `i_installClock` 之后），断言未动，已删除 |
| `npm run lint`（12-19 复核，refine-3） | 通过（退出码 0，0 错误 0 警告；主仓 node_modules 已于 12-19 02:16 重装为 registry 版，atb-eslint-plugin 1.3.0，见 design.md 复核记录第 3 条） |
| `node --test --test-name-pattern '^迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300$' tests/ui/general-stats-migrated.test.mjs`（12-19 复核） | 通过（1/1 pass，0 fail，用例本体 2.5 秒；litenvi-node 1.3.0 npm 实装，预览启动正常） |
| `node --test tests/ui/general-stats-migrated.test.mjs`（12-19 复核整文件回归） | 通过（3/3 pass，0 fail，总时长 6.4 秒） |
| `npm run lint`（12-19 开发轮，run-20261219-030；文件已随 REQ-20261218-001 迁为 .ts，修订随迁完整：`f_startFight` 定义 tests/ui/general-stats-migrated.test.ts:34、调用点 :141，断言零变化） | 通过（退出码 0，0 错误 0 警告） |
| `node --import tsx --test --test-name-pattern '^迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300$' tests/ui/general-stats-migrated.test.ts`（12-19 开发轮；.ts 统一后按项目 `test` 脚本同款 `--import tsx` 装载，裸 `node --test` 对 .ts 报 ERR_UNKNOWN_FILE_EXTENSION，属装载方式差异非用例问题） | 通过（1/1 pass，0 fail，用例本体 1.7 秒） |
| `node --import tsx --test tests/ui/general-stats-migrated.test.ts`（12-19 开发轮整文件回归） | 通过（3/3 pass，0 fail，总时长 4.9 秒） |

说明：并发负载的 3 个伴跑文件特意选了不点击迎战按钮的用例（home/save/long-idiom），避免把同文件族其他已知潜在竞速点（003 EXPECT-03 清单）的偶发红混进本单的负载读数；A/B 两侧各单跑一次，不与其他负载并发。

## 具体用例

### EXPECT-01 用例不再依赖「倒计时窗口内点完按钮」

#### 正常流程

##### SC-01 第 2 关开战入口容错（修订 testMigratedLuxunSpellCurve）

- 对应预期行为：EXPECT-01；单号：BUG-20261218-004。
- 前置数据：存档 `maxUnlockedLevel: 2`，开局夹具固定第 2 关牌面（火烧连营/忍辱负重，idioms LX01/LX02，既有 openings 装配不变）。
- 真实入口操作：进第 2 关 → 两轮真实拼词（火烧连营、忍辱负重）→ 点选手牌上阵格位 4、格位 3 → `f_startFight`：迎战按钮在场才点（限时 2 秒、失败容忍），不在场即视为倒计时已自动开战 → 等倍速按钮出现确认离开准备态 → 场上场上拖拽合成（留 B 位）→ 读快照。
- 预期（断言集合与修订前逐字一致）：一阶 `G_LUXUN/level 1/star 2/atk 40/spell/300`、攻速 1.22（1e-9 容差）；二阶 `level 2/atk 56/spell/300`、攻速 1.22×1.15（1e-9 容差）。
- 实际文件/方法：tests/ui/general-stats-migrated.test.mjs `testMigratedLuxunSpellCurve`（新增文件级 `f_startFight` 助手，仅此用例改用）。
- 执行结果：已补跑全过（2026-12-18 续跑）：ATB 逐条 1/1 pass、整文件 3/3 pass、并发负载 5/5 轮 pass、12 倍节流 A/B 原版红/修订版绿；lint 0 错 0 警。命令与明细见执行记录。

#### 异常流程

##### SC-02 按钮在场却点不动不得吞错（反例守卫）

- 对应预期行为：EXPECT-01；单号：BUG-20261218-004。
- 说明：`f_startFight` 的点击 `.catch` 只容忍「倒计时到点按钮消失」这一种竞速；若按钮因真实缺陷不可点击，倍速按钮的 5 秒等待仍会失败判红，不会把业务缺陷吞成绿。该性质由修订代码结构保证（等待倍速按钮是唯一出口），与 003 SC-03 同一口径；未单独造故障注入用例：业务代码零改动且既有断言已覆盖各状态，豁免专用用例。

### EXPECT-02 业务行为保持规格口径，本单不改业务代码

豁免专用用例：准备 3 秒自动开战（§3.1）、倒计时仅教程关挂起均为既有规格行为，已由 SC-01 修订用例的既有断言链（合成二阶属性、拖拽合成选择）实跑覆盖（补跑后）；本单未改动任何业务源码（`git status` 仅 tests/ui/general-stats-migrated.test.mjs 与条目文档）。

### EXPECT-03 同文件无其他同型点位；共享 helper 建议

未覆盖范围：共享 helper 抽取（support/fight.mjs）不在本单实施，随 003 EXPECT-03 的统一收敛条目处置（见 README EXPECT-03 与 design.md 方案第 2 条）；同文件另两条用例经反查无同型点位（见影响说明），无需修订。另：本单修订落在 .mjs 测试文件上，tests/ui 的 .ts 统一迁移属 REQ-20261218-001 范围，本单不做；迁移时须把 `f_startFight` 的「prep 窗口在场才点 + 等倍速按钮确认离开准备态」容错口径原样随迁，不得退回无条件点击（见 design.md 复核记录第 5 条）。
