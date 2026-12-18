# BUG-20261217-002 开发测试报告：tests/export 用例完整迁移为浏览器 UI 测试

- 条目：BUG-20261217-002（将所有 export 用例完整迁移为浏览器 UI 测试）
- 执行：dev-BUG-20261217-002 / run-20261218-011（工作区 idiom-defense-worktrees/BUG-20261217-002，合回分支 dev）
- 日期：2026-12-18
- 环境：无头 Chromium（playwright，`npm exec --prefix node_modules/litenvi-node -- playwright install --only-shell chromium`）+ litenvi-node 门面 + node:test/tsx；全部用例经 `idiom-defense serve` 装配真实页面驱动
- 结论：**SPEC-1～SPEC-6 全部落实；登记用例全绿**。仓库预存 lint 破损（UC-4）按留档豁免，非本单引入；原 UC-4 清单中的 serve-preview.ts 依赖错位已由本单按 SPEC-3 范围归位修正（见第十节），tests/bin 用例在 `npm test` 同款命令下转绿。

## 一、逐条 SPEC 结论

| SPEC | 结论 | 证据 |
| --- | --- | --- |
| SPEC-1 迁移基线与逐条对照 | 完成 | 41 条旧用例逐条迁移并登记同等 UI 证据后删除，对照表见 `agent-team-board/data/bugs/BUG-20261217-002/test-cases.md`「41 条迁移对照登记（UC-1）」，可从每条旧用例定位到新证据（SC 块或既有用例方法） |
| SPEC-2 tests/export 分区清零 | 完成 | `tests/export/` 7 文件 `git rm`；`tests/config/package.test.mjs / testExportPartitionClearedAfterMigration`（SC-1）绿灯：目录不存在且发现配置无 export 引用 |
| SPEC-3 测试发现与守护收敛 | 完成 | package.json `scripts.test` 收敛为三分区通配（`tests/ui/*.test.ts tests/ui/*.test.mjs tests/config/*.test.mjs tests/bin/*.mjs`），无 export 通配、无失效通配；根 README 目录树与运行说明同步（tests/bin 描述、诊断页说明段） |
| SPEC-4 测试构建诊断页 | 完成 | `preview/diagnostics.html` + `preview/diagnostics.ts`：config-validate / rng-sample / slot-contract 三场景，DOM 契约 `select[data-diag-scenario]` / `textarea[data-diag-input]` / `button[data-diag-run]` / `pre[data-diag-result]`，非法 JSON 走 `data-diag-status="error"`；slot-contract 支持 `{slot}`、`{track:true}`、`{siege:true}`、`{hand:true}` 四形态 |
| SPEC-5 正式构建不暴露诊断入口 | 完成 | vite.config.ts 按 `mode !== "production"` 门控 diagnostics 入口；SC-19（diagnostics-prod.test.ts，第 5 轮自 .mjs 改回）绿灯：生产构建产物无 diagnostics 模块、serve 主页 200、/diagnostics.html 404、无 `__idiomObservation`/`__idiomSeedOverride` |
| SPEC-6 全量回归与交付证据 | 完成（UC-4 豁免见第四节） | 见下文执行汇总；30 关战役回归、lint、typecheck 均执行并记录 |

## 二、用例执行汇总（无头 Chromium，2026-12-18 实测）

### 本单开发新增/重写用例（16 条独立用例 + SC-15 并入 SC-2，全部绿）

