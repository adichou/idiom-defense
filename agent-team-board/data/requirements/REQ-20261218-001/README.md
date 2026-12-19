# REQ-20261218-001 统一测试文件为 TypeScript

- 状态：submitted（待人工接受）
- 创建：2026-12-18T07:01:55.407Z

## 描述

将 tests/bin、tests/config、tests/ui 内的 .mjs 测试及辅助模块迁移为 .ts，保留现有用例的覆盖和行为。同步更新测试发现规则、分区守护与辅助模块引用，使迁移后的测试通过 lint、类型检查和运行验证。

## 背景

以下均为 2026-12-19 在工作区核实到的项目事实（用户输入见「描述」，此处不引入推测意图）：

- tests 三分区目前 .mjs 与 .ts 双形态并存：ui 分区 10 个用例文件中 6 个为 .mjs（kernel-battle、puzzle-economy、general-stats-migrated、stamina-revive、diagnostics-red、migration-red）；config 分区 package.test 与 eslint.config.test 各有 .mjs 版（package.test.ts 另有 REQ-20261218-002 交付的 4 例）；bin 分区 2 个用例全为 .mjs；辅助模块 clock、preview 各有 .mjs 与 .ts 两份。
- 双形态的来历有案可查：general-stats-migrated.test.mjs 头注写明「原登记于 general-stats.test.ts，因合回复测只认 js/.mjs/.cjs/java/swift 形态改写为本 .mjs 文件」；clock.mjs 头注写明 .mjs 份因「ui 分区 ESLint 入口链分析不跨 .ts 依赖」而与 clock.ts「保持同语义」并存。
- package.json 的 `npm test` 发现通配同时罗列 .ts 与 .mjs 两种形态；tsconfig 的 include 只含 `**/*.ts`，.mjs 用例不进 `npm run typecheck`。
- 项目已引入 litenvi-node（dependencies 声明 1.3.0），测试经 `node --import tsx --test` 运行，tsx 可直接执行 .ts 用例。

## 痛点

- .mjs 用例游离在类型检查之外：类型错误只能靠运行期失败暴露，迁移后这些用例才纳入既有 `npm run typecheck` 门。
- 辅助模块双份维护：clock、preview 的 .mjs 与 .ts 需人工保持同语义（头注明说「两份保持同语义」），改动容易只改一份，preview 两份实现已出现能力分叉（.mjs 份有多实例登记、构建目录清扫、进程退出兜底，.ts 份没有）。
- 发现规则要同时罗列两种形态，每次增删用例或分区都要同步多处，漏一项就产生孤儿入口或失效通配（既有守护用例「npm test 发现配置覆盖全部测试文件且无失效通配」因此长期把关）。
- 同一分区混用两种语言形态，类型注解、lint 口径与用例写法不统一，交接与评审成本高。

## 规格

### SPEC-1 三个分区内的测试与辅助模块统一为 `.ts`，现有用例仍在原分区验证相同行为。

tests/bin、tests/config、tests/ui 三个分区内的全部 .mjs 测试文件与辅助模块迁移为 .ts：九个文件按同名 .ts 一一对应；package.test.mjs 的 8 例并入同名既有 tests/config/package.test.ts。迁移只改语言形态与模块引用，不改用例标题、断言输入与预期，分区归属不变。「用例不丢失」以领取时冻结的标题清单为验收口径（10 文件 / 36 例，清单与对照见 test-cases.md）；迁移完成后三分区不再保留任何 .mjs 文件。

### SPEC-2 更新测试发现规则、分区守护和模块引用，确保 `npm test` 发现全部用例。核对预览启动、停止及浏览器时钟辅助模块的行为后合并实现。

package.json `scripts.test` 的发现通配更新为覆盖三分区 .ts 用例形态（`*.test.ts` 与 bin 分区 `*-tests.ts`），不再保留 .mjs 通配，`npm test` 发现并运行迁移后的全部用例（无孤儿入口、无失效通配）；既有发现守护与 export 分区清零守护迁入 .ts 后同步更新形态正则（f_TEST_FILE 增补 `-tests.ts`）。tests/ui/support 下预览启动/停止与浏览器时钟辅助模块合并为单一 .ts 实现：`i_startPreviewDev`、`i_stopPreviewDev`、`i_installClock` 入口保留，全部用例引用更新后删除 .mjs 份。合并以 preview.mjs 的实现为准绳并入（多实例登记、临时基地构建与清扫、进程退出兜底、realpath/临时基地排除清单、开发构建 DEV 口径），合并前逐项核对两份实现的行为差异。

### SPEC-3 补齐测试所需的 `litenvi-node` 类型声明，迁移后的测试通过 `npm run lint`、`npm run typecheck` 和 `npm test`。

测试所需 litenvi-node 类型声明现状（2026-12-19 核实，证据与命令见 design.md「类型声明核实」）：litenvi-node 1.3.0 已随全部 16 个门面模块交付 .d.mts 声明，.mjs 用例所用 API 面（lite-fs、lite-os.tmpdir、lite-child_process spawn timeout、lite-http、lite-server.t_port、lite-cmd-node、import.meta.dirname 等）经临时探针在当前 tsconfig 下 `npx tsc --noEmit` 通过；预期迁移无需新增类型声明，若出现个别缺口，以项目侧最小 ambient 声明补齐并在 design.md 记录。迁移后的测试须通过 `npm run lint`（0 错误 0 警告）、`npm run typecheck`（含迁移后的 tests/**/*.ts）与 `npm test`（全量）。

### 验收条件

- [ ] test-cases.md 登记的三个红灯守护用例（tests/config/package.test.mjs）转绿。
- [ ] `npm run lint` 通过（--max-warnings 0）。
- [ ] `npm run typecheck` 通过。
- [ ] `npm test` 全量通过（含 ui 浏览器用例，耗时较长）。
- [ ] 三分区无 .mjs 文件残留；预览/时钟辅助模块为单一 .ts 实现且 ui 用例引用全部更新。
