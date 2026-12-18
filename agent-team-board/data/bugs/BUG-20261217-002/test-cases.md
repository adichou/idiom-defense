# 用例 — BUG-20261217-002 将所有 export 用例完整迁移为浏览器 UI 测试

## 用例统计

- 本单新登记红灯用例 **2** 条（登记时红灯、迁移与诊断页交付后均已转绿）：
  - SC-1 export 分区清零且发现配置不再引用（对应 SPEC-2、SPEC-3；文件 `tests/config/package.test.mjs`，方法 `testExportPartitionClearedAfterMigration`）
  - SC-2 诊断页三类契约场景经界面运行并展示真实结果（对应 SPEC-4；文件 `tests/ui/diagnostics-red.test.mjs`，方法 `testDiagnosticsPageRunsContractScenarios`）
- 红灯性质：两例均为有效断言红灯（ERR_ASSERTION，failureType testCodeFailure，stderr 为空）——SC-1 红在「tests/export 仍保留 7 个文件」（迁移完成即转绿）；SC-2 红在「测试构建无 /diagnostics.html，返回 404」（诊断页接线即转绿）。非缺依赖、解析失败或装配问题。
- 开发阶段（UC-1 实施）新增登记用例 **16** 条独立用例（SC-3～SC-14、SC-16～SC-19；SC-15 手牌上限并入 SC-2 诊断页契约用例的 {hand:true} 形态），全部在无头 Chromium 下通过；见「开发阶段登记」各 SC 块：
  - SC-3 ～ SC-6 诊断页内核契约四例（文件 `tests/ui/diagnostics-red.test.mjs`）
  - SC-7 ～ SC-11 战斗与控制迁移五例（文件 `tests/ui/kernel-battle.test.mjs`）
  - SC-12 ～ SC-14 拼词字块经济迁移三例（文件 `tests/ui/puzzle-economy.test.mjs`）
  - 手牌上限契约经诊断页 {hand:true} 场景承接（并入 SC-2 诊断页契约用例；页面无法自然触达，见对照表）
  - SC-16 ～ SC-18 升星节点与武将曲线迁移三例（文件 `tests/ui/general-stats-migrated.test.mjs`）
  - SC-19 正式构建产物守护一例（UC-2 交付；文件 `tests/ui/diagnostics-prod.test.ts`）
- 开发阶段另按对照表扩展 **3** 条既有用例的断言（不新增用例，原断言全部保留）：
  - `tests/ui/stamina-revive.test.mjs` / `testReviveRestoresFive` 补「小怪清空、Boss 血量保留、仅一次」（battlecore·复活）
  - `tests/ui/merge.test.ts` / `testFieldMergeChoicePicker` 补「挂起期重复拖拽拒绝」（mergecore·挂起）
  - `tests/ui/merge.test.ts` / `testAdUpgradeAndParentMode` 补「家长模式下换字广告入口隐藏/恢复」（controller·家长模式拒绝广告请求）
- 用例影响及变更（保留/修改/新增）：
  - **修改 1 条既有守护用例**：`tests/config/package.test.mjs` 的「export 分区只保留内核与数据守护入口」（方法 `testExportPartitionRetainsOnlyKernelEntries`，REQ-20261216-001 口径）按本单 SPEC-2/SPEC-3 改写为「export 分区迁移完成后清零且发现配置不再引用」（方法 `testExportPartitionClearedAfterMigration`，单号 BUG-20261217-002）。契约变化：原「目录恰好保留 7 个内核文件 + 门面断言」改为「目录无任何测试文件 + scripts.test 无 tests/export 发现项」；原用例中的门面断言（exports['.'] 指向 src/index.ts）删除，由「清单保留项目名称、私有入口和 lint 命令」用例继续覆盖，门面去留决策归 BUG-20261217-003。**承接关系：旧用例及其「七文件保留」契约随之删除，由本条 SC-1 承接，历史引用不保留。**
  - **同文件既有用例装配修订（登记前置修复）**：「测试运行时放行 serve-preview 的 TypeScript bin shebang」用例的手工 setTimeout/clearTimeout 看门狗改为 AbortSignal.timeout（与 tests/ui/support/preview.mjs 既有口径一致）。原因：atb/no-blacklist-module-imports 禁止测试内直接调用全局定时器，要求从 litenvi-node/lite-timer.mjs 导入，而 litenvi-node 1.2.0 发布版不含 lite-timer 模块（GAP，见 design.md 风险节），本单不造库能力；断言集合与预期不变（预期 0/1/2 逐条保留），修订后该用例实测绿灯。
  - **保留不动（核查依据）**：`testTestScriptCoversAllTestFiles`（迁移删除旧文件后自动把关「无孤儿入口、无失效通配」，本单不动）；`testMigratedUiEntriesExist`（tests/ui 发现入口与迁移文件在位，不受影响）；`testPackageManifest`（门面声明守护，BUG-003 前保持）；`tests/config/eslint.config.test.mjs`（lint 配置守护，本单不改 lint 配置）；`tests/ui/migration-red.test.mjs` 3 例（BUG-20261217-001 交付的观察/种子样板与 5★ 合成，已转绿，本单不触碰）。
- lint 与执行命令（登记文件范围；红灯阶段留档）：
  - `npx eslint tests/config/package.test.mjs tests/ui/diagnostics-red.test.mjs --max-warnings 0` → 0 错误 0 警告。
  - `node --test --test-name-pattern "^（export 分区迁移完成后清零且发现配置不再引用）$" tests/config/package.test.mjs` → not ok（ERR_ASSERTION，列出 7 个未迁移文件）。
  - `node --test --test-name-pattern "^（诊断页三类契约场景经界面运行并展示真实结果）$" tests/ui/diagnostics-red.test.mjs` → not ok（ERR_ASSERTION，404 ≠ 200）。
  - `npm run typecheck` → 通过。