| 用例（文件 / method） | 结果 | 备注 |
| --- | --- | --- |
| diagnostics-red.test.mjs / testDiagnosticsPageRunsContractScenarios（SC-2） | 绿 | 含 C9 错误、全权重采样、越界槽位、`{hand:true}` 手牌上限（预期 4b，开发期新增）、非法 JSON 诊断错误 |
| diagnostics-red.test.mjs / testDiagnosticsTrackContract（SC-3） | 绿 | 生产 PathTrack 长度/采样/出口几何 |
| diagnostics-red.test.mjs / testDiagnosticsBakedConfigContracts（SC-4） | 绿 | 空补丁全量放行 + C11/C15/C16/C18 非法补丁族 + 首页 30 关节点 |
| diagnostics-red.test.mjs / testDiagnosticsRngSamplingModes（SC-5） | 绿 | 同种子/异种子/值域/频率 |
| diagnostics-red.test.mjs / testDiagnosticsSiegeKernelContract（SC-6） | 绿 | Boss 驻留 4 秒攻城、恰扣 10 点、lose、复活段（恢复 5 点/只留 Boss/Boss 血量保留/仅一次） |
| kernel-battle.test.mjs / testMigratedWinIssueRhythmAndHud（SC-7） | 绿 | 真实通关 + 发字节奏 4/8/12/16 + 65 字守恒 + 换组横幅 + HUD 公式 |
| kernel-battle.test.mjs / testMigratedWaveDropDeterministic（SC-8） | 绿 | 固定种子两局补给序列逐字一致 + 连字约束 |
| kernel-battle.test.mjs / testMigratedMonsterStatsAtWave9（SC-9） | 绿 | 第 9 波 S03/E03 数值与 units.json 对算 |
| kernel-battle.test.mjs / testMigratedBossSkillsSummonShieldSteal（SC-10） | 绿 | 19 关召唤 2 精英、25 关护盾 + 偷字优先废字（首跑即遇两处实施问题，修复后绿：见第三节） |
| kernel-battle.test.mjs / testMigratedSuspendResume（SC-11） | 绿 | 可见性挂起/恢复全链路 |
| puzzle-economy.test.mjs / testMigratedOverflowDeterministicAndGenerations（SC-12） | 绿 | 溢出同种子可复现、代际标记、满槽作废 |
| puzzle-economy.test.mjs / testMigratedWaveDropFillsGapFirst（SC-13） | 绿 | 首个补给为缺字 |
| puzzle-economy.test.mjs / testMigratedDeadTileKeepsCharsWhenNoSwap（SC-14） | 绿 | rerollPool 收窄后批内字面保持 |
| general-stats-migrated.test.mjs / testMigratedStarUnlockNodesAndFinalLevels（SC-16） | 绿 | 6/16/23 关结识 + 26–30 关群英集结 |
| general-stats-migrated.test.mjs / testMigratedLuxunSpellCurve（SC-17） | 绿 | 陆逊 40→56、spell/300/1.22 |
| general-stats-migrated.test.mjs / testMigratedZhouyuFixedStats（SC-18） | 绿 | 周瑜跨关快照一致 |
| diagnostics-prod.test.ts / testProductionBuildExcludesDiagnostics（SC-19） | 绿 | 生产构建无诊断入口 + serve 404 + 无 DEV 句柄（第 5 轮自 .mjs 改回 .ts，见第十一节） |

（SC-15 手牌上限：页面不可自然触达，经诊断页 `{hand:true}` 形态并入 SC-2 承接，见第三节。）

### 既有用例（含本单扩展断言，全部绿）

| 文件 | 结果 | 本单改动 |
| --- | --- | --- |
| merge.test.ts（3 例，既有 .ts 形态不动） | 全绿 | 挂起期二次拖拽断言（页面静默忽略形态）；家长模式换字入口隐藏/恢复（存档持久化跨局构造：暂停链路关闭当前发字面板且 16 波为最后一批，退出重进后首个发字面板断言恢复；重进关水淹七军留手保留 lv1 升级链路） |
| stamina-revive.test.mjs（3 例） | 绿 | 复活用例改口径：复活后无普通/精英残留 + 再败无复活入口（Boss 三断言移交 SC-6 复活段） |
| campaign.test.ts（1 例） | 绿 | 30 关全过（第 1→30 关逐关击退 Boss） |
| general-stats.test.ts（既有关羽曲线 1 例，本单用例移出后回归纯既有形态）/ battle / puzzle / home / save / long-idiom / migration-red | 全绿（首轮全量回归 + 形态改写后复测确认） | migration-red（001 样板 3 例）本单不触碰，仅回归 |

### tests/config 与 tests/bin

- package.test.mjs 5 例全绿（含 SC-1 清零）。
- eslint.config.test.mjs 绿。
- `tests/bin/serve-preview-help-tests.mjs` 1 例**绿**（依赖归位修复轮闭环）：装配侧共享 node_modules 排除缺口已修复；`mrmime` 错位 devDependencies 已按 SPEC-3 范围归位 dependencies；litenvi 虚拟命令「TypeScript 由宿主加载器处理」要求宿主带 `--import tsx`，以 `npm test` 同款命令（`node --import tsx --test tests/bin/*.mjs`）实测 7/7 绿（tests/bin + tests/config 全过）。

