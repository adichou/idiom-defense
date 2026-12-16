# REQ-20261216-001 迁移游戏行为测试到浏览器 UI 用例

- 创建：2026-12-16T05:05:54.167Z
- 类型：需求（测试体系迁移，AI 完善稿）

## 背景

项目的游戏行为验证分两层：`tests/export/` 下 70 个 node:test 用例直接调用内核（GameSession、PuzzleCore、MergeCore、GameController）的命令接口验证规则；`tests/ui/` 下只有首页与 30 关战役两个浏览器用例。内核用例里约一半场景（拼词、合成、发字、暂停、复活、图鉴、体力）玩家在页面上都能亲手触发；另一部分用例断言的是精确数值与内部时序（轨道 1875px 采样、seed 可复现、召唤亲兵数量），从页面上无法观察。仓库现状还有两处预存破损：package.json 从未声明 `exports` 字段，`import 'idiom-defense'` 自引用解析失败，tests/export 全部用例当前无法加载运行，清单守护用例本来就处于红灯；测试运行时 litenvi-node 1.2.0 的虚拟 bin 执行器拒绝 serve-preview.ts 的 `#!/usr/bin/env -S node --experimental-strip-types` shebang，经虚拟启动的 ui/bin 用例（含既有首页用例）全部无法运行。

## 痛点

1. 玩家可触发的行为缺界面层验证：预览层的点击、拖拽、长按与渲染接线没有用例覆盖，内核用例全绿仍可能漏掉界面事故（历史上发生过「清空按钮无响应而内核用例全绿」）。
2. 验证入口与玩家入口不一致：同一个行为在内核与页面各有一层实现，用例只压住内核层，界面回归靠手工。
3. 测试发现配置与磁盘不一致：`npm test` 只跑 `tests/export/*.test.ts tests/ui/*.test.ts`，`tests/config/*.test.mjs` 与 `tests/bin/*.mjs` 是孤儿入口，不随 `npm test` 执行。
4. 公开门面声明缺失：package.json 无 `exports`，`src/index.ts` 门面实际不可达，export 分区用例加载即失败。
5. 运行说明陈旧：根 README 与 docs 仍写着「37 项单测应全绿」等旧口径，与当前用例数和入口布局不符。
6. 测试运行时依赖破损：litenvi-node 1.2.0 的虚拟 bin 执行器只认标准 Node shebang 与 `#!/bin/sh`，拒绝 serve-preview.ts 的 TS shebang 形态，ui/bin 分区用例全部无法启动——属预存问题（上游 litenvi-node 已实现支持，升级口径见 SPEC-06），随本单升级解除。

## 规格

