# BUG-20261218-001 litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回

- 归属：独立 Bug
- 引入来源：未定位（排查过程：eb88435「fix: 更改 litenvi-node 的依赖方式」把依赖清单切到 registry 1.2.0 后，主仓 node_modules 未随之重装，file: 依赖时代的本地开发版软链残留并持续演进而非提交源码引入破损；详见 design.md「引入来源」节）
- 创建：2026-12-17T20:16:27.891Z
- 分析核实：2026-12-18（结论修订：提交源码在锁文件装配下 lint 全绿，「预存 lint 破损」实为主仓依赖装配失真，见下文）

## 问题现象

**用户可见的阻塞（登记时现象，已复核）**：atb 合回流程在「合回前验证」对条目工作区执行 `npm run lint`（`eslint . --max-warnings 0`），BUG-20261217-002 合回时被 12 处 error 拦截（合回失败日志存于 runtime/workspaces/BUG-20261217-002.json），本项目条目合回全部被堵。

**2026-12-18 分析核实的修订结论**（已复现事实，非推测）：

1. **这 12 处 error 不是提交源码的破损**。同一批文件在按锁文件干净装配（`npm ci` 装入 npm registry 的 atb-eslint-plugin 1.2.0 与 litenvi-node 1.2.0）后，`npm run lint` 为 **0 错 0 警**（本条目工作区实测，见 test-cases.md 验证记录 V1）。
2. **错误来自 lint 运行时解析到的依赖与锁文件不一致**：主仓 `node_modules/atb-eslint-plugin` 与 `node_modules/litenvi-node` 至今仍是 file: 依赖时代的**软链**，指向本地开发工作树（`/Users/adichou/Documents/src/atb-eslint-plugin`、`/Users/adichou/Documents/src/litenvi-node`）。两棵开发树 package.json 版本号同为 1.2.0，但含有 1.2.0 发布之后的未发版改动（例：atb-eslint-plugin 开发树最新提交 REQ-20261211-001 为 no-blacklist-module-imports 新增全局定时器检出）。
3. **条目工作区按 SPEC-01 设计共享主仓这份依赖**：工作区创建时在其存放根建 `node_modules` 软链指向主仓 node_modules；合回验证只在依赖清单有变更时才在工作区内 `npm install`（纯测试/文档类条目不触发）。于是合回 lint 解析命中开发版插件，按开发版规则报出 12 处 error（本单工作区移走本地依赖后复现同口径失败，验证记录 V2）。
4. 主仓工作副本直接跑 `npm run lint` 同样失败（2026-12-18 实测 16 处），且错误集合随开发树演进**漂移**：较登记时的 12 处新增 scripts/serve-preview.ts（mrmime 依赖声明）1 处、tests/config/package.test.mjs（全局定时器）3 处（部分行号随分支文件内容偏移，如 merge.test.ts 229→221）——进一步印证是"随开发树漂移的规则"而非"固定的源码破损"。本单工作区走共享依赖解析复测，得到与主仓逐条一致的 16 处（验证记录 V2/V3）。
5. 原登记表所列 12 处（按 BUG-20261217-002 合回日志逐字保留）：

| 文件 | 位置 | 规则 | 说明 |
| --- | --- | --- | --- |
| tests/ui/battle.test.ts | 138 / 210 / 286 | atb/no-undeclared-entry-in-test | ui 分区入口判定（仅开发版规则报） |
| tests/ui/battle.test.ts | 286 | atb/no-unmocked-litenvi-in-test | lite-fs 未 t_mock 判定（仅开发版规则报） |
| tests/ui/merge.test.ts | 105 / 167 / 229 | atb/no-undeclared-entry-in-test | 同上（仅开发版规则报） |
| tests/ui/puzzle.test.ts | 69 / 163 | atb/no-undeclared-entry-in-test | 同上（仅开发版规则报） |
| tests/ui/support/clock.ts | 4 | atb/no-unused-exports | i_installClock 判死导出（仅开发版规则报；发布版规则下有消费方） |
| tests/ui/support/preview.ts | 24 | atb/no-unused-exports | i_startPreview 判死导出（仅开发版规则报） |
| tests/ui/support/preview.mjs | 187 | atb/no-blacklist-module-imports | 全局 setTimeout 检出（开发树 REQ-20261211-001 新增，1.2.0 发布版无此检出） |