## 三、页面不可触达契约的承接口径（3 处，均已登记对照表）

1. **Boss 驻留攻城（battlecore·testBossCampDrainsBaseHp）**：任一能清波的防守必在 Boss 走到终点前击杀它，页面无法构造「清 20 波而 Boss 存活」。经诊断页 `{siege:true}` 生产 BattleCore 场景承接（SC-6：4 秒间隔、恰扣 10 点、lose、复活段）。
2. **暴击 0.75 截断（levelCurve·testCritRateCapClampedAt75）**：全武将暴击基准 ≤0.06、升阶上限 0.06+0.2+0.3=0.56 < 0.75，截断分支对真实配置不可触达。页面同等证据取 migration-red 5★ 合成链路暴击递增 0.06→0.26→0.56，报告留档该口径。
3. **手牌上限 8 张（mergecore·testHandLimitEightCards）**：第 1 关词库仅关羽 7 词、内核对重复成语拼词去重（「此计已用，试试别的成语」）、开局 2 词布阵消耗，实测长局（种子固定、全词库拼写带容错重试）手牌自然峰值 5 < 8。经诊断页 `{hand:true}` 生产 MergeCore 场景承接（连续 gainCard 满 8、第 9 张 hasRoom=false 拒绝），merge-hoard.test.ts 页面用例删除，tests/export 分区保持清零。

## 四、lint 与 typecheck

- 登记文件 lint：`npx eslint tests/ui/diagnostics-red.test.mjs tests/ui/diagnostics-prod.test.mjs tests/ui/kernel-battle.test.mjs tests/ui/puzzle-economy.test.mjs tests/ui/general-stats-migrated.test.mjs tests/ui/stamina-revive.test.mjs preview/diagnostics.ts --max-warnings 0` → **0 错误 0 警告**（preview.mjs 另携 UC-4 预存全局定时器 1 处，非本单引入，见第五节）。`tests/ui/merge.test.ts` 维持其 3 处预存入口规则错误（改动前后数量不变，UC-4）。
- 全仓 `npm run lint` 实测 **13 处错误，与 UC-4 预存基线完全一致（本单零新增）**：battle/merge/puzzle UI 用例入口与装配规则 9 处、clock.ts 与 preview.ts 死导出 2 处、preview.mjs 全局定时器 1 处、scripts/serve-preview.ts 开发依赖 1 处。
- `npm run typecheck`（tsc --noEmit）通过。
- 本单装配修复（非 lint，运行必需）：`tests/ui/support/preview.ts`、`tests/bin/serve-preview-help-tests.mjs` 的 lite-fs 排除清单补入共享 node_modules（多工作区 worktree 依赖在项目根外，不排除会被内存卷遮蔽），与 preview.mjs/diagnostics-prod 已用口径一致。

## 五、UC-4 预存破损留档（本单不顺手修复）

- 13 处预存 lint 错误明细与单例执行命令见 test-cases.md「用例统计」节；需 litenvi-node 上游提供 lite-timer 或入口规则适配，建议单独登记。
- tests/bin 运行失败已闭环（见第十节），不再豁免。

## 六、稳定性复核（v2 界面用例要求）

- 高风险用例复跑记录：SC-6 攻城 2 轮绿；SC-12 溢出 2 轮绿（计数法修订后）；SC-10 Boss 技能修复后 1 轮绿 + 全量回归再验；diagnostics-red（含 hand 场景）2 轮绿；复活 3 例 2 轮绿。
- 并行验证：全量回归按 node --test 多文件并行执行（结果见第七节执行日志）。
- 已知脆弱点与处置：Boss 登场过场仅 2 秒自动迎战，SC-10 迎战判定改用波次标签「BOSS 来袭」（与战役用例同口径）；家长模式开关经暂停链路会关闭当前发字面板，广告升级用例改用存档持久化跨局构造断言换字入口恢复。

## 七、执行日志摘要