- SPEC-01 迁移完成后 npm test 的测试发现配置与磁盘保留入口一致——发现配置引用的每个 tests/ 通配都能命中真实测试文件，tests/ 目录下每个测试文件（含 TS 测试文件 *.test.ts 与 tests/config、tests/bin）都被发现配置覆盖，孤儿入口与失效通配都判定为不一致，根 README 与 docs 的 npm test 运行说明同步为最终保留入口。
- SPEC-02 原 battle.test.ts 与 ui.test.ts 中玩家可触发的战斗行为迁移为 tests/ui/battle.test.ts 真实浏览器用例，覆盖波次推进与胜负结算、发字暂停与换字广告、Boss 登场过场与驻留扣血、复活、暂停弹窗与倍速、退出与体力返还、失败返还与复活广告取消、首关引导先拼词上阵才可开战、通关持久化与图鉴设置等战斗周边界面，断言页面可见反馈，30 关主流程继续复用现有战役用例逐关验证从第 1 波推进至第 20 波并击退 Boss。
- SPEC-03 原 puzzle.test.ts 与 ui.test.ts 中玩家可触发的拼词行为迁移为 tests/ui/puzzle.test.ts 真实浏览器用例，覆盖开局批次字数与批次标签、选字成词命中与释义反馈、错误前缀退字、退字与清空、长按弃字、连击文思泉涌、两代字块新旧标记与过期回收、换字保底成语、拼词减速与废字提示、已拼成语字不再投放，断言字块经济与拼词反馈的页面结果。
- SPEC-04 原 merge.test.ts 与 ui.test.ts 中玩家可触发的合成行为迁移为 tests/ui/merge.test.ts 真实浏览器用例，覆盖手牌点选上阵与占用拒绝、手牌与场上合成、场上合成落位二选一且战场实体一致、手牌间合成、广告升级仅限手牌 lv1 且每关限 2 次、家长模式隐藏升级入口、满级与异将异级合成拒绝提示，断言合成条件与落位结果的页面状态。
- SPEC-05 非玩家可观察的内核行为保留在 tests/export 继续验证——battlecore（轨道采样几何、Boss 技能内核时序、越界槽位契约）、mergecore（手牌上限 8 张、合成取消与挂起重复请求拒绝）、puzzlecore（长短语难度③、溢出 seed 可复现、偷字偏好、废字替换边界、精英掉字池与满槽作废）、controller（存档迁移、存储兜底、离线体力恢复、后台挂起冻结）以及原样保留的 genLevels / levelCurve / rng 数据守护，全部经公开门面 idiom-defense 使用内核且断言精度保持不变，package.json 补齐缺失的 exports['.'] = './src/index.ts' 声明使保留分区可解析运行。
- SPEC-06 全部 UI 用例沿用既有装配——测试经 i_startPreview 在虚拟 Node 中执行 idiom-defense serve、经 lite-server 取端口、lite-browser 以无头 Chromium 打开首页、经统一时钟入口推进对局，时钟安装只走 helper 不在用例里直接调用，页面交互用真实点击拖拽不用合成事件，失败诊断指明关卡、操作或预期反馈；测试运行时 litenvi-node 的虚拟 bin 执行器须放行项目 bin 的 `#!/usr/bin/env -S node --experimental-strip-types` shebang（当前锁定的 1.2.0 拒绝该形态，属预存破损，须升级该运行时依赖解除，不改动 CLI 的 shebang 形态）；迁移完成后相关 ESLint（0 错误 0 警告）、typecheck 与 npm test 全量通过。

### 界面设计

本条目不改游戏界面，界面工作的对象是「用例覆盖如何对准界面」：迁移后的每个浏览器用例都锚定一个玩家可见控件，断言点下去之后的独立页面结果（拼词槽字数、toast 文案、手牌 Lv 徽标、结算弹窗等），沿用预览层既有的 750×1334 五分区布局与操作方式，不新增控件、不调整样式。为便评审与开发对照，条目目录提供可交互的覆盖地图演示：按首页 / 战斗 / 拼词 / 合成 / 结算与界面状态五屏展示每个控件对应的玩家操作、预期页面反馈与承接用例（目标文件与场景），并标注哪些原内核用例保留在 export 分区继续验证。

#### 界面展示

可交互演示见 [./ui-demo.html](./ui-demo.html)（浏览器直接打开，点击五屏页签与控件热点查看用例承接关系；内联样式与脚本，无外部依赖）。文字版结论：迁移只新增 tests/ui 三个用例文件与保留分区四个承接文件，游戏页面本身零改动；用例断言全部落在既有控件的真实反馈上（详见 test-cases.md 的迁移对照表）。

### 验收条件

1. test-cases.md 的迁移对照表逐条列出原 70 个 export 用例的去向（迁移目标用例、保留入口或淘汰理由），原有关键行为都有可追踪验证，允许合并同场景断言。
2. tests/ui 新增 battle / puzzle / merge 三个用例文件并纳入 npm test；现有首页与 30 关战役用例保持通过。
3. tests/export 按 SPEC-05 保留清单收敛，保留用例经 idiom-defense 门面可加载、可运行，断言精度不变。
4. `npm run lint`（0 错误 0 警告）、`npm run typecheck`、`npm test` 全量通过；迁移前的预存破损（exports 缺失、mrmime 运行时依赖、ui.test.ts 隐式 any、litenvi-node 1.2.0 bin 执行器拒绝 TS shebang）随迁移一并消除。
5. 根 README 与 docs 的运行说明、目录说明与用例数量口径与最终保留入口一致。
