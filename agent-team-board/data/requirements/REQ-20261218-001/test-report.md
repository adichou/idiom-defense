# 测试报告 — REQ-20261218-001 统一测试文件为 TypeScript

- 时间：2026-12-19T01:45:22.966Z
- 执行者：REQ-20261218-001
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261218-001
- 上报时工作区 HEAD：5f572de2c525b59301b7d420c47863320601099f

三分区 12 个 .mjs 测试与辅助模块统一为 .ts：ui 6 例同名迁移、package.test.mjs 8 例+3 守护并入 package.test.ts、辅助模块合并为单一 preview.ts/clock.ts（i_startPreviewDev/i_stopPreviewDev/i_installClock），发现通配收敛 .ts 且 f_TEST_FILE 增补 -tests.ts；lint 0 警告、typecheck、npm test 全量 60 例（58 过，2 例既有并发偶发按 BUG-20261218-003 口径失败重跑转通过，证据见下）。

## 交付内容

- ui 分区 6 个用例同名迁移：kernel-battle / puzzle-economy / general-stats-migrated / stamina-revive / diagnostics-red / migration-red（标题、断言、分区不变，SC-02 冻结清单 36 例逐一保留）。
- config 分区：eslint.config.test.mjs → .ts 同名迁移；package.test.mjs 的 8 例并入既有 tests/config/package.test.ts，本单 3 例守护（SC-01/02/03）一并转入并转绿，f_MIGRATION_MANIFEST 冻结清单原样保留为长期守护。
- bin 分区 2 个用例同名迁移：serve-preview-mime-tests / serve-preview-help-tests。
- 辅助模块合并为单一 .ts：tests/ui/support/preview.ts 以 preview.mjs 为准绳整体并入（register 类型剥离 hook、多实例登记、临时基地构建与清扫、进程退出兜底、realpath/临时基地双形态排除、mode development + DEV define），旧单实例入口 i_startPreview 删除，battle/puzzle/merge 统一改走 i_startPreviewDev / i_stopPreviewDev；clock.ts 语义已一致，删除 clock.mjs。
- 发现规则与引用：package.json scripts.test 收敛为 `node --import tsx --test tests/ui/*.test.ts tests/config/*.test.ts tests/bin/*.ts`；f_TEST_FILE 增补 `-tests.ts`；ui 用例引用统一为 `./support/clock`、`./support/preview`；vite.config.ts 头注与 diagnostics-prod.test.ts 注释改指 preview.ts。三分区已无任何 .mjs 文件（SC-01 守护把关）。

## 明细

（过程证据口径：验证命令、范围、退出码与结果逐条留痕如下；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261218-001
- 上报时工作区 HEAD：adb61d12f208daa698739bec1fda624179d016c4

| 命令 | 范围 | 结果 |
| --- | --- | --- |
| `npm run lint`（--max-warnings 0） | 全仓 | 通过，0 错误 0 警告 |
| `npm run typecheck` | 含迁移后 tests/**/*.ts | 通过（退出码 0） |
| `node --import tsx --test tests/config/package.test.ts` | 15 例（本单 3 守护 + 既有 12） | 15/15 通过，SC-01/02/03 转绿 |
| `node --import tsx --test tests/config/*.test.ts` | 19 例 | 19/19 通过 |
| `node --import tsx --test tests/bin/*.ts` | 2 例 | 2/2 通过 |
| `node --import tsx --test tests/ui/home.test.ts` | 冒烟（合并 preview.ts + ui 消费链） | 通过 |
| `npm test` 全量（含 pretest lint 与 ui 浏览器用例） | 60 例 | 58 通过；2 例失败为既有偶发，失败用例重跑通过（见下） |
| 失败用例重跑 `node --import tsx --test --test-name-pattern ^(?:迁移：2★ 陆逊…\|5 星关羽…)$` | 2 例 | 2/2 通过（2.9s / 5.5s） |

### 全量中 2 例失败的核实与处置

- 失败签名均为 `locator.click: Timeout 30000ms exceeded`（点「开始守关」时按钮已不存在）。
- 机理定位：非新手引导关的准备倒计时仅 3 秒且按「真实时间」推进（balance.json prep.countdownSec=3；GameController.tick 在 prep 态走 realDt，preview/main.ts 的 50ms 真时兜底定时器在虚拟时钟冻结期照常推进）。全量并发（16 个 ui 文件并行）拖慢这两条「进关→点开战」墙钟最长的链路，倒计时在点击前走完 → 对局自动开战 → fight 按钮消失。
- 属既有偶发、非本单引入：.mjs 时代主仓全量日志 fulltest-2026-12-18T03-55-24-898Z 出现完全相同的两例失败（not ok 24 陆逊 + not ok 39 五星关羽），04-11 重跑转通过；5 星关羽一例已由看板自动登记为 BUG-20261218-003（首轮失败、重跑转通过，原因未定位）。本单迁移只改语言形态，运行时语义经核对与单文件复跑证实与 .mjs 等价（两文件单跑均 3/3 通过；esbuild 转换无 __name 注入）。
- 处置：按看板既有「失败用例重跑转通过」口径重跑两例全部通过；倒计时机制属业务规格（§4.6 准备期走真实时间），修复超出本单范围，如需根治建议另行登记（例如全量并发下为非引导关用例在准备期推进虚拟时钟或加长倒计时）。

### 未验证

- 无（本单三条验收命令 lint / typecheck / npm test 全量均已执行；全量中的既有偶发已按上述口径重跑取证）。

### 阻塞项

- 无。

### 备注

- serve-preview-mime-tests 补 `f_sharedNodeModules(projectRoot)` 排除项：worktree 布局下共享 node_modules 在 worktrees 父目录（项目根无 node_modules），虚拟 npm 依赖自检被内存卷遮蔽；已核实迁移前的 .mjs 原文件在同一 worktree 同样失败（预存环境性问题），按 help-tests / preview.ts 同口径补齐，断言未改。
- 本单未新增用例，无新增登记；test-cases.md 三处引用的 path 与围栏语言已按并入要求同步为 tests/config/package.test.ts / code-ref-ts，用例统计与关联命令同步更新。
- SPEC-3 结论成立：litenvi-node 1.3.0 既有声明充足，未新增 ambient 声明，未改 litenvi-node。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-19T01:46:22.863Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261218-001 · 5f572de2c525b59301b7d420c47863320601099f · `npm run lint` · 通过（退出码 0）

## 合回后复验

- 2026-12-19T01:46:29.978Z · /Users/adichou/Documents/src/idiom-defense · f47939c3067a111bfc63c86fc815da0ac5d99113 · `npm install` · 通过（退出码 0）

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/REQ-20261218-001/1797644782751-a6e167f9`。