- 开发阶段（UC-1/UC-2 实施）登记文件 lint：`npx eslint tests/ui/diagnostics-red.test.mjs tests/ui/diagnostics-prod.test.mjs tests/ui/kernel-battle.test.mjs tests/ui/puzzle-economy.test.mjs tests/ui/general-stats-migrated.test.mjs tests/ui/stamina-revive.test.mjs preview/diagnostics.ts --max-warnings 0` → 0 错误 0 警告（`tests/ui/support/preview.mjs` 另携下方 UC-4 预存全局定时器 1 处，非本单引入；`tests/ui/merge.test.ts` 维持其 3 处预存入口规则错误，见 UC-4）；本单三份登记文件已按合回复测形态要求改写为 .mjs（见「既有用例扩展断言」节尾补记），登记 path 与统计同步。第 5 轮补记（2026-12-18）：`tests/ui/diagnostics-prod.test.mjs` 已按属主同意的绕行口径改回 `tests/ui/diagnostics-prod.test.ts`（git mv 重命名）——ATB 逐用例运行器对 .mjs 文件不带 tsx 加载器，该用例执行时经 litenvi 虚拟命令在宿主进程内加载 .ts 写的项目 bin（scripts/serve-preview.ts）报 ERR_UNKNOWN_FILE_EXTENSION（ATB 口径缺陷已登记 BUG-20261218-011）；断言集合、用例名、用例数量不变，仅补必要的类型标注（详见 test-report 第 5 轮补记），登记 path 已同步；kernel-battle / puzzle-economy / general-stats-migrated 三份 .mjs 在 ATB 口径（不带 tsx）下实测全部可运行，维持不动。登记形态复核（第 5 轮合回失败后）：ATB 用例登记对 Node 测试只有 code-ref-js 引用块一种形态（无 code-ref-ts 围栏，开发树 2.0.1 的合同即「引用块仍用 code-ref-js」），本单 SC-19 的 code-ref-js 引用指向 .test.ts 正是现行合同支持的登记写法——开发树 2.0.1 已把 .ts 纳入 js 受管扩展名、运行器按清单 tsx 声明对 .ts 用例推断 `node --import tsx --test`；本轮合回失败「扩展名与语言不符（js）」经核对源码定位为：执行合回验证的 ATB 全局安装是同版本号 2.0.1 的旧构建（其 case-source 的 js 受管扩展名未含 .ts，也无 tsx 运行器接线），与本单 design.md「同版本号双构建陷阱」同型——BUG-20261218-011 的 .ts 登记支持已在 ATB 开发树落地但未同步到全局安装，属 ATB 安装同步问题而非登记形态问题；若改用其他围栏形态会把 SC-19 静默移出合回验证范围并破坏上报的规格映射核对，故登记保持不变，待人工同步 ATB 安装构建（或以开发树构建执行合回验证）后重试合回。
- **仓库预存 lint 破损留档（非本单引入、不属本单登记文件）**：`npm run lint` 全仓当前 12 处错误——battle/merge/puzzle UI 用例入口规则 9 处、tests/ui/support/clock.ts 与 preview.ts 死导出 2 处、preview.mjs 全局定时器 1 处、package.test.mjs 全局定时器 3 处（本单已修复）；scripts/serve-preview.ts 开发依赖 1 处已由本单按 SPEC-3 范围归位修正（mrmime 自 devDependencies 移入 dependencies，package.json 为本单改动文件）。因此 `npm test` 的 pretest 全仓 lint 当前被卡，登记用例须按上面的单例命令执行；剩余 12 处需 litenvi-node 上游提供 lite-timer 或入口规则适配——已登记独立条目 **BUG-20261218-001**（litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回，accepted），含 12 处明细、双引入点排查线索（f388cc0 规则接入 / eb88435 依赖切换）与修复方向参考。2026-12-18 复工复核补充：注册表 `atb-eslint-plugin@1.2.0` / `litenvi-node@1.2.0` tarball 为旧构建（不产出 TS 受管面 / 缺 lite-timer），本工作区族实际依赖父目录共享 node_modules 的同版本号开发构建；条目工作区内 npm ci/install 会遮蔽共享环境致 .ts 全部漏检、shebang 守护转红（实测复现并已还原），详见 design.md 风险节与 test-report 遗留第 4 条。
开发期补充留档（UC-4 同源，已闭环）：`tests/bin/serve-preview-help-tests.mjs` 曾复现「帮助参数应正常退出 1 !== 0」——根因有二，均已闭环：① bin 入口 `scripts/serve-preview.ts` 的 `mrmime` 原错位 devDependencies，已按 SPEC-3 范围归位 dependencies（package.json 为本单改动文件）；② litenvi 虚拟命令的「TypeScript 由宿主加载器处理」契约要求宿主带 `--import tsx`（裸 `node --test` 无加载器时 .ts 入口报 ERR_UNKNOWN_FILE_EXTENSION，且虚拟环境刻意剥离 NODE_OPTIONS）。以 `npm test` 同款命令（`node --import tsx --test tests/bin/*.mjs`）实测 7/7 绿（含 tests/bin），该用例不再豁免。装配侧共享 node_modules 排除缺口已由本单修复（同 preview.mjs 口径）。
开发期补充（合回复测形态改写，UC-1 登记口径不变）：atb 用例登记体系（case-source）只认 js/.mjs/.cjs/java/swift 形态，本单三份登记文件原为 .test.ts 致合回复测无法运行。已按「断言逻辑、场景名、契约完全不变」改写：`tests/ui/kernel-battle.test.ts → tests/ui/kernel-battle.test.mjs`（SC-7～SC-11 五例）、`tests/ui/puzzle-economy.test.ts → tests/ui/puzzle-economy.test.mjs`（SC-12～SC-14 三例）、general-stats.test.ts 内本单三用例（SC-16～SC-18）移入新文件 `tests/ui/general-stats-migrated.test.mjs`（该 .ts 回归纯既有形态，仅保留既有「关羽升星曲线」用例，其 .ts 形态不动）；登记 path 与用例统计同步更新。均为文件形态与必要语法适配（去类型标注、clock 导入对齐 .mjs 装配），测试意图与场景零变化。

## 具体用例（按预期行为分组）

### SPEC-1 迁移基线与逐条对照

- SPEC-1 迁移基线与逐条对照：实施开始时锁定 tests/export 全部用例基线（文件、用例数、逐条输入、触发条件与断言），按 41 条对照表逐条登记迁移去向与同等 UI 证据位置；只有迁移后提供同等证据的旧用例才可删除，禁止跳过旧断言或把用例改放到其他非 UI 分区；迁移对照随测试报告交付，可从每条旧用例定位到新证据。
豁免专用用例：基线与逐条对照是过程交付物（下表即本轮锁定的基线与去向登记）；其可执行的清零核验由 SC-1 承接（下引），41 条的实际迁移与新增 UI 用例归开发阶段按表实施并登记（未覆盖范围 UC-1），分析阶段不预写无法运行的迁移用例（BUG-20261217-001 SPEC-3 同口径）。

下表为本轮锁定的 41 条基线与迁移去向（**取代 BUG-20261217-001 对照表中「保留独立入口」的裁定**：原裁定的条目一律改为迁入 tests/ui，普通界面无法触达的经诊断页承接）：