6. **原 design.md 的「上游能力缺口」判断被推翻**：litenvi-node 1.2.0 发布版**含** `scripts/lite-timer.mjs`（仅缺 `.d.mts` 类型标注），preview.mjs 的 setTimeout 在发布版规则下并不报错——不存在需要等待上游发版的缺口。

## 复现步骤

**复现 A：合回阻塞（登记时的现象）**

1. 前置：主仓 `ls -la node_modules | grep -E "atb|litenvi"` 可见两个软链（→ `../../atb-eslint-plugin`、`../../litenvi-node` 本地开发树）。
2. 在一个**没有本地 node_modules 的条目工作区**跑 `npm run lint`（依赖解析沿上级目录命中共享软链）→ 退出码 1，报出上表所列 error（2026-12-17 BUG-20261217-002 现场为 12 处；2026-12-18 本单复测为 16 处，多出 4 处来自开发树当日新增的检出）。
3. 同口径跑条目合回 → 合回前验证 lint 失败，合回被拦（BUG-20261217-002 实测两次）。

**复现 B：干净装配下通过（修订结论的依据）**

1. 在条目工作区执行 `npm ci`（按 package-lock.json 装 npm registry 的两个 1.2.0 包，工作区内生成真实 node_modules）。
2. 跑 `npm run lint` → 退出码 0，0 错 0 警。

（两步均于 2026-12-18 在本条目工作区实测，命令与结果见 test-cases.md 验证记录。）

## 预期行为

### EXPECT-01 锁文件口径下 lint 全绿

按提交真源（package.json + package-lock.json）装配后，主仓与条目工作区的 `npm run lint` 均为 0 错 0 警、退出码 0。`npm test` 的 pretest 与条目合回前验证不再被 lint 拦截。验收判定：两个环境各跑一次 lint 退出码为 0。

### EXPECT-02 依赖装配与锁文件一致

主仓 `node_modules/atb-eslint-plugin`、`node_modules/litenvi-node` 恢复为与 package-lock.json 解析一致的 registry 安装目录，不再是不受锁文件约束的本地开发树软链。验收判定：`ls -la node_modules` 两包为真实目录，`node_modules/<包名>/package.json` 版本与锁文件一致（1.2.0）。

### EXPECT-03 合回门禁解除

装配修复后，任选一个待合回条目重试合回，合回前验证 lint 通过、合回不再被 12 处 error 拦截（BUG-20261217-002 应可完成合回）。验收判定：合回前验证阶段 lint 退出码 0。

### EXPECT-04 不改规则、不改源码换通过

本单修复只做环境装配恢复：不修改 eslint.config.mjs 的规则/忽略项，不修改业务源码与既有用例去迁就开发版未发布规则（登记表 12 处按发布版规则本就不报）。开发树的新检出待 atb-eslint-plugin 正式发版、项目按需求升版引入时另行登记处理。

## 验收说明

1. **修复动作（用户环境操作，AI 不代执行）**：在主仓 `/Users/adichou/Documents/src/idiom-defense` 执行 `npm ci`（或先删除 node_modules 内 `atb-eslint-plugin`、`litenvi-node` 两个软链再 `npm install`）。
2. **执行前需属主确认一个事实（待确认）**：这两个软链是否仍在被用于"以本地开发树联调本项目"。若是，重装会切断联调，应等联调结束或改用发版升版路线（见 design.md 风险与边界）；若否（属 eb88435 后未重装的残留），直接 `npm ci` 即可。
3. 逐项验收：EXPECT-01 两环境 lint 退出码 0；EXPECT-02 两包为真实目录且版本 1.2.0；EXPECT-03 重试一次条目合回成功通过合回前验证；EXPECT-04 本次 `git diff` 不含 eslint.config.mjs 与业务源码/既有用例改动。
4. **开发阶段补充事实（2026-12-18 dev worker 实测，V7/V8）**：锁文件口径（registry 1.2.0）下工作区 lint 已 0 错 0 警，但主仓 `npm ci` 修复会使 tests/ui 的 `i_startPreview` 系用例失败——litenvi-node 1.2.0 发布版不支持项目 bin `scripts/serve-preview.ts` 的 `env -S node --experimental-strip-types` shebang（该支持仅存在于未发布开发树，开发树口径下同批用例全绿）。属主决策 `npm ci` 时请连同考虑该连带影响，问题清单见本单 hold 声明与 run-20261218-019/test-report.md。

