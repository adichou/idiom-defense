# 设计 — REQ-20261216-001 迁移游戏行为测试到浏览器 UI 用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。本节为 AI 分析（refine）阶段的实施要点交接。

## 背景

原 70 个 tests/export 内核用例中约半数是玩家可在页面触发的行为（拼词、合成、发字、暂停、复活、图鉴、体力），只有内核层验证、缺界面层验证（预览层 `preview/main.ts` 的事件分发是独立一层，历史上有过「内核全绿但清空按钮无响应」的事故）；另一半断言精确几何/数值/seed，页面不可观察。现有 tests/ui 只有首页与 30 关战役两个用例可作装配参照。仓库存在三处预存破损，迁移时一并消除：

1. package.json 从未声明 `exports` 字段 → `import 'idiom-defense'` 自引用解析失败，export 分区用例全部无法加载（清单守护用例本来就是红灯）。
2. `mrmime` 声明在 dependencies 但只被 scripts/CLI（serve-preview.ts）消费，`atb/no-unused-runtime-dependencies-in-package` 报错，`npm run lint` 当前不过（应移入 devDependencies）。
3. tests/export/ui.test.ts 有 2 处隐式 any 类型错误，该文件随迁移删除后 typecheck 自动恢复。
4. （开发交回时新发现）测试运行时 litenvi-node 1.2.0 的虚拟 bin 执行器只认标准 Node shebang 与 `#!/bin/sh`，拒绝 serve-preview.ts 的 `#!/usr/bin/env -S node --experimental-strip-types`，经 i_startPreview 虚拟启动的 ui/bin 分区用例（含既有 home / campaign 用例）全部无法运行。上游 litenvi-node 仓库已实现该 shebang 支持（本机 /Users/adichou/Documents/src/litenvi-node dev 分支提交 d697f37「feat: 支持 TypeScript REQ-20261216-003」），但 registry 上的 1.2.0（2026-12-14 发布）早于该提交、未含此能力。

## 方案

**文件布局（迁移完成态）**

```
tests/
  ui/     home.test.ts、campaign.test.ts（不动）+ battle / puzzle / merge.test.ts（新增迁移用例）
  export/ battlecore / mergecore / puzzlecore / controller.test.ts（新增承接）+ genLevels / levelCurve / rng.test.ts（原样）
  config/ package.test.mjs（本轮新增 3 个结构守护红灯）、eslint.config.test.mjs（不动）
  bin/    serve-preview-help-tests.mjs（不动，纳入发现配置）
```

package.json：`scripts.test` 扩为覆盖 tests/export、tests/ui、tests/config、tests/bin 四处（孤儿入口清零）；补 `"exports": { ".": "./src/index.ts" }`（src/index.ts 门面注释随消费者变化改为「tests/export 保留分区」口径）。

**迁移装配**：UI 用例复用 `tests/ui/support/preview.ts` 的 i_startPreview（vite 临时构建 → 虚拟全局安装 → `idiom-defense serve` → liteServer.t_port() 取端口）与 `tests/ui/support/clock.ts` 的 i_installClock（统一时钟入口；用例内只允许 clock.runFor/fastForward 推进，禁止直接 clock.install/pauseAt——ESLint no-direct-page-clock-in-test 把关）。对局推进参照 campaign.test.ts 的帧循环（`page.clock.fastForward(100)` ×18 与 100ms 帧间隔上限对齐）。交互全部真实输入：locator.click、page.mouse 拖拽（pointerdown → 位移 >8px → 落点 elementFromPoint 命中 [data-drop]）、长按字块用 mouse.down + clock.runFor( discardLongPressMs+余量 ) 出气泡；禁止合成 click/force（no-fake-page-interactions-in-test）。断言面用 DOM 可观察项：#wave-label/#batch-label/#hud-hp 文本、[data-tile]/.pcell/.hcard/.grid-slot 状态类、toast 文案、弹窗 role=dialog。

**关键页面观察点**（写用例时的对照锚）：发字面板 aria-label「发字面板」含 #issue-countdown；Boss 过场 aria-label「Boss 登场」；合成二选一 .merge-choice-ring[data-pick=source|target]；升级按钮 .card-upgrade；失败结算标题「再接再厉」、胜利「守城成功」；toast 文案见 GameController（如「仅发字暂停期内可换字」「相同武将才能合成」）。

**保留分区承接**：battlecore（M1 轨道采样、Boss 技能内核时序、越界槽位）、mergecore（手牌上限、取消与 mergePending）、puzzlecore（长短语、溢出 seed、偷字偏好、替换边界、掉字池）、controller（v1 迁移、存储兜底、离线体力、挂起冻结）——用例体从原文件平移，import 不变（都经 'idiom-defense' 门面）；补 exports 后即可加载。