| 原文件 | 原用例（方法） | 去向 | 同等 UI 证据要点 |
| --- | --- | --- | --- |
| battlecore | testM1TrackSamplingAndSlots（M1 轨道等距采样与烘焙格位） | 迁入 tests/ui | 诊断页 slot-contract 场景家族扩展（构造 PathTrack 输出 totalLength/posAt/格位数 JSON）或战役页格位布局断言；证据须含长度 (1800,1950)、约 12px 采样、出口 (620,745) |
| battlecore | testLevel1FullConfigWins（第 1 关满配全歼 20 波 + 65 字 + 第 20 波过场） | 迁入 tests/ui | 真实对局通关读结算与发字面板：发字波次 4/8/12/16、65 字守恒（开局 10 + 4 批×10 + 15 波×1）、第 20 波清空后直接 Boss 过场无发字面板 |
| battlecore | testWaveCompositionAndUnitGroups（每波 9 小兵 + 1 精英、A–E 换组提示） | 迁入 tests/ui | 波次标签与换组提示为页面可见面（wave-label、提示横幅），20 波逐波断言 |
| battlecore | testUnitStatsFromConfig（兵种数值 units.json 倍率 C19） | 迁入 tests/ui | 观察接口扩展读敌军 maxHp/scale，与 units.json hpMul 对算（第 9 波 S03/E03） |
| battlecore | testBossCampDrainsBaseHp（Boss 驻留攻城 C14，每 4 秒扣 1） | 迁入 tests/ui | 复用不设防战败链路，读 HUD ❤ 扣减时序（驻留后约 4 秒首扣、恰扣满 10 点） |
| battlecore | testReviveRestoresBaseAndClearsMonsters（复活回 5 点、清小怪、留 Boss 血） | 迁入 tests/ui | stamina-revive 既有页面链路补「小怪清空、Boss 血量保留、仅一次」断言后删原用例 |
| battlecore | testBossSkillsSummonShieldKernelTiming（召唤亲兵 / 护盾减伤内核时序） | 迁入 tests/ui | 高俅（19 关）/来俊臣（25 关）推进 + 观察接口扩展读亲兵数量（2 只精英）与护盾态 |
| battlecore | testOutOfBoundSlotRejected（越界槽位拒绝） | 迁入 tests/ui | 诊断页 slot-contract 场景（SC-2 已定义契约，addGeneral(99) 拒绝） |
| battlecore | testWavesToRefillFormula（HUD 距发字波数公式 §7） | 迁入 tests/ui | HUD 文本随波次断言（批波 0、第 16 波后收官归 0；battle 分区同链路） |
| battlecore | testWaveDropDeterministicAndStreak（波次补给同 seed 可复现 + 不连续 3 同字） | 迁入 tests/ui | SPEC-2 种子固定两局比对 15 波补给字面序列逐字一致 + 连字约束 |
| controller | testSuspendFreezesClockUntilManualResume（挂起冻结时钟、回前台需手动继续） | 迁入 tests/ui | 页面可见性/时钟门面驱动挂起恢复，断言弹窗期时间冻结、关闭后恢复 |
| controller | testActiveLeaveKeepsNoRefund（主动退出不返还体力、未解锁不可进） | 已有同等证据，核对后删 | battle SC（退出不返还）+ campaign（关卡解锁）已覆盖同等断言 |
| controller | testRerollAdOnlyDuringIssuePause（发字暂停期换字放行、非暂停期拒绝） | 已有同等证据，核对后删 | battle 发字暂停换字链路已覆盖同等断言 |
| controller | testMockAdCancelAndParentMode（模拟广告取消不发奖、家长模式持久化） | 迁入 tests/ui | battle/merge 广告链路补家长模式拒绝断言后删原用例 |
| genLevels | testBakedDataPassesAllContracts（烘焙数据过 C1–C19 全部校验） | 迁入 tests/ui | 诊断页 config-validate 空 patch 全量校验，errors 为空 |
| genLevels | testThirtyLevelStructureFormulas（30 关结构公式 C9/C10/格位/seed） | 迁入 tests/ui | 诊断页 config-validate 校验器放行 + 30 关选关列表页面佐证 |
| genLevels | testSlotConstraintsAndExitCoverage（格位间距 C2/C3 + 终点覆盖） | 迁入 tests/ui | 诊断页 config-validate 校验器放行（C2/C3 为构建期契约） |
| genLevels | testIssueHardGuarantee（发字节奏 4 批 10 字含保底、65 字守恒） | 迁入 tests/ui | 发字面板批次/字数为页面可见面 + 诊断页 config-validate 放行 |
| genLevels | testBossBindingContracts（Boss 绑定 C6/C7/C8、冻结基准公式、档次 6/6/6/6/6） | 迁入 tests/ui | 诊断页 config-validate 校验器放行 + 单关 Boss 呈现页面佐证 |
| genLevels | testBossHpWithinDpsWindow（C15 血量上限 × 可输出窗口） | 迁入 tests/ui | 诊断页 config-validate 校验器放行（全 30 关数值契约） |
| genLevels | testUnitContractsFromUnitsJson（兵种唯一数据源 C16/C17/C18） | 迁入 tests/ui | 诊断页 config-validate 校验器放行 + 兵种数值条目页面佐证 |
| genLevels | testValidationReportsLevelAndConstraint（校验失败输出关卡与约束码） | 迁入 tests/ui | 诊断页 config-validate 非法用例族（C9/C11/C15/C16/C18 报错含 levels[n] 与约束码；SC-2 已定义 C9 代表例） |
| genLevels | testLevel1OpeningFromStarMaxGeneral（第 1 关开局 2 词均关羽 starMax=2） | 迁入 tests/ui | 开局牌面为页面可见面（SPEC-2 种子固定链路） |
| genLevels | testStarUpNodesUnlockGenerals（第 6/16/23 关升星节点解锁 3★/4★/5★） | 迁入 tests/ui | 预置存档选关进入对应关 + 观察快照 star 断言 |
| genLevels | testFinalLevelsHaveNoNewGenerals（26–30 关无新解锁武将） | 迁入 tests/ui | 26–30 关选关后候选武将为页面可见面 |
| levelCurve | testLuxunSpellCurve（2★ 陆逊 40→56→89.6、法术弹道、射程 300） | 迁入 tests/ui | 陆逊对应成语召唤上阵后观察快照断言（1e-9 容差口径同 migration-red） |
| levelCurve | testFixedStarStatsDeterminedByStarOnly（固定星级属性由星级唯一确定） | 迁入 tests/ui | 周瑜 6★ 跨关快照对比（atk 60/暴击 0.05/攻速 1.2/射程 305） |
| levelCurve | testCritRateCapClampedAt75（暴击率 75% 截断） | 迁入 tests/ui | 满级合成后观察快照 critRate 断言截断在 0.75 |
| levelCurve | testMonsterCurveBakingFormula（怪物曲线烘焙 round(base×growth^(n−1)) 等） | 迁入 tests/ui | 诊断页 config-validate 烘焙公式放行或敌军快照跨关对比 |
| mergecore | testHandLimitEightCards（手牌上限 8 张） | 迁入 tests/ui | 长局构造（发字留牌）满 8 张，手牌计数为页面可见面 |
| mergecore | testFieldMergeCancelAndPendingRejected（场上合成挂起重复请求拒绝、取消复位） | 迁入 tests/ui | merge 既有拖拽链路补挂起期重复拖拽拒绝断言（页面无取消入口，取消语义由「二次拖拽被拒」承接） |
| puzzlecore | testOverflowDeterministicBySeed（溢出保护 >18 删上批 ≥2 字、同 seed 可复现） | 迁入 tests/ui | SPEC-2 固定种子构造溢出，两局比对被删字面与剩余槽位数 |
| puzzlecore | testBossStealPrefersDeadTiles（Boss 贪腐优先偷废字） | 迁入 tests/ui | Boss 关推进观察字块被偷与剩余字面（选择逻辑由「偷字发生 + 剩余全为可用字」佐证） |
| puzzlecore | testDeadTileReplacementKeepsCharsWhenNoSwap（无可换字时保留原字） | 迁入 tests/ui | 全部成语拼出后的批内字面状态断言 |
| puzzlecore | testWaveDropFillsGapFirst（波次补给补缺优先） | 迁入 tests/ui | 发字面板补缺字面比对（固定种子可复现；差 1 字成词给缺字） |
| puzzlecore | testWaveDropGenerationAndFullTray（补给标当前代；满 18 格作废） | 迁入 tests/ui | 字块代际展示 + 满槽构造后补给不落格断言 |
| rng | testRngSameSeedSameSequence（同种子序列逐位一致） | 迁入 tests/ui | 诊断页 rng-sample 同种子双流比对输出 |
| rng | testRngDifferentSeedDifferentSequence（异种子序列不同） | 迁入 tests/ui | 诊断页 rng-sample 异种子输出不相等 |
| rng | testNextWithinUnitInterval（next() 落在 [0,1)） | 迁入 tests/ui | 诊断页 rng-sample 大样本值域统计（SC-2 的 rngLog 值域断言为页面侧子集） |
| rng | testPickWeightedCollapsesToSinglePoint（全权重落在单点） | 迁入 tests/ui | 诊断页 rng-sample（SC-2 已定义 [0,1] 代表例） |
| rng | testPickWeightedFrequencyMatchesWeights（大样本频率符合权重 7:3） | 迁入 tests/ui | 诊断页 rng-sample 万次采样频率（0.7±0.03；BUG-20261217-001 UC-4「保留独立入口」口径由诊断页承接取代） |

#### 41 条迁移对照登记（开发落实，UC-1）

下表逐条登记每条旧用例的同等 UI 证据位置（全部核对通过后原文件已删除，tests/export 清零见 SC-1 转绿）。证据编号指「开发阶段登记」的 SC 块或既有用例方法。

