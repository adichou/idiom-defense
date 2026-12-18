# 测试用例 — BUG-20261218-001

## 用例统计

- **登记红灯用例：0 个**（按 v2 分析合同以 `--no-red-tests` 声明，随回执附原因，待人工核对）。
- **无红灯用例的原因**：本单经实测核实为**依赖装配失真问题，不是提交源码的行为缺陷**——同一批源码在锁文件口径（npm registry 1.2.0 的 atb-eslint-plugin / litenvi-node）下全仓 lint 已是 0 错 0 警（本单期望的行为当前已经成立），不存在"当前断言红、修复代码后转绿"的可登记红灯；登记时看到的 12 处 lint error 只在主仓残留的本地开发版依赖软链被解析到时出现，属 v2 合同明确"不能冒充有效红灯"的装配/环境穿透问题。修复动作是主仓环境操作（`npm ci`，见 README 验收说明），仓库内无代码可改、无用例可写。
- 因此本文档不含 `code-ref-js` 引用块；下表为本次分析的实际验证记录，供人工核对结论。

## 验证记录（2026-12-18，条目工作区 /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261218-001，提交 d6168ef）

| # | 场景 | 命令 | 结果 |
| --- | --- | --- | --- |
| V1 | 工作区自身按锁文件装配（`npm ci` → registry 1.2.0 真实安装）后全仓 lint | `npm ci` + `npm run lint` | 退出码 0，**0 错 0 警** |
| V2 | 同一工作区把本地 node_modules 临时移出（依赖解析沿上级共享软链命中主仓的本地开发版两包） | `mv node_modules /tmp … && npm run lint`（结束后已恢复） | 退出码 1，**16 错 0 警**（serve-preview.ts mrmime 1、package.test.mjs 定时器 3、battle 4、merge 3、puzzle 2、clock.ts 死导出 1、preview.mjs 定时器 1、preview.ts 死导出 1） |
| V3 | 主仓工作副本（软链在位）同口径复测 | 主仓 `npm run lint` | 退出码 1，16 错——与 V2 **逐条一致**（同一解析来源，同一结果） |
| V4 | 发布版 litenvi-node 1.2.0 是否含 lite-timer | `ls node_modules/litenvi-node/scripts/` | **含 `lite-timer.mjs`**（仅缺 `.d.mts` 类型标注）——推翻登记期"发布版无 lite-timer、属上游能力缺口"的判断 |
| V5 | 登记表 12 处的出处核对 | runtime/workspaces/BUG-20261217-002.json 的 errorFull | 与 BUG-20261217-002 合回失败日志逐字一致（该日志即登记表来源）；其中行号差异（如 merge.test.ts 229→221）经 `git show` 核对为该分支与当前 dev 的文件内容差异，规则与文件类目完全一致 |
| V6 | 开发树超前于发布版的直接证据 | `/Users/adichou/Documents/src/atb-eslint-plugin` 的 git log | 最新提交 REQ-20261211-001「no-blacklist-module-imports 检出受管代码里对全局定时器的直接调用」——正是 V2/V3 中定时器 4 处报错的来源，发布版 1.2.0 无此检出 |
| V7 | 开发阶段（2026-12-18 dev worker）：锁文件口径下受影响 tests/ui 用例分区单例 | 工作区 `node --import tsx --test tests/ui/battle.test.ts`（merge / puzzle 同法逐文件） | battle 0/3、merge 0/3、puzzle 0/2，全部失败于 `i_startPreview`：litenvi-node 1.2.0 发布版 `lite-cmd-node` 拒绝项目 bin 的 `#!/usr/bin/env -S node --experimental-strip-types` shebang |
| V8 | 同一批用例在主仓（开发树软链口径）分区单例 | 同上三条命令在主仓执行 | battle 3/3、merge 3/3、puzzle 2/2 全绿，无残留临时目录——该 shebang 支持已存在于未发布开发树（`f_npmBinCommand` 增加 typescriptNode 分支） |
| V9 | 开发阶段复核主仓 lint（软链在位，2026-12-18） | 主仓 `npm run lint` | 退出码 1，**16 错 0 警**，与 V3 逐条口径一致 |