## 第 2 轮实施（2026-12-18，dev-worker-5，人工答复后复工）

属主对两题的答复（原话见 hold-answers.md）：两软链仍用于本地开发树联调（维持现状，主仓不执行 `npm ci`）；继续使用本地目录调试。据此本单口径修订为：**主仓依赖装配（本地开发树版 atb-eslint-plugin / litenvi-node 软链）就是合回门禁实际运行的口径**，代码须在该口径下 `npm run lint` 0 错 0 警，同时不破坏锁文件口径。EXPECT-01（两口径 lint 退出码 0）达成；EXPECT-02（恢复 registry 安装）按属主决策**暂缓执行**，待联调结束后另行处置；EXPECT-03 随本单合回 dev 解除（BUG-20261217-002 可重试合回）；EXPECT-04 的「不改规则/配置/忽略项、不改既有用例断言」仍然成立，但按新口径需要做代码级修复（不再只是环境操作）。

### 根因（本单核实的新事实）

三处 ui 用例的入口/装配报错与两处死导出报错同源：tests/ui/support 下同名 `.mjs`/`.ts` 成对 helper 的**说明符解析不对称**——无扩展名 `./support/preview` 在插件静态分析里按 js 系候选优先解析到 `preview.mjs`（没有 `i_startPreview` 导出），而运行时 tsx 解析到 `preview.ts`。于是 battle/merge/puzzle 三文件（唯一使用 `.ts` preview helper 的用例）的入口链静态不可追踪：startup 证据、`t_mock` 装配证据缺失，`preview.ts`/`clock.ts` 在消费图里也无消费方（判死导出）。其余 16 处中的定时器与依赖项是开发树新检出（REQ-20261211-001 全局定时器、生产依赖声明位置），发布版规则不报。

### 修复清单（8 文件，未改 eslint 规则/配置/忽略项，未改既有用例断言）

| 文件 | 改动 |
| --- | --- |
| tests/ui/battle.test.ts、merge.test.ts、puzzle.test.ts | helper 导入说明符按 TS 约定写 `.js` 后缀（`./support/clock.js`、`./support/preview.js`）：运行时 tsx 解析到同名 `.ts`（行为不变），开发树与发布版两条静态解析口径也都落到 `.ts` 文件——入口链、`t_mock` 装配证据与消费方计数同时恢复 |
| tests/ui/support/preview.mjs | f_stopInstance 的 5 秒收尾上限改 `AbortSignal.timeout` 计时（与本文件就绪等待同款形态）：收尾兜底保持真实时间语义，消除全局 `setTimeout` 直接调用，不给 7 个现有消费用例引入 lite-timer 装配要求 |
| tests/config/package.test.mjs | bin 执行超时看门狗同款改 `AbortSignal.timeout`（15 秒真实时间上限保留），删除全局 `setTimeout`/`clearTimeout` 调用 |
| scripts/serve-preview.ts | 移除 mrmime 导入，Content-Type 改按扩展名静态映射（bin 只服务本项目构建产物）；mrmime 的消费方仅此一处 |
| package.json、package-lock.json | 移除 devDependencies 里的 mrmime（生产 bin 依赖第三方 mime 包须进 dependencies，而锁文件口径的依赖使用扫描面不含 .ts，移入 dependencies 反而触发发布版「无用运行时依赖」——两全解只有去掉该依赖） |

### 验证（详见 test-cases.md 第 2 轮验证记录 V10–V15）

- 开发树口径（软链本地树）与锁文件口径（registry 1.2.0 真实目录）各自 `npm run lint`：均 **0 错 0 警、退出码 0**。
- 受影响用例分区单例全绿：battle 3/3、merge 3/3、puzzle 2/2、package+bin 守护 6/6、preview.mjs 消费方抽样（home + stamina-revive）4/4；`npm run typecheck` 退出码 0。
- 与 BUG-20261217-002 的冲突面：本单触碰了它也涉及的 tests/ui/battle.test.ts、tests/config/package.test.mjs、package.json（均为最小改动，清单见上表），合回顺序上本单先合，其重试合回时以此为准解冲突。