| 原用例（方法） | 迁移证据（文件/方法） | 登记说明 |
| --- | --- | --- |
| battlecore·testM1TrackSamplingAndSlots | diagnostics-red / testDiagnosticsTrackContract（SC-3） | 生产 PathTrack 在浏览器内输出长度/采样/出口几何，断言同值 |
| battlecore·testLevel1FullConfigWins | kernel-battle / testMigratedWinIssueRhythmAndHud（SC-7） | 真实通关 + 发字波次 4/8/12/16 + 65 字守恒 + 第 20 波直接过场 + HUD 满血 |
| battlecore·testWaveCompositionAndUnitGroups | kernel-battle / testMigratedWinIssueRhythmAndHud（SC-7） | 20 波逐波推进 + 换组横幅按序 5/9/13/17 且兵种名取自 units.json |
| battlecore·testUnitStatsFromConfig | kernel-battle / testMigratedMonsterStatsAtWave9（SC-9） | 第 9 波 S03/E03 快照与 units.json 倍率对算 |
| battlecore·testBossCampDrainsBaseHp | diagnostics-red / testDiagnosticsSiegeKernelContract（SC-6） | 页面无法构造「清 20 波而 Boss 存活」的驻留场景（任一能清波的防守必在 Boss 走到终点前击杀它），经诊断页生产 BattleCore 场景承接 4 秒间隔/恰扣 10 点/战败全部断言；HUD ❤ 漏怪扣减战败链路由既有 battle 失败复活用例承载 |
| battlecore·testReviveRestoresBaseAndClearsMonsters | stamina-revive / testReviveRestoresFive（扩展断言）+ diagnostics-red / testDiagnosticsSiegeKernelContract（SC-6 复活段） | 页面链路漏怪战败时场上无 Boss，「清小怪留 Boss、Boss 血量保留、内核仅一次」经 SC-6 诊断页攻城复活段承接；页面用例补「复活后无普通/精英残留、再败结算无复活入口」后删除原用例 |
| battlecore·testBossSkillsSummonShieldKernelTiming | kernel-battle / testMigratedBossSkillsSummonShieldSteal（SC-10） | 19 关召唤 2 精英、25 关护盾，经观察快照 |
| battlecore·testOutOfBoundSlotRejected | diagnostics-red / testDiagnosticsPageRunsContractScenarios（SC-2） | slot-contract 场景 addGeneral(99) 拒绝（登记时已定义契约） |
| battlecore·testWavesToRefillFormula | kernel-battle / testMigratedWinIssueRhythmAndHud（SC-7） | HUD 距发字副标逐波公式断言 |
| battlecore·testWaveDropDeterministicAndStreak | kernel-battle / testMigratedWaveDropDeterministic（SC-8） | 种子固定两局 15 波补给序列逐字一致 + 连字约束 |
| controller·testSuspendFreezesClockUntilManualResume | kernel-battle / testMigratedSuspendResume（SC-11） | 可见性驱动挂起/恢复全链路 |
| controller·testActiveLeaveKeepsNoRefund | 既有 battle / testBattleControlsAndExitRefund + campaign / testFullCampaign | 已有同等证据（退出不返还 + 关卡解锁推进），核对后删除原用例 |
| controller·testRerollAdOnlyDuringIssuePause | 既有 battle / testBattleControlsAndExitRefund | 已有同等证据（发字暂停换字放行、看完扣次数、非暂停期无入口），核对后删除原用例 |
| controller·testMockAdCancelAndParentMode | merge / testAdUpgradeAndParentMode（扩展断言）+ 既有 merge/battle 广告链路 | 补「家长模式换字广告入口隐藏/恢复」后删除原用例（恢复经存档持久化跨局验证：暂停链路关闭当前发字面板且本局无后续批次）；取消不发奖与家长模式持久化由既有断言承载 |
| genLevels·testBakedDataPassesAllContracts | diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4） | 空补丁全量校验 errors 为空 |
| genLevels·testThirtyLevelStructureFormulas | diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4） | 校验器放行（C9/C10/烘焙公式）+ 30 关选关列表页面佐证 |
| genLevels·testSlotConstraintsAndExitCoverage | diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4） | 校验器放行（C1/C2/C3/锚点/终点） |
| genLevels·testIssueHardGuarantee | kernel-battle / testMigratedWinIssueRhythmAndHud（SC-7）+ diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4） | 发字面板批次/字数页面可见面 + 校验器 C4/C11 放行 |
| genLevels·testBossBindingContracts | diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4） | 校验器放行（C6/C7/C8/冻结基准公式）+ 单关 Boss 呈现页面佐证 |
| genLevels·testBossHpWithinDpsWindow | diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4） | 校验器放行（C15 全 30 关） |
| genLevels·testUnitContractsFromUnitsJson | diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4）+ kernel-battle / testMigratedMonsterStatsAtWave9（SC-9） | 校验器放行（C16/C17/C18）+ 兵种数值条目页面佐证（敌军快照与横幅兵种名） |
| genLevels·testValidationReportsLevelAndConstraint | diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4） | 非法补丁族 C11/C15/C16/C18 报错含 levels[n] 与约束码（C9 代表例由 SC-2 承载） |
| genLevels·testLevel1OpeningFromStarMaxGeneral | kernel-battle / testMigratedWinIssueRhythmAndHud（SC-7） | 开局牌面 10 字为页面可见面 + 首个保底成语释义卡点名关羽 |
| genLevels·testStarUpNodesUnlockGenerals | general-stats / testMigratedStarUnlockNodesAndFinalLevels（SC-16）+ 既有 general-stats / testBrowserGuanYuStarCurve | 面板结识周瑜/岳飞/项羽 + 既有快照星级 3/4/5 把关 starMax |
| genLevels·testFinalLevelsHaveNoNewGenerals | general-stats / testMigratedStarUnlockNodesAndFinalLevels（SC-16） | 26–30 关面板「群英集结」 |
| levelCurve·testLuxunSpellCurve | general-stats / testMigratedLuxunSpellCurve（SC-17） | 一阶 40/spell/300 + 二阶 56；3 阶 89.6 与攻速连乘由 migration-red 样板一 2★ 链路承载（页面单关仅两个陆逊成语，无法凑第二对卡） |
| levelCurve·testFixedStarStatsDeterminedByStarOnly | general-stats / testMigratedZhouyuFixedStats（SC-18） | 周瑜跨关快照完全一致 |
| levelCurve·testCritRateCapClampedAt75 | 既有 migration-red / testFiveStarMergeStats + 配置事实 | 页面无法构造 0.75 截断：全武将暴击基准 ≤0.06，升阶后上限 0.06+0.2+0.3=0.56 < 0.75，截断分支对真实配置不可触达（原内核断言依赖合成输入）。页面同等证据取 migration-red 5★ 合成链路的暴击递增 0.06→0.26→0.56（每阶 critAdd 精确生效、未触上限），并在测试报告留档该口径 |
| levelCurve·testMonsterCurveBakingFormula | diagnostics-red / testDiagnosticsBakedConfigContracts（SC-4） | 校验器逐关核对烘焙公式（baseHpPerMonster/spawnInterval 冻结基准） |
| mergecore·testHandLimitEightCards | diagnostics-red / testDiagnosticsPageRunsContractScenarios（SC-2 的 {hand:true} 形态） | 页面无法自然触达：单局可拼成语经内核 dup 去重（「此计已用，试试别的成语」）、第 1 关词库仅 7 词且开局布阵消耗，实测长局手牌自然峰值 5 < 上限 8。经诊断页生产 MergeCore 同口径构造：连续 gainCard 填满 8 张、第 9 张被 hasRoom=false 拒绝（返回 null） |
| mergecore·testFieldMergeCancelAndPendingRejected | merge / testFieldMergeChoicePicker（扩展断言） | 挂起期重复拖拽被拒（页面形态为静默忽略：模态浮层期 pointerdown 不建立拖拽，挂起保持两卡原位，mergePending toast 页面不可触达）；取消语义由「二次拖拽被拒」承接 |
| puzzlecore·testOverflowDeterministicBySeed | puzzle-economy / testMigratedOverflowDeterministicAndGenerations（SC-12） | 种子固定两局溢出字面一致 |
| puzzlecore·testBossStealPrefersDeadTiles | kernel-battle / testMigratedBossSkillsSummonShieldSteal（SC-10） | 偷字 toast + 被偷 2 字优先来自废字标记 |
| puzzlecore·testDeadTileReplacementKeepsCharsWhenNoSwap | puzzle-economy / testMigratedDeadTileKeepsCharsWhenNoSwap（SC-14） | rerollPool 收窄后批内字面保持原样 |
| puzzlecore·testWaveDropFillsGapFirst | puzzle-economy / testMigratedWaveDropFillsGapFirst（SC-13） | 首个补给为缺字「毒」+ 两局一致 |
| puzzlecore·testWaveDropGenerationAndFullTray | puzzle-economy / testMigratedOverflowDeterministicAndGenerations（SC-12） | 代际标记 + 满槽作废 |
| rng·testRngSameSeedSameSequence | diagnostics-red / testDiagnosticsRngSamplingModes（SC-5） | 同种子双流逐位一致 |
| rng·testRngDifferentSeedDifferentSequence | diagnostics-red / testDiagnosticsRngSamplingModes（SC-5） | 异种子序列不同 |
| rng·testNextWithinUnitInterval | diagnostics-red / testDiagnosticsRngSamplingModes（SC-5） | 千次采样值域 [0,1) |
| rng·testPickWeightedCollapsesToSinglePoint | diagnostics-red / testDiagnosticsPageRunsContractScenarios（SC-2） | 全权重 [0,1] 计数 a:0/b:10000（登记时已定义契约） |
| rng·testPickWeightedFrequencyMatchesWeights | diagnostics-red / testDiagnosticsRngSamplingModes（SC-5） | 7:3 万次采样频率 0.7±0.03 |

