# 设计 — REQ-20261218-001 统一测试文件为 TypeScript

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

tests 三分区 .mjs/.ts 双形态并存（现状与由来见条目 README「背景」）。本单把三个分区统一为 .ts，并同步收敛发现规则、分区守护与辅助模块引用。

## 方案

（技术选型、接口设计、影响面）

**迁移方式**：逐文件 .mjs → .ts，标题、断言与分区不变。九个文件同名对应；package.test.mjs 的 11 例（既有 8 例 + 本批 3 例迁移守护）并入同名既有 tests/config/package.test.ts（该文件另有 REQ-20261218-002 的 4 例）。合并时去重工具函数（f_migDiscoveryTokens / f_migGlobToRegExp / f_migCovers 与既有 f_discoveryTokens / f_globToRegExp / f_covers 同口径，保留一份）；f_TEST_FILE 形态正则增补 `-tests.ts`。

**红灯守护（分析阶段已落，见 test-cases.md）**：tests/config/package.test.mjs 新增 SC-01/SC-02/SC-03 三例，当前红灯，迁移并入 package.test.ts 后转绿并长期作为收敛守护；并入时同步更新 test-cases.md 三处引用的 path 与围栏语言（code-ref-js → code-ref-ts，引用合同要求方法迁移文件时更新对应字段）。

**类型（SPEC-3）**：litenvi-node 1.3.0 的 scripts/ 下 16 个 lite-*.mjs 全部有同名 .d.mts（`ls node_modules/litenvi-node/scripts` 实测）；2026-12-19 以临时探针（用后即删）核实 .mjs 用例迁移后将用的 API 面在当前 tsconfig（module ESNext / moduleResolution Bundler / strict）下 `npx tsc --noEmit` 退出码 0，覆盖：lite-fs（mkdtempSync/realpathSync/writeFileSync/rmSync/t_mock）、lite-os.tmpdir、lite-child_process（t_mock/spawn 含 timeout 选项/waitForClose）、lite-http.get（响应头）、lite-server.t_port、lite-cmd-node.t_install、node:events once(signal)、node:module register、import.meta.resolve、import.meta.dirname（@types/node 22.10）、eslint.config.mjs 默认导入、typescript 默认导入（运行时 tsx 与 tsc 均验证）。结论：预期无需新增类型声明；若迁移中出现个别缺口，以项目侧最小 ambient 声明补齐并在此记录，不为此改动 litenvi-node。

**辅助模块合并（SPEC-2）**：以 preview.mjs 的实现为准绳并入 tests/ui/support/preview.ts，导出 `i_startPreviewDev` / `i_stopPreviewDev`，并入项逐条核对：f_previews 多实例登记（防单槽位覆盖泄漏）、临时基地 `liteOs.tmpdir()/idiom-defense-ui-preview`（项目外，中断不留工作区垃圾）、f_sweepStaleBuilds 清扫（1 小时阈值）、process.on('exit') 兜底、exclude 清单含 tmpBase 两形态（tmpdir 与 realpath）、vite build 的 DEV define。clock.mjs 并入 clock.ts（`i_installClock`，语义已一致）。battle/puzzle/merge 三例现用旧单实例 `i_startPreview`（preview.ts）：合并时统一改用 `i_startPreviewDev` 并以 `i_stopPreviewDev` 收尾（其 t.after 释放逻辑并入统一收尾）；若实现上确需保留旧入口，须在条目内说明理由，但 .mjs 份必须删除。全部 ui 用例引用更新后删除两份 .mjs。

**发现规则（SPEC-2）**：scripts.test 收敛为 .ts 形态，如 `node --import tsx --test tests/ui/*.test.ts tests/config/*.test.ts tests/bin/*.ts`（bin 用 `*.ts` 或 `*-tests.ts` 均可，以 SC-03 的样例覆盖断言为准）。

**开源选型（REQ-20260909-015）**：无新增开源库；用例解析复用既有 devDependency typescript（MIT）。未引入新库，不创建 licenses.md。

## 实施记录（开发阶段补充，2026-12-19）

按上述方案全部落地，补充四点实施口径：