**测试运行时依赖口径（交回后修订，替代「沿用 litenvi-node 1.2.0」）**：升级 litenvi-node 至含 bin TypeScript shebang 支持的版本，不改 serve-preview.ts 的 shebang 形态——本机 Node v22.12.0 无默认类型剥离（22.18+ 才默认开启），改成 `#!/usr/bin/env node` 会让真实 CLI 直用报语法错，`#!/bin/sh` 形态对 TS 脚本是 hack；而上游能力已在本地源码落地。接入方式按可用性二段走：
1. 现阶段（上游未发布）：package.json `dependencies["litenvi-node"]` 改为 `"file:../litenvi-node"`（相对路径，与本仓同级检出约定；npm 以相对符号链接落地，不写死机器绝对路径），`npm install` 同步 package-lock.json。此前提已用 /tmp 沙箱四组探针实证：1.2.0 拒绝该 shebang（spawn 报「bin 仅支持标准 Node shebang 或 #!/bin/sh」退出 1）；本地新版执行器放行并真实执行（.mjs 夹具输出标记；.ts 夹具在 `--import tsx` 宿主加载器下正确执行，含虚拟 import 带 query 的 URL 形态）。
2. 上游发布含 REQ-20261216-003 的 registry 版本后：切回 registry 精确版本号并 `npm install`。SC-63 守护用例对两种接入形态都应绿；若将来再出现不放行形态，SC-63 会在 lint/test 阶段直接报红。
注意：file: 接入要求同级检出 litenvi-node 仓库且其 node_modules 已安装（本机满足）；换机器或 CI 环境需按同样布局检出，或等上游发布后用 registry 版本。

**开源选型（REQ-20260909-015）**：除上述 litenvi-node 运行时升级外无新增依赖，不引入开源库，沿用既有 devDependencies（vite/tsx/eslint/atb-eslint-plugin）与 Playwright，licenses.md 不创建。

## 影响面

- package.json（scripts.test、exports、mrmime 移入 devDependencies、litenvi-node 升级口径）与 package-lock.json（随依赖接入同步）
- tests/export（4 文件迁出、4 承接文件新增、ui.test.ts 删除）、tests/ui（3 新增）、tests/config/package.test.mjs（3 个清单守护红灯 + 交回后修订收集器纳入 .test.ts、新增运行时 bin shebang 放行守护 SC-63）
- 根 README（目录树 tests/ 说明、常用命令 npm test 描述）、docs/调试与协作指南.md（§1.1「37 项全绿」等口径）、docs/UI预览与接入.md（验证命令清单如无变化则不动）
- 游戏源码（assets/、preview/、src/index.ts 内容）零改动；src/index.ts 仅注释口径调整

## 风险与边界

1. **exports 缺失是本单前置**：承接文件平移后仍不可运行，必须先补 exports 声明再跑保留分区；守护红灯 SC-51 已把该声明列为断言。
2. **campaign.test.ts 耗时长**（30 关预算 20 分钟）：迁移用例只单关验证，不复制全关循环；跑全量验收时预留时长。
3. **拖拽实现风险**：setPointerCapture 在无头环境偶发 NotFoundError 分支（preview 已兜底 window 监听）；拖拽用例若不稳定，按「位移步进多段 move + 落点前先 hover」排查，不得改用合成事件或 force。
4. **canvas 内容不可断言**：召唤亲兵数量、护盾、怪物体量等只留内核承接，不做像素级断言。
5. **文档口径**：用例数量以迁移后实际为准更新文档，不写死会过期的总数；docs 的「37 项」必须一并修正。
6. **不动已确认用例**：genLevels/levelCurve/rng 断言精度保持原样；迁移动作只改入口位置与观察面，不改业务源码、不放宽 lint 规则。

## 实施记录（dev-REQ-20261216-001，2026-12-16）

已完成的迁移面（工作区保留）：

1. package.json：`scripts.test` 扩为 `tests/export/*.test.ts tests/ui/*.test.ts tests/config/*.test.mjs tests/bin/*.mjs`；补 `"exports": { ".": "./src/index.ts" }`；mrmime 移入 devDependencies（锁文件已同步）。
2. tests/export 收敛完成：删除 battle / merge / puzzle / ui 四个迁移来源文件；新增 battlecore（M1 轨道、Boss 驻留、召唤/护盾内核时序、越界槽位）4 例、mergecore（手牌上限 8 张、取消与 mergePending）2 例、puzzlecore（长短语、溢出 seed、偷字偏好、无换字边界、掉字池、满槽作废）6 例、controller（v1 迁移、离线体力、存储兜底、后台挂起冻结）4 例——共 16 例真实运行全绿，断言精度与原用例一致；genLevels / levelCurve / rng 原样 20 例全绿。
3. tests/ui 新增 battle / puzzle / merge 三个浏览器用例文件（各 2–3 例，沿用 i_startPreview + i_installClock 装配、真实点击拖拽、clock.runFor/fastForward 推进），typecheck 与 `npm run lint`（0 错误 0 警告）通过；根 README、docs/调试与协作指南、docs/UI预览与接入 的运行说明与目录口径已同步。