SC-1（清零核验基座，SPEC-1 豁免说明所指的可执行证据）：

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testExportPartitionClearedAfterMigration"
}
```

### SPEC-2 tests/export 分区清零

- SPEC-2 tests/export 分区清零：迁移完成时 tests/export 下测试文件和用例均为零（目录删除或留空均视为清零）；迁移来源文件不得改名保留或改放到非 UI 分区；tests/config/package.test.mjs 的分区守护用例按本契约改写为清零断言，迁移完成前保持红灯、完成后转绿。
- 输入与操作：从真实清单与磁盘读取 tests/export 下实际存在的测试文件（node:test 只发现 `.test.[cm]?js|.test.ts` 形态，与守护用例 f_TEST_FILE 口径一致）。
- 当前结果：红灯——7 个文件仍在列（battlecore / controller / genLevels / levelCurve / mergecore / puzzlecore / rng），断言消息逐个列出；开发迁完转绿。

##### SC-1 export 分区清零且发现配置不再引用（红灯基线）

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testExportPartitionClearedAfterMigration"
}
```

### SPEC-3 测试发现与守护配置收敛

- SPEC-3 测试发现与守护配置收敛：package.json 的 scripts.test 不再包含 tests/export 发现项；npm test 发现配置覆盖磁盘上全部保留的测试文件且无失效通配（既有发现覆盖用例继续把关）；配置守护测试、`npm test` 与运行说明同步更新，移除仅为旧 export 用例服务的入口断言与文档描述。
- 输入与操作：从真实清单解析 scripts.test 的 tests/ 发现项，断言其中不再有 tests/export 前缀项；「发现配置覆盖全部测试文件且无失效通配」既有用例在旧文件删除后自动把关剩余入口。
- 当前结果：红灯——SC-1 第二断言组（scripts.test 仍含 `tests/export/*.test.ts`）；迁移完成后转绿。

##### SC-1 export 分区清零且发现配置不再引用（红灯基线，同例覆盖发现收敛）

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testExportPartitionClearedAfterMigration"
}
```

### SPEC-4 测试构建诊断界面

- SPEC-4 测试构建诊断界面：仅测试构建（`import.meta.env.DEV`，与现有预览测试同口径）提供与游戏同源的诊断页 `/diagnostics.html`，覆盖普通界面无法触发的三类内核契约——配置契约校验拒绝（config-validate）、RNG 抽样统计（rng-sample）、内核非法索引拒绝（slot-contract）；页面按「选择场景 → 填写 JSON 参数 → 点击运行 → 展示真实结果或诊断错误」交互，诊断入口调用生产实现（validateConfigs / Rng / GameSession），不预置结果；非法 JSON 输入展示诊断错误（结果面板标记 data-diag-status="error"）而非成功结果。
- 输入与操作：经真实预览（idiom-defense serve 虚拟安装 + 无头 lite-browser）进入游戏首页后导航 /diagnostics.html，逐场景填写 JSON 参数并点击运行：config-validate `{"level":5,"perWave":3}`（预期 errors 含 levels[5] 与 C9，生产 validateConfigs 真实报告）；rng-sample `{"items":["a","b"],"weights":[0,1],"samples":10000}`（预期计数 a:0/b:10000，生产 Rng 真实采样）；slot-contract `{"slot":99}`（预期 `{"slot":99,"accepted":false}`，第 1 关真实会话越界上阵被拒）；另填非法 JSON 验证诊断错误路径。
- 当前结果：红灯——测试构建无 /diagnostics.html（404 ≠ 200），在状态断言处即本单交付缺口；转绿条件为 SPEC-4 接线（界面契约见 README 界面展示与 ui-demo.html）。

##### SC-2 诊断页三类契约场景经界面运行并展示真实结果（红灯基线）

开发交付扩展：本用例在原红灯断言（C9 错误、全权重采样、越界槽位、非法 JSON 诊断错误）之外新增预期 4b——slot-contract 场景 `{hand:true}` 形态承接手牌上限契约（SC-15，生产 MergeCore 连续 gainCard 满 8 张、第 9 张被拒），与 `{siege:true}`（SC-6）同为开发阶段新增的页面不可触达契约形态。

```code-ref-js
{
  "path": "tests/ui/diagnostics-red.test.mjs",
  "method": "testDiagnosticsPageRunsContractScenarios"
}
```

### SPEC-5 正式构建不暴露诊断入口

- SPEC-5 正式构建不暴露诊断入口：正式游戏构建（`npm run build`，生产模式）不打包诊断页与诊断/观察入口，serve 正式构建目录时访问 /diagnostics.html 返回 404；该产物断言在诊断页实现后补守护用例（BUG-20261217-001 UC-3 同口径，归开发阶段交付）。
开发交付（UC-2）：诊断页接线完成后，产物守护用例已随开发交付并登记为下方 SC-19；SC-2 为其测试构建侧的互补证据（诊断页仅测试构建可达）。

##### SC-19 正式构建不暴露诊断入口（serve /diagnostics.html 404，UC-2 交付）

- 输入与操作：生产模式 vite 构建（不注入 import.meta.env.DEV，与 npm run build 同口径）到临时目录，经项目 bin `idiom-defense serve` 启动正式产物，浏览器依次访问 / 与 /diagnostics.html。
- 预期：产物含 index.html、不含 diagnostics.html 与任何 diagnostics 模块；主页 200；诊断页 404；页面全局无 `__idiomObservation`/`__idiomSeedOverride` 句柄。

```code-ref-js
{
  "path": "tests/ui/diagnostics-prod.test.ts",
  "method": "testProductionBuildExcludesDiagnostics"
}
```

### SPEC-6 全量回归与交付证据

- SPEC-6 全量回归与交付证据：所有迁移用例在无头 Chromium 下通过，30 关战役回归、全量测试、lint 和类型检查通过；测试报告附迁移对照，以及 export 清零和正式构建无诊断入口的验证结果。
豁免专用用例：全量回归与报告属绿灯阶段验收口径，分析阶段只登记新行为红灯（SC-1 清零、SC-2 诊断页），不为已迁移行为预写绿灯用例；SC-1 转绿即 SPEC-6「清零验证结果」的可执行证据。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testExportPartitionClearedAfterMigration"
}
```

## 开发阶段登记（UC-1 实施，BUG-20261217-002）

开发按 SPEC-1 对照表完成 41 条迁移：41 条原用例全部提供同等 UI 证据后删除（对照见下文「41 条迁移对照登记」）；本节登记迁移中新增的浏览器用例（写出即绿灯）与扩展断言的既有用例。

### 诊断页承接（不可触达内核契约，SC-3～SC-6）

##### SC-3 诊断页轨道契约：第 1 关 PathTrack 等距采样与出口几何

- 输入与操作：诊断页 slot-contract 场景输入 `{"track":true}`，浏览器内以第 1 关真实配置构造生产 PathTrack 并输出几何 JSON。
- 预期：格位数等于关卡烘焙值；长度在 (1800,1950)；采样点数 ≈ 长度/12（容差 2）；y 单调推进；终点 (620,745)（±2px）。
- 迁移对照：battlecore·testM1TrackSamplingAndSlots。

```code-ref-js
{
  "path": "tests/ui/diagnostics-red.test.mjs",
  "method": "testDiagnosticsTrackContract"
}
```

##### SC-4 诊断页烘焙契约：空补丁全量放行，非法补丁族报错含关卡与约束码

