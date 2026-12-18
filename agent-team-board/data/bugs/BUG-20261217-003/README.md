# BUG-20261217-003 UI 用例迁移后清理仅供旧测试使用的包导出入口

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T02:29:36.399Z

## 现象

本项目是私有小游戏仓库，`package.json` 仍声明包导出入口 `exports["."]` 指向 `src/index.ts`。这个入口历史上只服务一类消费者：`tests/export/` 分区的 node:test 单测经包名 `idiom-defense` 导入游戏内核。该迁移现已完成：BUG-20261217-002 已合回 dev（fix 提交 098bd8e，2026-12-18），`tests/export` 目录删除、41 条 export 用例全部迁为 `tests/ui` 浏览器用例，包入口在当前 dev 上已经没有任何消费者。

入口失去消费者后，仓库里仍有四处为它付出维护成本，这就是本单要修的问题：

- 清单声明 `exports["."]` 与门面文件 `src/index.ts` 继续留在仓库，后续维护者会误以为它仍是对外合同；
- 守护用例 `tests/config/package.test.mjs` 的 dev 版 `testPackageManifest` 仍反向强制入口必须存在（断言 `exports["."]` 等于 `./src/index.ts`），即使没有任何代码使用它；
- 根 `README.md` 的目录树（`src/index.ts` 条目与已失效的 `export/` 分区条目）与测试分区说明继续介绍这个仅供旧测试使用的入口；
- 私有仓库平白暴露一个无用途的「公开面」。

消费者核查结论（2026-12-18 在本工作区重新盘点，工作区已合并当前 dev 607a831）：包名模块导入（`from`、动态 `import()`、`require()` 三种形式）全仓零命中；仅存的 `idiom-defense` 字符串命中是 localStorage 存档键（`idiom-defense.save.v1/v2`）、bin 命令名 `spawn('idiom-defense', …)` 与 mock 安装前缀，都不经包入口。`bin`（`idiom-defense` → `scripts/serve-preview.ts`）有真实消费者：`tests/ui/support/preview.mjs`、`preview.ts`、`tests/ui/diagnostics-prod.test.ts`、`tests/bin/` 两个命令测试共 5 个现存测试文件经虚拟 npm 安装 spawn 它，必须保留；浏览器预览（`preview/main.ts` 相对路径直连 `assets/scripts`）、构建工具（`tools/`）与 Cocos 参考组件也不经包入口引用任何模块。

依赖 [BUG-20261217-002](../BUG-20261217-002/README.md)：已满足——002 已合回 dev，`tests/export` 清零。

## 复现步骤

1. 准备：在仓库根执行 `npm install`。本单实施前置是 BUG-20261217-002 已合入（`tests/export` 目录清零）——已满足：002 于 2026-12-18 合回 dev（098bd8e），`tests/export` 七个测试文件已删除，清单 `test` 脚本不再含 export 通配。
2. 打开 `package.json`：可见 `"exports": { ".": "./src/index.ts" }`；同一清单里 `bin` 命令（`idiom-defense` → `scripts/serve-preview.ts`）与浏览器预览都不经这个 exports 工作。
3. 全仓检索包名模块导入（排除 node_modules，`from 'idiom-defense'` / `import('idiom-defense')` / `require('idiom-defense')` 三种形式）：当前 dev 零命中。`tests/ui`、`tests/bin` 里出现的 `idiom-defense` 是存档键与命令名（bin 调用），不是包导入。
4. 打开 `tests/config/package.test.mjs`：dev 版 `testPackageManifest` 断言 `manifest.exports['.']` 必须等于 `./src/index.ts`，把无消费者的入口锁在仓库里（本单分析已把它改写为「不再声明入口」的红灯版本并新增两个守护用例，见 test-cases.md）；002 合回的 `testExportPartitionClearedAfterMigration` 已不再断言入口归属。
5. 记录出现问题的位置：清单声明、门面文件 `src/index.ts`、上述 dev 版守护断言，以及根 `README.md`（第 29 行目录树 `src/index.ts` 条目、第 37 行已失效的 `export/` 分区条目、第 56 行「四分区测试」描述、第 67 行「纯 TS 内核」节的单测说明）共同维持一个无用途的公开面。

## 期望行为

### EXPECT-01 清单不再声明包导出入口