- **辅助模块合并**：preview.ts 以 preview.mjs 为准绳整体并入（register 类型剥离 hook、多实例登记、临时基地构建与清扫、进程退出兜底、realpath/临时基地双形态排除、mode development + DEV define），旧单实例入口 `i_startPreview` 已删除；battle/puzzle/merge 三例统一改走 `i_startPreviewDev` 并以 `t.after(i_stopPreviewDev)` 收尾，原 t.after 释放逻辑并入统一收尾。clock.ts 语义已与 clock.mjs 一致，直接删除 .mjs 份。ui 用例引用统一为无扩展名 `./support/clock`、`./support/preview`（.mjs 形态删除后无 js 系候选，无扩展名解析唯一命中 .ts；campaign/save 等既有先例）。vite.config.ts 头注与 diagnostics-prod.test.ts 两处注释同步改指 preview.ts。
- **类型**：SPEC-3 预期成立，无需新增 ambient 声明；迁移中的类型适配均为局部注解（Page/Locator 推导、页面全局句柄沿用 general-stats.test.ts 的 `(globalThis as typeof globalThis & {...})` 内联结构断言口径、JSON.parse 结果按 any 直读）。litenvi-node 门面类型充足，未改 litenvi-node。
- **mime 用例排除清单补项**：serve-preview-mime-tests 原先 exclude 只有 [projectRoot, fixtureDir, fixtureReal]；本 worktree 布局下共享 node_modules 符号链接在 worktrees 父目录（项目根无 node_modules），虚拟 npm 依赖自检被内存卷遮蔽而失败。已核实迁移前的 .mjs 原文件在同一 worktree 下同样失败（预存环境性问题，非本单引入），按 serve-preview-help-tests / preview.ts 同口径补 `f_sharedNodeModules(projectRoot)` 排除项；断言与场景未改。
- **package.test.ts 合并**：8 例 + 3 守护 + 既有 4 例共 15 例；工具函数去重保留一份（f_discoveryTokens / f_globToRegExp / f_covers），f_TEST_FILE 增补 `-tests.ts`；f_MIGRATION_MANIFEST 冻结清单原样保留（from 字段指向历史 .mjs 路径为基线口径）。条目 test-cases.md 三处引用已同步为 tests/config/package.test.ts / code-ref-ts。

## 影响面（反查留档）

反查方式：全仓 grep .mjs 测试/辅助模块名、`tests/bin/*.mjs`、`.test.mjs` 引用（node_modules、agent-team-board 数据除外）。

| 引用点 | 处理 |
| --- | --- |
| package.json `scripts.test` | 更新发现通配为 .ts 形态（SPEC-2） |
| tests/ui 各用例对 `./support/clock.mjs`、`./support/preview.mjs` 的相对引用（campaign/general-stats/home/save/long-idiom 等 .ts 用例及 6 个 .mjs 用例） | 改指 .ts 形态（SPEC-2） |
| package.test.mjs 自身（11 例守护 + f_TEST_FILE 正则） | 并入 package.test.ts 并更新（SPEC-2） |
| vite.config.ts 头注引用 `tests/ui/support/preview.mjs` | 注释改指 preview.ts（文档注释） |
| 根 README.md:47 目录树（分区条目名不含扩展名） | 无需改 |
| test-report.md 历史记录中的 .mjs 文件名 | 不改（历史留痕） |
| eslint.config.mjs（createConfig testDir/browserDir/uiTest） | 无扩展名引用，无需改；ui 入口链分析 .ts→.ts 已有先例（battle.test.ts 引 support/preview.ts） |

## 风险与边界

- SC-02 的 36 个冻结标题是迁移完整性基线：未来有意删除/改名既有用例时须同步更新 f_MIGRATION_MANIFEST，守护不阻碍演进但要求显式登记。
- `npm test` 全量含 ui 浏览器用例（campaign 等用例单文件可达数分钟），验收命令耗时长，交接时按用例范围给全量命令，不给「名为单测实为全仓」的含糊口径。
- 迁移过渡期 package.test.mjs 与 package.test.ts 并存且各自带发现守护：并入完成前两份守护同时生效，避免只改一份造成口径漂移（教训：改接口只改一个调用文件会漏掉其余调用方）。