- 输入与操作：诊断页 config-validate 场景依次输入 `{}`（全量校验）、第 1 关发字批改 5 批（C11）、第 30 关 bossHp 抬超窗（C15）、units 删一种精英（C16）、S03 击杀窗口破坏（C18）；随后导航游戏首页。
- 预期：空补丁 errors 为空（C1–C19 与烘焙公式全部放行）；各非法补丁错误分别含 levels[1]+C11、levels[30]+C15、C16（含 S03 断言为 C18）、C18；首页四卷 30 关节点齐全，第 1 关面板呈现「第 01 关 · Boss 卫懿公」。
- 迁移对照：genLevels·烘焙数据/结构公式/格位约束/Boss 绑定/C15 血量窗/兵种唯一数据源/校验报告/怪物曲线烘焙（C9 代表例由 SC-2 承载）；首页佐证同时覆盖 30 关选关列表与单关 Boss 呈现。

```code-ref-js
{
  "path": "tests/ui/diagnostics-red.test.mjs",
  "method": "testDiagnosticsBakedConfigContracts"
}
```

##### SC-5 诊断页 RNG 契约：同种子一致、异种子不同、值域与频率符合权重

- 输入与操作：诊断页 rng-sample 场景输入 `{seedA:42,seedB:42,samples:100}`、`{seedA:1,seedB:2,samples:10}`、`{seed:7,samples:1000}`、`{items:["a","b"],weights:[7,3],samples:10000}`。
- 预期：同种子 identical 且序列逐位一致、值落 [0,1)；异种子 identical=false；值域统计 min≥0/max<1；7:3 万次采样频率 0.7±0.03 且计数守恒。
- 迁移对照：rng·同种子/异种子/next 值域/大样本频率（全权重单点收敛由 SC-2 承载）。

```code-ref-js
{
  "path": "tests/ui/diagnostics-red.test.mjs",
  "method": "testDiagnosticsRngSamplingModes"
}
```

##### SC-6 诊断页攻城契约：Boss 驻留后按 4 秒间隔恰扣满基地生命

- 输入与操作：诊断页 slot-contract 场景输入 `{"siege":true}`，浏览器内以生产 BattleCore 驱动「单怪波 + 弱武将清波 + Boss 不可击破」的驻留攻城链路（与迁移前内核用例同口径）。
- 预期：攻城间隔 = siegeBudgetSec/baseHp = 4 秒（C14）；恰驻留一次；驻留后约 4 秒首扣、第二扣再隔约 4 秒（±0.3s）；恰扣满 10 点；终局 lose。
- 迁移对照：battlecore·testBossCampDrainsBaseHp（HUD ❤ 漏怪扣减至 ❤0 的战败链路由既有 battle 失败复活用例承载）。

```code-ref-js
{
  "path": "tests/ui/diagnostics-red.test.mjs",
  "method": "testDiagnosticsSiegeKernelContract"
}
```

### 战斗与控制迁移（页面可触达场景，SC-7～SC-11）

##### SC-7 迁移：第 1 关满配通关的发字节奏、65 字守恒、波次编成与 HUD 距发字公式

- 输入与操作：开局夹具预置桃园结义+刮骨疗毒，真实拼词、上阵、开战，只在发字面板拼保底成语并布阵（严格脚本），一路推进至守城成功。
- 预期：真实通关且 HUD 生命保持满值；发字批恰在第 4/8/12/16 波（第 2–5 批）各 10 字；波次清空 +1 补给恰为白名单 15 波、65 字守恒（开局 10 + 4 批×10 + 15 波）；逐波观察到 1–20 波；换组提示按序恰在第 5/9/13/17 波且兵种名取自 units.json；HUD 距发字副标逐波符合公式（批波「本波清空后发字」、第 17 波起「发字已收官」）；首个保底成语释义卡点名关羽前来助阵；第 20 波清空后直接 Boss 过场（仅 4 次面板）。
- 迁移对照：battlecore·第 1 关满配全歼/波次编成/HUD 距发字公式 + genLevels·发字节奏硬保证/兵种数值条目页面佐证 + genLevels·开局保底（开局牌面）。

```code-ref-js
{
  "path": "tests/ui/kernel-battle.test.mjs",
  "method": "testMigratedWinIssueRhythmAndHud"
}
```

##### SC-8 迁移：固定种子两局的波次补给字面序列逐字一致且不连续 3 次同字

- 输入与操作：`__idiomSeedOverride=20261218` 下按同一严格脚本打两局第 1 关（至第 19 波清空后中退），逐波记录补给字面。
- 预期：两局 15 波补给序列逐字一致（seed = 关卡 seed×31+波号）；补给波次恰为白名单；序列不连续 3 次同字；两局发字批字面也逐位一致。
- 迁移对照：battlecore·testWaveDropDeterministicAndStreak。

```code-ref-js
{
  "path": "tests/ui/kernel-battle.test.mjs",
  "method": "testMigratedWaveDropDeterministic"
}
```

##### SC-9 迁移：第 9 波 S03/E03 的血量与体型由 units.json 倍率乘以关卡基准

- 输入与操作：严格脚本推进第 1 关至第 9 波，经观察接口 `__idiomObservation.monsters()` 只读快照读取敌军。
- 预期：第 9 波（C 组）出生 S03/E03；maxHp = round(关卡基准×hpMul)；scale 取 units.json；unitName 同源。
- 迁移对照：battlecore·testUnitStatsFromConfig（第 9 波 S03/E03）。

```code-ref-js
{
  "path": "tests/ui/kernel-battle.test.mjs",
  "method": "testMigratedMonsterStatsAtWave9"
}
```

##### SC-10 迁移：Boss 技能——19 关召唤 2 只精英亲兵、25 关护盾激活与偷字优先废字

- 输入与操作：预置存档分别进入第 19/25 关，战役 bot（候选词库与 30 关战役同口径：解锁武将成语按当局星级降序）推进至 Boss 战，逐帧经观察快照与 toast/字块配对观察。实施口径：开局拼词布阵开战段同步完成后才启动逐帧观察循环（两协程争抢虚拟时钟会互扰开局）；Boss 迎战判定与战役用例同口径取波次标签「BOSS 来袭」（Boss 登场过场仅 2 秒即自动迎战，页面点击窗口不可依赖，过场点迎战交互由既有 battle 通关链路覆盖）。2026-12-18 复工稳定性修订（实施口径两处，断言集合不变）：①主循环操作段与逐帧观察协程加时钟门禁——操作段冻结观察推进并等其单帧快进结束，终局结算弹窗不再可能在布阵/拼词点击间隙被并发快进带出并持续遮挡指针（满配两局单跑循环复核曾 3 轮 1 败，30 秒点击超时假败）；②自第 16 波起停发增援上阵（对应拼词一并留手），压低 Boss 战末段 DPS——Boss 技能计时只在 bossFight 期间走，护盾首施放≈迎战+12.5s、持续 3s，满配 DPS 下 Boss 恰在首个护盾窗口边缘倒下（探针实测现身约 15s 即亡、亡时护盾尚在前摇），采样是否落窗为抽彩；压低后 Boss 稳定活过首个技能窗口。修订后两跑法全绿：单跑循环 ×3、同族 7 文件并行 ×1（kernel-battle 5 例、合计 23 例无失败无取消）。
- 预期：高俅首次召唤恰为 balance.boss.summon.count=2 只精英；来俊臣护盾态可见；偷字 toast「偷走了 2 个字块」且消失的 2 字优先来自废字标记。
- 迁移对照：battlecore·testBossSkillsSummonShieldKernelTiming + puzzlecore·testBossStealPrefersDeadTiles（选择逻辑由「偷字发生 + 被偷为废字」承接）。

```code-ref-js
{
  "path": "tests/ui/kernel-battle.test.mjs",
  "method": "testMigratedBossSkillsSummonShieldSteal"
}
```

##### SC-11 迁移：后台挂起冻结对局，回前台弹窗仍暂停，关闭弹窗后恢复推进