**上报前发现两个非本次改动引入的阻塞，交回分析决策：**

1. **守护用例 SC-11 与 SC-21 互斥（分析侧用例缺陷）**：`tests/config/package.test.mjs` 的 `testTestScriptCoversAllTestFiles` 收集器 `f_TEST_FILE = /(?:\.test\.[cm]?js|-tests\.mjs)$/` 只认 .mjs/.cjs/.js，不认 .test.ts——因此 `tests/ui/*.test.ts`、`tests/export/*.test.ts` 任何 .ts 发现项（或 tests/ui 目录项）永远命中不了收集文件、被判「失效通配」红灯；而 SC-21（`testMigratedUiEntriesExist`）又要求存在 `tests/ui` 开头的发现项。两个已确认用例在任何 scripts.test 内容下都无法同时满足。建议分析侧修订收集器纳入 `.test.ts`（如 `/(?:\.test\.[cm]?js|-tests\.mjs|\.test\.ts)$/`），SC-11 即可随本次迁移转绿（当前实测：SC-21 绿、SC-11 红且失败清单恰为两个 .ts 通配）。
2. **预存破损（新发现，非本单三处之一）：litenvi-node 1.2.0 虚拟 bin 执行器不支持本仓 CLI 的 shebang**：`scripts/serve-preview.ts` 使用 `#!/usr/bin/env -S node --experimental-strip-types`，而项目锁定的 litenvi-node 1.2.0 `lite-cmd-node` 只放行标准 node shebang 与 `#!/bin/sh`（`bin 仅支持标准 Node shebang 或 #!/bin/sh`），导致所有经 i_startPreview 虚拟启动的用例——既有 home / campaign 与新增 battle / puzzle / merge、以及 tests/bin 命令测试——在本机全红（既有 home.test.ts 未改动也同红，实为存量问题）。新版 litenvi-node 源码（本机 /Users/adichou/Documents/src/litenvi-node）已支持该 shebang 形态。需人工决策：升级项目 litenvi-node 依赖，或改 CLI 启动方式；两者都会影响确认设计「沿用 litenvi-node 1.2.0」，不宜由开发擅自决定。

复工路径：工作区已停放保留现场；SC-11 修订 + litenvi 决策完成后，复用本工作区跑 `npm run lint` + `npm test`（全量四分区），补齐 test-cases.md 的开发用例登记并上报。

## 实施记录（refine2 交回后重新分析，2026-12-16）

针对开发交回的两个问题，本轮在工作区直接修订并验证（未改业务源码、未动开发实现现场）：

1. **SC-11 / SC-21 互斥修订（用例口径缺陷，已修）**：`tests/config/package.test.mjs` 的收集器 `f_TEST_FILE` 由 `/(?:\.test\.[cm]?js|-tests\.mjs)$/` 修订为 `/(?:\.test\.[cm]?js|\.test\.ts|-tests\.mjs)$/`，收集口径纳入 TS 测试文件，与 SC-21 的 tests/ui 发现项要求不再互斥；不放宽任何断言（孤儿与失效通配仍逐一列出）。同步 README SPEC-01 文字（「含 TS 测试文件 *.test.ts」）。工作区实测：修订后四个清单守护用例（清单保留项目名称 / SC-11 / SC-21 / SC-51）全绿。
2. **litenvi 运行时破损口径（升级依赖，不改 shebang）**：决策依据见「测试运行时依赖口径」节。沙箱证据（/tmp/atb-litenvi-probe，四组探针）：registry 1.2.0 对夹具 bin（env -S shebang）spawn 即拒（`bin 仅支持标准 Node shebang 或 #!/bin/sh`，退出 1）；本地源码（litenvi-node dev 分支 d697f37，REQ-20261216-003）放行并真实执行——.mjs 夹具退出 0 输出标记；.ts 夹具（含 TS 语法）在 `node --import tsx` 宿主加载器下退出 0 输出标记，覆盖真实 serve-preview.ts 的执行形态（虚拟 import 带 query URL 由 tsx 正常转换）。`file:../litenvi-node` 以相对符号链接落地（沙箱 consumer 实测），不写死绝对路径。
3. **新增 SC-63 红灯守护**：`tests/config/package.test.mjs` 新增具名用例 `testRuntimeBinExecutorAcceptsServePreviewShebang`（用例名「测试运行时放行 serve-preview 的 TypeScript bin shebang」）——临时夹具包经虚拟 npm 全局安装后异步 spawn，断言执行器放行并真实执行；同时核对清单声明 litenvi-node 运行时依赖（config 分区证据要求）。当前对 1.2.0 为真实断言红灯（ERR_ASSERTION，退出 1，诊断含执行器拒绝文案），升级后转绿。执行命令与引用块登记于 test-cases.md SPEC-06。

