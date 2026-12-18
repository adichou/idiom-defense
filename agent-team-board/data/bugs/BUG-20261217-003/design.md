# 设计 — BUG-20261217-003 UI 用例迁移后清理仅供旧测试使用的包导出入口

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：BUG-20261217-002（编号经 `atb list` 核验真实存在，当前状态 merged，fix 提交 098bd8e 已合回 dev）

依据：BUG-20261217-002 验收条件 3「按实际消费者决定是否保留包导出」把入口处置独立成单，本单承接该清理动作。

## 根因分析

入口不是某行写错的代码，而是测试策略迁移后没人认领的清理缺口，分三段看：

1. 历史成因：`exports["."] → src/index.ts` 是 REQ-20261216-001 时代为 node:test 单测建立的公开门面——内部实现统一 `i_` 前缀，测试经包名以公开名导入内核（src/index.ts 头注释自述了这一设计）。
2. 前提消失：BUG-20261217-001 把玩家可观察行为迁往 tests/ui 浏览器用例；BUG-20261217-002 已于 2026-12-18 合回 dev（098bd8e），把剩余 41 条 export 用例（7 个文件）全部迁走并删除 tests/export。唯一消费者消失后，入口失去存在依据。
3. 未收敛点：清单声明、门面文件、dev 版 `testPackageManifest` 守护断言（仍强制入口存在）与根 README 的运行文档（目录树两处、四分区说明、「纯 TS 内核」节）仍在强制维护该入口。本单把这些一并收敛；002 侧的 `testExportPartitionRetainsOnlyKernelEntries` 已随其合回被 `testExportPartitionClearedAfterMigration` 取代且不再断言入口。

调用链核查（四道检查·步骤四，2026-12-18 在本工作区对当前 dev 重新盘点，工作区已合并 dev 607a831）：

- 谁消费入口：零——全仓包名模块导入（`from` / `import()` / `require()`）零命中；旧 `tests/export` 的 13 处导入已随 002 合回清零，剩余 `idiom-defense` 字符串命中均为存档键、bin 命令名与 mock 安装前缀。
- 入口被谁引用：`package.json` 的 exports 声明；`tests/config/package.test.mjs` 的 dev 版 `testPackageManifest`（本单分析已反转为红灯版本）；根 `README.md` 第 29、37、56、67 行说明；`tsconfig.json` include 的 `src/**/*.ts` 通配（目录清空后 tsc 不报错，属可顺手清理项）。
- 必须保留的入口：`bin`（`idiom-defense` → `scripts/serve-preview.ts`）有 5 个现存测试文件消费（`tests/ui/support/preview.mjs`、`preview.ts`、`tests/ui/diagnostics-prod.test.ts`、`tests/bin/` 两个命令测试，经虚拟 npm 安装 spawn），其运行时依赖 litenvi-node、mrmime 随之保留。
- 不经入口的旁路：浏览器预览（`preview/main.ts` 相对路径导入 `assets/scripts`）；构建工具（`tools/*` 直连 assets）；Cocos 参考组件（`assets/scripts/cocos/`，由编辑器经官方类型检查消费）。旁路均不受本单影响，即 EXPECT-05 回归判定的事实依据。

## 方案

- 删除 `package.json` 的 `exports` 字段与 `src/index.ts` 文件（README 的 EXPECT-01/02）。
- 守护收敛（EXPECT-03）：本单分析阶段已把 `testPackageManifest` 修订为「无入口」断言，并新增「src/index.ts 已删除」「包名导入清零」两个守护用例（当前红灯，实施后转绿，登记见 test-cases.md；修订已落在工作区分支，与 dev 合并后 dev 版「入口必须存在」断言被红灯版本替换）；002 侧的用例改写与 export 通配移除已随其合回完成。
- 文档同步（EXPECT-04）：根 README 目录树（`src/index.ts` 与 `export/` 两个条目）、分区说明（四分区改三分区）、「纯 TS 内核」节；可顺手删除 tsconfig.json include 里的 `src/**/*.ts` 行。
- 实施验证：`npm run lint`、`npm run typecheck`、全量 `npm test`（含本单三个转绿守护用例与 EXPECT-05 既有护栏）。
- 开源选型（REQ-20260909-015）：本单为删除性清理，不引入任何开源库，无需 licenses.md。

## 风险与边界

- 合入顺序：必须在 BUG-20261217-002 之后合入——已满足（002 于 2026-12-18 合回 dev，098bd8e；本单工作区分支已合并当前 dev，合并干净无冲突，合并后整文件 8 例 = 本单 3 红 + dev 既有护栏 5 绿）。
- 隐藏消费者风险：已于 2026-12-18 在当前 dev 上按复现步骤第 3 步全仓重新检索排除；微信小游戏与 Cocos 构建不经 npm 包入口（Cocos 编辑器直接消费 assets/scripts），预览与 serve 经 bin/相对路径。实施时若发现新的真实消费者，按 README 验收说明保留入口并登记证据，走 `atb return-analysis` 交回分析。
- 本单不动：`assets/scripts/`、`preview/`、`scripts/serve-preview.ts`、`bin` 声明、`eslint.config.mjs`。
- 守护用例命名保持 `testPackageManifest` 不变，便于文档引用与 `git log -S` 追溯断言反转的原因。

## 环境装配备注（2026-12-18 分析阶段发现）

清单声明的 `litenvi-node: 1.2.0`（npm 发布版）的 bin 执行器只认标准 Node shebang，`tests/config/package.test.mjs` 里「测试运行时放行 serve-preview 的 TypeScript bin shebang」用例在纯 `npm install` 的工作区会红灯（用例注释也自述「升级运行时依赖后本用例转绿」）。主仓能通过是因为 `node_modules/litenvi-node` 被手工软链到本地开发副本 `/Users/adichou/Documents/src/litenvi-node`（同版本号 1.2.0、自带依赖安装，含 shebang 放行能力；提交 eb88435 已把依赖方式从 `file:../litenvi-node` 改为发布版本号，软链属仓外手工状态）。分析阶段已把本工作区的 `node_modules/litenvi-node` 按主仓同款软链装配，整文件 7 例中仅本单 3 个新红灯用例失败、其余 4 例全部通过，与主仓行为一致。该依赖口径（发布版与本地副本能力不一致）是项目级事项，不属本单范围，开发实施时沿用主仓软链即可。