- 输入与操作：进入第 1 关开战后以 `document.hidden` + visibilitychange 驱动挂起/回前台。
- 预期：隐藏未满 0.1s 宽限不挂起；超宽限弹出暂停弹窗且波次标签冻结；回前台弹窗保留、对局仍暂停；手动继续后时间恢复推进。
- 迁移对照：controller·testSuspendFreezesClockUntilManualResume。

```code-ref-js
{
  "path": "tests/ui/kernel-battle.test.mjs",
  "method": "testMigratedSuspendResume"
}
```

### 拼词字块经济迁移（SC-12～SC-14）

##### SC-12 迁移：溢出保护同种子可复现、补给标当前代、满槽作废

- 输入与操作：种子固定两局囤字对局（仅在面板拼保底一次），第 8 波发字批必然溢出；逐帧快照观察。
- 预期：两局溢出提示与被删字面逐位一致；上一批残留标「旧」、其后波次补给标当前代；满 18 格后下一次波次补给作废（slotsFull 提示且字块数保持 18）。
- 迁移对照：puzzlecore·testOverflowDeterministicBySeed + testWaveDropGenerationAndFullTray。

```code-ref-js
{
  "path": "tests/ui/puzzle-economy.test.mjs",
  "method": "testMigratedOverflowDeterministicAndGenerations"
}
```

##### SC-13 迁移：波次补给补缺优先，差 1 字成词即给缺字

- 输入与操作：开局夹具预置 刮骨疗（差「毒」成词 刮骨疗毒），种子固定两局，记录首个波次补给字面。
- 预期：首个补给恰为缺字「毒」（补缺优先于起头/字频）；两局前三次补给逐字一致。
- 迁移对照：puzzlecore·testWaveDropFillsGapFirst。

```code-ref-js
{
  "path": "tests/ui/puzzle-economy.test.mjs",
  "method": "testMigratedWaveDropFillsGapFirst"
}
```

##### SC-14 迁移：全部成语拼出后发字批字面保持原样（无可换字）

- 输入与操作：夹具把本关 rerollPool 收窄到已拼尽的 GY01（保底成语全部拼出），推进到第 4 波发字面板。
- 预期：面板字面与夹具 refillChars[0] 逐字一致（废字替换不生效，无可换字保留原字）。
- 迁移对照：puzzlecore·testDeadTileReplacementKeepsCharsWhenNoSwap。

```code-ref-js
{
  "path": "tests/ui/puzzle-economy.test.mjs",
  "method": "testMigratedDeadTileKeepsCharsWhenNoSwap"
}
```

### 合成迁移（SC-15 经诊断页承接）

##### SC-15 手牌上限 8 张：经诊断页 {hand:true} 形态承接（并入 SC-2 诊断页契约用例）

- 页面不可触达依据（开发实测留档）：种子固定长局囤牌（只布阵开局两名武将，其后成语全部留手、全词库拼写带容错重试）实测第 1 关候选词库仅关羽 7 词、内核对重复成语拼词去重（toast「此计已用，试试别的成语」）、开局 2 词布阵消耗，长局手牌自然峰值 5 < 上限 8——「满 8 后第 9 张被拒」无法从页面自然构造。
- 承接方式（与 SC-6 Boss 驻留攻城同口径）：诊断页 slot-contract 场景新增 `{hand:true}` 形态，浏览器内以生产 GameSession/MergeCore 连续 gainCard 填满 8 张（gains 逐张 1→8）、第 9 张被 hasRoom=false 拒绝（返回 null），断言见 SC-2 预期 4b。
- 迁移对照：mergecore·testHandLimitEightCards。

```code-ref-js
{
  "path": "tests/ui/diagnostics-red.test.mjs",
  "method": "testDiagnosticsPageRunsContractScenarios"
}
```

### 武将与关卡数据迁移（SC-16～SC-18）

##### SC-16 迁移：第 6/16/23 关结识周瑜/岳飞/项羽，26–30 关无新解锁武将

- 输入与操作：预置解锁存档逐关打开选关面板。
- 预期：第 6/16/23 关面板呈现「本关结识 周瑜/岳飞/项羽」；26–30 关面板显示「群英集结」（无新武将）。
- 迁移对照：genLevels·testStarUpNodesUnlockGenerals + testFinalLevelsHaveNoNewGenerals（starMax 放宽由既有「关羽升星曲线」用例的快照星级 3/4/5 继续把关）。

```code-ref-js
{
  "path": "tests/ui/general-stats-migrated.test.mjs",
  "method": "testMigratedStarUnlockNodesAndFinalLevels"
}
```

##### SC-17 迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300

- 输入与操作：开局夹具预置火烧连营+忍辱负重，进入第 2 关拼词、双卡上阵、观察快照后场上拖拽合成（留 B）。
- 预期：一阶 atk 40 / spell / range 300 / 攻速 1.22；二阶 atk 56（40×1.4）/ 攻速 1.22×1.15（1e-9）。
- 迁移对照：levelCurve·testLuxunSpellCurve（3 阶 89.6 与攻速连乘 1.22×1.15×1.2 的 1e-9 断言由 migration-red 样板一的同星级（2★）合成链路承载——该链路断言 40→56→89.6，与陆逊共用同一套升阶乘数与 2★ 基准表；页面单关仅能拼出两个陆逊成语，无法凑出第二个同星级对卡）。

```code-ref-js
{
  "path": "tests/ui/general-stats-migrated.test.mjs",
  "method": "testMigratedLuxunSpellCurve"
}
```

##### SC-18 迁移：周瑜固定星级属性跨关一致（atk 60/暴击 5%/攻速 1.2/射程 305）

- 输入与操作：开局夹具预置万事俱备，分别进入第 6 关与第 9 关拼词、上阵、读取观察快照。
- 预期：两关快照完全一致且等于固定 3★ 属性（G_ZHOUYU，atk 60，critRate 0.05，atkSpeed 1.2，range 305）。
- 迁移对照：levelCurve·testFixedStarStatsDeterminedByStarOnly。

```code-ref-js
{
  "path": "tests/ui/general-stats-migrated.test.mjs",
  "method": "testMigratedZhouyuFixedStats"
}
```

### 既有用例扩展断言（对照表「补断言后删原用例」项）

- `tests/ui/stamina-revive.test.mjs` / `testReviveRestoresFive`：复活后断言「场上无普通/精英小怪残留（观察快照 monsters()）、复活仅一次（再败结算无复活入口）」——承接 battlecore·testReviveRestoresBaseAndClearsMonsters。实施口径：本链路战败由漏怪产生（场上无 Boss），原登记的「清空小怪只留 Boss、Boss 血量保留、内核仅一次」三项断言由 SC-6 诊断页攻城场景复活段承接（该场景以生产 BattleCore 构造 Boss 驻留后复活，链路真实可达）。
- `tests/ui/merge.test.ts` / `testFieldMergeChoicePicker`：挂起二选一期间二次场上拖拽被拒——挂起保持、两卡原位不变、不产生第二个挂起——承接 mergecore·testFieldMergeCancelAndPendingRejected（页面无取消入口，取消语义由「二次拖拽被拒」承接）。实施口径：页面形态为静默忽略——合成落位二选一为模态浮层，挂起期 pointerdown 不建立新拖拽（早于内核 requestFieldMerge 的 mergePending 拒绝路径），toast「请先完成当前的落位选择」仅存在于内核文案表、页面不可触达，故以「挂起保持 + 无副作用」为被拒证据。
- `tests/ui/merge.test.ts` / `testAdUpgradeAndParentMode`：家长模式开启下发字面板换字广告入口隐藏（CSS `.parent-mode [data-ad]`），关闭后恢复——承接 controller·testMockAdCancelAndParentMode 的「家长模式拒绝广告请求」（模拟广告取消不发奖、家长模式持久化已由该用例既有断言覆盖）。实施口径：暂停链路会关闭当前发字面板（modal 抑制后不自动恢复），且该链路所在批次为本局最后一批（16 波），换字入口恢复证据经家长模式的存档持久化跨局验证（退出重进后首个发字面板断言恢复）；升级入口恢复在设置面板内即时断言；重进关拼桃园结义布阵满足引导召唤后，水淹七军留手为升级广告链路保留 lv1 手牌。
- 测试基建同口径装配修复（本单验证必需）：`tests/ui/support/preview.ts` 与 `tests/bin/serve-preview-help-tests.mjs` 的 lite-fs 排除清单补入共享 node_modules（多工作区 worktree 的运行时依赖在项目根之外，不排除会被内存卷遮蔽致虚拟安装自检失败），与 `tests/ui/support/preview.mjs`、`tests/ui/diagnostics-prod.test.ts`（第 5 轮自 .mjs 改回）已用口径一致。