```
# 全量回归（tests/ui 全部 13 文件 + tests/config，node --test 多文件并行）
node --import tsx --test tests/ui/{battle,diagnostics-prod,diagnostics-red,general-stats,home,kernel-battle,\
long-idiom,merge,puzzle-economy,puzzle}.test.* tests/ui/{migration-red,save,stamina-revive}.test.* \
tests/config/{package,eslint.config}.test.mjs
→ # tests 44 / # pass 44 / # fail 0 / # cancelled 0 / # skipped 0（exit 0）
# 战役回归（单独跑，最长用例）
node --import tsx --test tests/ui/campaign.test.ts → 1 pass / 0 fail（30 关全过）
# 命令分区
node --import tsx --test tests/bin/serve-preview-help-tests.mjs tests/config/*.test.mjs → 7 pass / 0 fail（npm test 同款命令口径）
# lint / typecheck
npm run lint → 13 errors（= UC-4 预存基线，零新增）；登记文件单列 eslint → 0/0；npm run typecheck → 通过
```

## 八、遗留与建议

1. UC-4（12 处预存 lint）已登记独立条目 **BUG-20261218-001**（submitted 待人工接受），含 12 处明细、引入点排查线索与修复方向参考；原 13 处中 serve-preview.ts 依赖错位已由本单归位修正。
2. `src/index.ts` 门面去留归 BUG-20261217-003 决策，本单未触碰（package.test.mjs 门面断言保留）。
3. 迁移期间沉淀的页面不可触达契约清单（第三节 3 项）如后续配置变化（如新武将暴击基准提高、词库扩充），可回迁为页面用例。
4. （2026-12-18 复工复核补记）环境核实：注册表 `atb-eslint-plugin@1.2.0` 与 `litenvi-node@1.2.0` 的 npm tarball 为旧构建——前者不产出 TS 受管面（`npx eslint` 对全部 .ts 报「File ignored because no matching configuration was supplied」）、后者无 lite-timer；本工作区族实际经父目录 `idiom-defense-worktrees/node_modules` 解析到同版本号的开发构建（TS 家族、browserDir 定时器豁免等能力齐全）。条目工作区**勿执行 `npm ci`/`npm install`**：本地 node_modules 会遮蔽共享环境，致 .ts 全部漏检、shebang 守护用例转红（本轮实测复现并已删除还原）。BUG-20261218-001 的排查与上游沟通需以共享构建为准。复工复核结果：登记文件 lint 0/0、package.test.mjs 守护 5/5（含 SC-1 清零）、`npm run typecheck` 通过、诊断页 UI 用例（SC-2～SC-6）5/5，全仓 lint 仍为同一 12 处预存错误（= BUG-20261218-001 基线，合回门禁继续受阻）。

## 九、合回复测形态改写补记（2026-12-18 修复轮）

- 根因：atb 用例登记体系（case-source）只认 js/.mjs/.cjs/java/swift 形态，本单三份登记文件原为 `.test.ts`，合回前复测无法运行。
- 改写（断言逻辑、场景名、契约完全不变，仅文件形态与必要语法适配——去类型标注、clock 导入对齐 .mjs 装配；测试意图与场景零变化）：
  - `tests/ui/kernel-battle.test.ts` → `tests/ui/kernel-battle.test.mjs`（SC-7～SC-11 五例），原 .ts 删除；
  - `tests/ui/puzzle-economy.test.ts` → `tests/ui/puzzle-economy.test.mjs`（SC-12～SC-14 三例），原 .ts 删除；
  - general-stats.test.ts 内本单三用例（SC-16～SC-18）移入新文件 `tests/ui/general-stats-migrated.test.mjs`，该 .ts 回归纯既有形态（仅保留既有「关羽升星曲线」用例，并清理本单曾补的 fs/resolve/PROJECT_ROOT 死导入），既有 .ts 形态不动。
- 同步更新：test-cases.md 的 22 处 code-ref path 全部为 .mjs（无 .ts 残留）、用例统计与 lint 单例命令清单；README 目录树不受影响（tests/ui 描述不含文件名级清单）。
- 复测结果（无头 Chromium 实跑）：kernel-battle.test.mjs 5 例全绿（含 SC-10 Boss 技能最复杂用例）、puzzle-economy.test.mjs 3 例全绿、general-stats-migrated.test.mjs 3 例全绿、diagnostics-red 5 例绿、stamina-revive 3 例绿、diagnostics-prod 1 例绿（带 tsx 装配）、general-stats.test.ts 既有例 1 例绿、merge.test.ts 3 例绿、campaign.test.ts 30 关回归通过。
- lint：登记文件清单（不含携带 UC-4 预存定时器破损的 preview.mjs）0 错误 0 警告；`npm run typecheck` 通过。