- **开发阶段新发现（V7/V8 推论，与登记表 12 处不一致的新事实）**：`scripts/serve-preview.ts` 自 f388cc0 起以 `#!/usr/bin/env -S node --experimental-strip-types` 为 shebang；litenvi-node **1.2.0 发布版**的 bin 解析只接受标准 Node shebang 或 `#!/bin/sh`，该支持只存在于未发布开发树。推论：主仓 `npm ci` 恢复锁文件口径后 lint 门禁解除（EXPECT-01/02/03 可达成），但 tests/ui 中 8 个使用 `i_startPreview` 的用例文件（battle / campaign / general-stats / home / save / merge / puzzle / long-idiom）在锁文件口径下会失败，直至 litenvi-node 发布含该支持的版本或项目另行决策 bin 装配。已并入本单 hold 问题清单供属主决策。

- **lint 命令**：`npm run lint`（真源 `eslint.config.mjs`，本次分析未改任何规则、配置、忽略项或业务源码）。
- **关联用例命令**：无（0 个登记用例）。
- **给合回验证的提示**：本单条目文档改动合回时，合回前验证 lint 是否通过取决于当时的依赖解析来源——若主仓软链未修复，验证仍会被同一批 error 拦截（机制见 design.md 根因分析）；这正是本单要求属主先执行 `npm ci` 的原因。

## 第 2 轮验证记录（2026-12-18，dev-worker-5，条目工作区，人工答复后复工）

本轮为**代码修复轮**：按属主答复（两软链保留、继续本地目录调试），主仓依赖装配（本地开发树版插件与 litenvi-node）即为合回门禁口径。修复未新增/未修改任何用例断言（无新登记用例，无 code-ref-js 引用块；登记红灯用例仍为 0），改动清单与根因见 README「第 2 轮实施」节。修法口径为「入口链分析按 js 系候选优先解析无扩展名说明符，而运行时 tsx 解析到 .ts」的解析不对称，以 TS 约定 `.js` 说明符消除歧义；定时器看门狗改 `AbortSignal.timeout` 真实时间形态；mrmime 依赖移除。

| # | 场景 | 命令（均在条目工作区执行） | 结果 |
| --- | --- | --- | --- |
| V10 | 修复前开发树口径全仓 lint（工作区临时软链两本地树复现） | `npm run lint` | 退出码 1，**16 错 0 警**（与 V2/V3 逐条一致：serve-preview 1、package.test.mjs 定时器 3、battle 4、merge 3、puzzle 2、clock.ts 1、preview.mjs 1、preview.ts 1） |
| V11 | 修复后开发树口径全仓 lint（同一软链装配） | `npm run lint` | 退出码 0，**0 错 0 警** |
| V12 | 修复后锁文件口径全仓 lint（恢复 registry 1.2.0 真实目录） | `npm run lint` | 退出码 0，**0 错 0 警**——锁文件口径未被破坏 |
| V13 | package 与 bin 守护用例（package.test.mjs 改看门狗、serve-preview 改 mime 映射） | `node --import tsx --test tests/config/package.test.mjs tests/bin/serve-preview-help-tests.mjs` | **6/6 通过**（含 shebang 放行用例 7.1ms） |
| V14 | 三被标记 ui 文件分区单例（开发树口径，litenvi 本地树） | `node --import tsx --test tests/ui/battle.test.ts` / `merge.test.ts` / `puzzle.test.ts` | **battle 3/3（20.0s）、merge 3/3（20.8s）、puzzle 2/2（6.9s）全绿**，工作区无泄漏目录 |
| V15 | preview.mjs 消费方抽样（看门狗改动波及面）+ typecheck 回归 | `node --import tsx --test tests/ui/home.test.ts tests/ui/stamina-revive.test.mjs`；`npm run typecheck` | 抽样 **4/4 通过**；typecheck 退出码 0（`.js` 说明符按 Bundler 解析映射到 .ts，无回归） |

- **本轮给合回验证的提示**：两口径 lint 均已 0 错 0 警，合回前验证不再受依赖解析来源影响；主仓软链按属主决策保留（EXPECT-02 暂缓），后续联调结束再做主仓装配处置时应另行动作、不在本单范围。
- **稳定性说明**：本轮未新增界面用例，仅改既有用例的导入说明符与超时看门狗形态，断言集合未动；V14 各文件单跑全绿。