本轮验证结果（工作区）：`npm run lint` 0 错误 0 警告；`npm run typecheck` 通过；SC-11/SC-21/SC-51 及清单守护全绿；SC-63 真实红灯。**复工路径（开发）**：① package.json `dependencies["litenvi-node"]` 改 `"file:../litenvi-node"` 并 `npm install` 同步锁文件；② SC-63 转绿确认；③ `npm run lint` + `npm test` 全量四分区跑绿（ui/bin 用例恢复可运行）；④ 按条目用例文档补登记开发新增用例并上报。上游发布含 REQ-20261216-003 的版本后可切回 registry 精确版本（SC-63 持续守护）。

## 实施记录（dev 复工轮，2026-12-16）

1. **运行时依赖接入**：package.json `dependencies["litenvi-node"]` 改 `"file:../litenvi-node"`，`npm install` 同步 package-lock.json（锁文件记为 `../litenvi-node` 相对链接，落地为符号链接）。本机主仓同级检出 litenvi-node（dev 分支 d697f37，含 bin TypeScript shebang 支持）满足接入前提；条目工作区因 `node_modules` 符号链接共享主仓，`../litenvi-node` 按物理位置解析到同一检出。接入后 SC-63 实测转绿，全部 ui/bin 用例恢复可运行。
2. **新增 UI 用例实跑修复**（第一轮因 litenvi 破损从未实跑，本轮首跑暴露 8 例红灯，逐例归因为用例假设与页面实况的偏差，未改业务源码）：
   - `tests/ui/support/preview.ts`：临时构建显式 `define import.meta.env.DEV = true`（与 `npm run dev` 同口径）——预览页按 DEV 启用「模拟激励视频」（mockAds），换字/复活/升级广告流是已确认用例的断言面，生产口径构建下不可达。
   - battle：发字倒计时改「8 秒起走 + 走动」断言（面板渲染到读取之间已过若干 100ms 帧，恒为 7）；倍速专项断言前移除提前的 2× 切换；图鉴未解锁卡按卡面编号定位（锁定卡不渲染真名，晋灵公=卡号 02），名将册计数改按存档已结识数核对；退出返还体力算术修正（20−2+2=20）。
   - puzzle：inert 断言移入释义 0.8s 展示期内（原在展示结束后读取恒为 null）；清空步骤改选「水」「淹」（桃园结义已拼掉，且「淹」单字非前缀）；开局批废字断言删除（多 seed 探针证实开局批废字恒为 0——败走麦城未拼出前「走」「败」均可用），废字灰显改在第 3 批落地后按出现断言；批次经济断言对齐确定性数据（第 2/3/4 批保底为单刀赴会/败走麦城/大意失荆州——levels.json refillIdioms 烘焙口径），回收/溢出提示因精英掉字计数随 seed 变化改用二选一正则，上批残留计数改 ≥1 与标记一致性核对；文思泉涌 toast 断言移到奖励召唤那次命中（第 3 击只武装不提示）；换字保底候选改为换字池最大难度的两个成语（刮骨疗毒/过五关斩六将，rng 二选一）。
   - merge：用例按真实发字数据重排（第 8 波保底为败走麦城、第 12 波为大意失荆州，文思泉涌使第 4 击直接召唤 Lv2）；选一个非前缀死字「走」拒绝清零连击，使合成场景的召唤全部保持 Lv1（§14.1 连击中断的真实交互）；场上合成第二对改用单刀+大意；家长模式开关后「收起设置」即回到对局（closeModal 直接置空弹窗，不再有暂停面板）。
   - 三处共用的 `f_reachIssue` 去掉「自动点继续」分支（首轮全量并发实测出一次竞态：面板渲染落在两段可见性检查之间时，目标发字面板会被点掉，循环一路点过第 8/12/16 波发字、在第 20 波 Boss 过场烧尽推进预算）。修复后循环只等待面板出现，跨过发字暂停一律由调用方显式点「继续」，并在预算耗尽时带 wave/hp 状态报错。
3. **验证**：`npm run lint` 0 错误 0 警告；`npm run typecheck` 通过；`npm test` 全量四分区（export/ui/config/bin，pretest 先 lint）53 例全绿（竞态修复后实测，运行记录 runtime/dispatch/runs/run-20261216-003/npm-test-final3.log）；稳定性复核见 test-report.md（三新文件循环复跑 + 与同族文件并行）。