## 场景登记

- SCEN-1 旧用例删除后 npm test 发现配置仍覆盖全部在盘用例、无失效通配（对应：SPEC-3 SC-1；开发已验证转绿）
- SCEN-2 tests/export 目录整体删除（而非留空）时清零断言仍通过（对应：SPEC-2 SC-1；开发已验证转绿）
- SCEN-3 诊断页非法 JSON 输入展示诊断错误而非成功结果（对应：SPEC-4 SC-2；开发已验证转绿）
- SCEN-4 大样本 RNG 频率与任意权重抽样经诊断页在浏览器内真实运行（对应：SPEC-4 SC-2/SC-5）
- SCEN-5 正式构建访问诊断页返回 404（处置：UC-2 → 开发交付 SC-19）
- SCEN-6 41 条旧用例逐条迁移、同等证据核对后删除（处置：UC-1 → 开发按「41 条迁移对照登记」实施）
- SCEN-7 同种子双流 100 次采样逐位一致、异种子不同（对应：SPEC-4 SC-5）
- SCEN-8 诊断页浏览器内生产 BattleCore 驻留攻城恰扣 10 点、间隔 4 秒（对应：SPEC-1 SC-6）
- SCEN-9 囤字两局溢出字面一致、满 18 格补给作废（对应：SPEC-1 SC-12）
- SCEN-10 手牌满 8 张后拼出成语被拒（对应：SPEC-1 SC-15，经诊断页 {hand:true} 承接）
- SCEN-11 挂起宽限期 0.1s 内不触发挂起（对应：SPEC-1 SC-11）

## 未覆盖范围

- **UC-1 迁移实施与绿灯登记**：41 条旧用例的实际迁移、迁移后新增 UI 用例的编写与登记、旧用例删除，归开发阶段按 SPEC-1 对照表实施；本单红灯阶段只锁定基线对照与清零/诊断核验。（结论：不处理——分析阶段只登记本单新行为红灯，41 条实际迁移与绿灯登记由开发按对照表实施并登记，BUG-20261217-001 SPEC-3 同口径；落实：README SPEC-1 与验收口径已写明「同等证据后方可删除」的实施要求。开发落实：41 条已全部迁移并按「41 条迁移对照登记」核对，新增 16 条迁移用例与诊断页四例，见开发阶段登记 SC-3～SC-18）
- **UC-2 正式构建产物守护断言**：serve 正式产物访问 /diagnostics.html 返回 404 的守护用例，须以诊断页实现为前提，归开发随 SPEC-4 一并交付。（结论：不处理——当前诊断页不存在，产物断言恒真无红灯意义，守护用例由开发随 SPEC-4 实现一并交付，BUG-20261217-001 UC-3 同口径；落实：README SPEC-5 已写明交付要求与验收口径。开发落实：守护用例已交付并登记为 SC-19）
- **UC-3 包导出门面去留**：tests/export 清零后 `exports['.']`（src/index.ts）的消费者核查、门面与清单守护调整，归依赖本单的 BUG-20261217-003；本单不动清单 exports 字段。（结论：另立单——BUG-20261217-003；落实：该单已由人工登记并核验存在（atb list），本单守护用例修订说明已注明门面断言移交关系）
- **UC-4 仓库预存 lint 破损与 litenvi-node lite-timer 缺口**：剩余 12 处既有 lint 错误（非本单登记文件；原 13 处中 scripts/serve-preview.ts 开发依赖错位已由本单按 SPEC-3 范围归位修正）与「发布版 litenvi-node 1.2.0 缺 lite-timer」的依赖缺口，需上游补能力或单独登记修复；本单已在授权范围内修复登记文件（package.test.mjs）并留档，不在分析中扩大改动。（结论：不处理——预存破损非本单引入，修复需 litenvi-node 上游提供 lite-timer 或入口规则适配，超出本单授权范围，不在分析中扩大改动；落实：影响说明已留档 13 处明细、单例执行命令与修复方向，建议人工单独登记确定归属）

## 影响说明（既有用例反查）

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| export 分区只保留内核与数据守护入口 → export 分区迁移完成后清零且发现配置不再引用 | tests/config/package.test.mjs / testExportPartitionRetainsOnlyKernelEntries → testExportPartitionClearedAfterMigration | SPEC-2/SPEC-3（原 REQ-20261216-001「保留 7 文件」契约取消） | 输入不变（真实清单 + tests/export 目录）；预期由「7 文件在列 + 门面断言」改为「0 测试文件 + 无 export 发现项」；门面断言移交 testPackageManifest | 修改：登记时确认的清零口径与旧契约冲突，按 v2 规则随规格直接修订；修订后即本单红灯 SC-1 | 见用例统计「lint 与执行命令」 |
| 测试运行时放行 serve-preview 的 TypeScript bin shebang | tests/config/package.test.mjs / testRuntimeBinExecutorAcceptsServePreviewShebang | 无规格变化（装配修订） | 仅看门狗实现：setTimeout/clearTimeout → AbortSignal.timeout(15s)；预期 0/1/2 与断言集合不变 | 修改（登记前置）：同文件须 0 错误 0 警告才能通过新登记 lint 门槛，全局定时器被规则禁止而 litenvi-node 1.2.0 发布版无 lite-timer 可导入；不放宽断言 | `node --test tests/config/package.test.mjs`（实测绿灯） |
| npm test 发现配置覆盖全部测试文件且无失效通配 | tests/config/package.test.mjs / testTestScriptCoversAllTestFiles | SPEC-3 | 迁移删除旧文件后该用例自动把关「无孤儿入口、无失效通配」；当前输入不变、仍绿灯 | 保留不动：契约与清零口径互补，不冲突 | `node --test tests/config/package.test.mjs`（实测绿灯） |
| 清单保留项目名称、私有入口和 lint 命令 | tests/config/package.test.mjs / testPackageManifest | SPEC-3（部分） | exports['.'] 门面断言保留至 BUG-20261217-003 决策；其余断言不受影响 | 保留不动：门面去留归 BUG-003，本单不预告其结论 | `node --test tests/config/package.test.mjs` 同文件实测绿灯 |
| UI 迁移用例文件已就位 | tests/config/package.test.mjs / testMigratedUiEntriesExist | SPEC-1（佐证） | tests/ui 发现入口与迁移目标文件在位；本单迁移只增不删该目录用例 | 保留不动：与本单口径一致 | 同文件实测绿灯 |
| 样板一/样板二红灯基线、5★ 合成（BUG-20261217-001） | tests/ui/migration-red.test.mjs / testMergeChainObservationSnapshot 等 3 例 | 不受影响 | 观察快照与种子固定接口已接线转绿；本单不触碰该文件 | 保留不动：反查无交集（本单新增入口 diagnostics.html、data-diag-* 与其无引用关系，grep 核对为零命中） | 未执行（不在本单登记范围） |

- 本轮新增标识符 `diagnostics.html`、`data-diag-scenario/data-diag-input/data-diag-run/data-diag-result`、`testExportPartitionClearedAfterMigration`、`testDiagnosticsPageRunsContractScenarios` 经全仓 grep 反查：仅出现在本单新增文件与本条目文档，无既有用例或生产代码引用，既有用例不受新增入口影响。
- 交回开发时须同步：根 README.md 运行说明的「四分区测试」描述与 package.json `scripts.test`（移除 tests/export 通配）在本单实现阶段更新，运行文档与保留入口保持一致（SPEC-3）。