BUG-20261217-002 已迁移清零（已合回 dev）、本次分析在当前 dev 复核确认无消费者，`package.json` 移除 `exports` 声明。验收判定：清单守护用例断言 `manifest.exports` 为 undefined；`npm run lint` 通过。

### EXPECT-02 无消费者的入口文件与包名导入清零

删除 `src/index.ts`；全仓代码（.ts/.tsx/.js/.mjs/.cjs/.mts/.cts，排除 node_modules、构建产物与看板数据目录）不再有以 `from`、动态 `import()`、`require()` 三种形式引用包名 `idiom-defense` 的模块导入。若未来重新引入包名导入，必须先恢复 `exports` 声明并登记消费者证据。验收判定：全仓扫描守护用例命中清单为空、`src/index.ts` 存在性检查为不存在；`npm run typecheck` 通过（tsconfig include 的 `src/**/*.ts` 通配在目录清空后不报错，可随本单一并删除该行）。

### EXPECT-03 守护断言与测试发现同步收敛

`tests/config/package.test.mjs` 中「入口必须存在」的断言改写为清理后的状态。本单分析阶段已随文档修订：`testPackageManifest` 改为断言无入口，并新增「`src/index.ts` 已删除」「包名导入清零」两个守护用例（当前红灯，实施后转绿；修订已落在工作区分支，dev 版「入口必须存在」断言被红灯版本替换）。002 侧收敛已完成：`testExportPartitionRetainsOnlyKernelEntries` 已随 002 合回（098bd8e）被 `testExportPartitionClearedAfterMigration` 取代且不再断言入口，`scripts.test` 的 `tests/export/*.test.ts` 通配已移除。验收判定：`npm test` 全量通过，无失效通配、无指向已删入口的断言。

### EXPECT-04 运行文档同步

根 `README.md` 更新四处：目录树删除 `src/index.ts` 条目与 `export/` 分区条目（后者在 002 合回后已是失效描述）；测试分区说明由「四分区」（export/ui/config/bin）改为三分区（ui/config/bin）；「纯 TS 内核」节不再把 node:test 经公开入口门面列为使用方；常用命令区的测试说明随分区数同步。验收判定：文档评审——说明与仓库实际状态一致，不再出现指向已删除入口的指引。

### EXPECT-05 回归行为不受影响

清理只删「无消费者」的入口，不允许波及真实功能：`idiom-defense serve` 命令帮助与启动正常（bin 独立于 exports）；浏览器首页可打开、游戏可操作；`npm test` 的发现配置覆盖保留的 ui/config/bin 三个分区。验收判定：现有护栏用例保持通过——`tests/bin/serve-preview-help-tests.mjs`（命令）、`tests/ui/home.test.ts`（首页）与 `tests/config/package.test.mjs` 的发现覆盖用例（测试发现）；本单不新登记绿灯护栏，实施后以全量 `npm test` 作为回归证据。

## 验收说明

- 前置顺序：本单在 BUG-20261217-002 合入后实施——已满足：002 于 2026-12-18 合回 dev（098bd8e），本单工作区分支亦已合并当前 dev（607a831），合并干净、无冲突。
- 可执行判定对应 EXPECT-01/02/03 登记的三个红灯守护用例（`tests/config/package.test.mjs`，登记见 test-cases.md；2026-12-18 在合并后的当前 dev 上逐条实测为有效断言红灯），实施后全部转绿。
- 文档与回归判定对应 EXPECT-04/05：根 README 同步经评审核对；回归以全量 `npm test`、`npm run lint`、`npm run typecheck` 通过为准。
- 本单是纯清理：不新增、不修改任何游戏行为；`assets/scripts/`、`preview/`、`scripts/serve-preview.ts` 与 `bin` 声明不动。实施时若发现包入口出现新的真实消费者，按本条保留入口并登记证据，经 `atb return-analysis` 交回分析。

## 界面展示

本单不涉及界面改动：删除的是包导出入口（`package.json` 的 `exports` 声明与 `src/index.ts` 门面文件），浏览器预览页面、五分区布局与全部交互保持现状。界面回归沿用现有护栏用例：`tests/ui/home.test.ts` 验证首页可打开与游戏可操作，`tests/bin/serve-preview-help-tests.mjs` 验证 serve 命令说明与启动。因此无需为本单创建 ui-demo.html 演示。