## 十、依赖归位补记（2026-12-18 修复轮）

- 合回前 lint 拦截项：`scripts/serve-preview.ts:4`「生产代码不能依赖仅开发依赖：mrmime 仅在 devDependencies」。serve-preview.ts 是 bin 生产入口（`idiom-defense serve`），`import { lookup } from 'mrmime'` 为运行时依赖；package.json 是本单 SPEC-3 改动文件，依赖归位属本单范围修正。
- 修正：`mrmime`（保持 2.0.1）自 devDependencies 移入 dependencies。自查 scripts/、src/、preview/ 生产代码第三方导入（含子路径全量盘点）：scripts/ 仅 litenvi-node（已在 dependencies）与 mrmime（本次归位）；src/ 公开门面无第三方；preview/*.ts 由 vite 构建期打包（vite 在 devDependencies 合理），无其他错位。
- 验证：scripts/serve-preview.ts 的 UC-4 预存 lint 错误消失（全仓 13 → 12）；tests/bin + tests/config 以 `npm test` 同款命令（`node --import tsx --test`）复测 7/7 绿；tests/bin 用例曾两度失败的双根因均已闭环——mrmime 错位（本次归位）与宿主加载器缺失（litenvi「TypeScript 由宿主加载器处理」契约要求 `--import tsx`，裸 `node --test` 为跑法问题，且虚拟环境刻意剥离 NODE_OPTIONS，无法在用例内自救）。

## 十一、第 5 轮补记（diagnostics-prod 用例形态改回 .ts，2026-12-18，dev-worker-7）

- 根因：第 3 轮把 SC-19 随三份登记文件一并改写为 .mjs 后，ATB 合回前验证连续两次在同一例失败——ATB 逐用例运行器按测试文件扩展名选加载器（.test.ts 用 `node --import tsx --test`，.test.mjs 用不带加载器的 `node --test`），而 SC-19 执行时经 litenvi 虚拟命令在宿主进程内 import 加载 .ts 写的项目 bin（scripts/serve-preview.ts），宿主无 tsx 即报 `ERR_UNKNOWN_FILE_EXTENSION`（第 1~4 轮子代理自测全绿是因为 npm test 对所有文件统一 `node --import tsx --test`）。属 ATB 运行器口径缺陷，已登记 ATB 仓库 BUG-20261218-011；本项目绕行方式经属主同意：SC-19 用例文件改回 .test.ts。
- 改动：`git mv tests/ui/diagnostics-prod.test.mjs tests/ui/diagnostics-prod.test.ts`，断言集合、用例名（testProductionBuildExcludesDiagnostics）、用例数量一律不变；仅补 tsc strict 必需的类型标注（均为零运行时语义变化）：`server`/`closed` 补 `ReturnType<typeof childProcess.spawn|waitForClose> | null` 标注、catch 变量 `error as Error`、`new Promise<void>`、`emittedNames: string[]`、`collect(dir: string)`、page.evaluate 内 `globalThis` 句柄 cast（general-stats.test.ts 同款写法）、spawn 后两处非空断言（stdio 全 pipe，运行时恒非空）。
- 登记同步：test-cases.md 的 SC-19 code-ref path 更新为 `tests/ui/diagnostics-prod.test.ts`，用例统计不变（SC-19 仍 1 例）；package.json scripts.test 已含 `tests/ui/*.test.ts` 通配，无需改；kernel-battle / puzzle-economy / general-stats-migrated 三份 .mjs 经实测在 ATB 口径（不带 tsx）下可运行，维持不动。
- 验证（2026-12-18，dev-worker-7）：`npm run lint` 全仓 0 错误 0 警告；`npm run typecheck` 通过；本单全部 18 例登记关联用例按 ATB 逐用例口径逐条运行全绿（.mjs 17 例不带 tsx、diagnostics-prod .ts 1 例带 tsx，逐条命令与 ok 输出见条目 test-report 合回前验证轮次）；`npm test` 全量复跑无回归（结果见条目 test-report）。

---

（对照明细、逐条输入/预期与场景登记以 `agent-team-board/data/bugs/BUG-20261217-002/test-cases.md` 为准；本报告为其交付视角的汇总。）
