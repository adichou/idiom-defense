# BUG-20261217-002 将所有 export 用例完整迁移为浏览器 UI 测试

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T01:26:18.266Z

## 现象

上次修复 BUG-20261217-001 已合入，交付了观察快照、种子控制和两个 UI 样板，但没有清空 tests/export。后续在 dev 工作区继续迁移了部分存档、拼词和关羽属性用例。本单分析时盘点工作区现状：tests/export 仍有 7 个文件、41 条用例（`grep -c "test("` 实测：battlecore 10、controller 4、genLevels 11、levelCurve 4、mergecore 2、puzzlecore 5、rng 5，实施开始时以实际清单为准复核）。这些用例全部 `import { … } from 'idiom-defense'`（src/index.ts 包导出门面），在 Node 进程内直接执行游戏内核，未经过真实浏览器页面；而玩家实际触发的行为已由 tests/ui 的无头 Chromium 用例承载。BUG-20261217-001 曾把烘焙契约、RNG 大样本等普通界面无法触达的用例裁定为「保留独立入口」，与「export 分区清零」的目标冲突；本单按登记时确认的口径升级为：全部迁入 tests/ui，不可触达契约由测试构建诊断界面承接。

关联 [BUG-20261217-001](../BUG-20261217-001/README.md)（已合入）、[REQ-20261216-001](../../requirements/REQ-20261216-001/README.md)（已合入）和依赖本单的 [BUG-20261217-003](../BUG-20261217-003/README.md)（包导出入口清理）。

## 复现步骤

1. 准备：进入本单工作区项目根（依赖已安装，Node 22、litenvi-node 1.2.0、tsx、vite）。
2. 查看测试发现配置：package.json `scripts.test` 仍含 `tests/export/*.test.ts` 通配；`ls tests/export` 可见 battlecore / controller / genLevels / levelCurve / mergecore / puzzlecore / rng 七个 `.test.ts`。
3. 统计用例基线：`grep -c "test(" tests/export/*.test.ts` 合计 41 条（各文件数量见「现象」）。
4. 确认旧入口形态：任一 export 文件均从包门面 `idiom-defense` 导入内核（BattleCore、ConfigService、GameSession、PuzzleCore、MergeCore、Rng、validateConfigs 等），在 Node 进程内直接驱动，无浏览器参与。
5. 观察清零缺口：`node --test --test-name-pattern "^（export 分区迁移完成后清零且发现配置不再引用）$" tests/config/package.test.mjs` → 红灯，断言消息列出仍在 tests/export 的 7 个文件（本单登记的红灯用例 SC-1）。
6. 观察诊断界面缺口：`node --test --test-name-pattern "^（诊断页三类契约场景经界面运行并展示真实结果）$" tests/ui/diagnostics-red.test.mjs` → 红灯，`/diagnostics.html` 返回 404（本单登记的红灯用例 SC-2）。

## 期望行为

本单交付四类行为：迁移基线与逐条对照、export 分区清零、测试发现与守护配置收敛、测试构建诊断界面（含正式构建不暴露），验收口径为全量回归与交付证据。规格清单见下节，用例映射与 41 条迁移对照见 test-cases.md。

## 规格

- SPEC-1 迁移基线与逐条对照：实施开始时锁定 tests/export 全部用例基线（文件、用例数、逐条输入、触发条件与断言），按 41 条对照表逐条登记迁移去向与同等 UI 证据位置；只有迁移后提供同等证据的旧用例才可删除，禁止跳过旧断言或把用例改放到其他非 UI 分区；迁移对照随测试报告交付，可从每条旧用例定位到新证据。
- SPEC-2 tests/export 分区清零：迁移完成时 tests/export 下测试文件和用例均为零（目录删除或留空均视为清零）；迁移来源文件不得改名保留或改放到非 UI 分区；tests/config/package.test.mjs 的分区守护用例按本契约改写为清零断言，迁移完成前保持红灯、完成后转绿。
- SPEC-3 测试发现与守护配置收敛：package.json 的 scripts.test 不再包含 tests/export 发现项；npm test 发现配置覆盖磁盘上全部保留的测试文件且无失效通配（既有发现覆盖用例继续把关）；配置守护测试、`npm test` 与运行说明同步更新，移除仅为旧 export 用例服务的入口断言与文档描述。
- SPEC-4 测试构建诊断界面：仅测试构建（`import.meta.env.DEV`，与现有预览测试同口径）提供与游戏同源的诊断页 `/diagnostics.html`，覆盖普通界面无法触发的三类内核契约——配置契约校验拒绝（config-validate）、RNG 抽样统计（rng-sample）、内核非法索引拒绝（slot-contract）；页面按「选择场景 → 填写 JSON 参数 → 点击运行 → 展示真实结果或诊断错误」交互，诊断入口调用生产实现（validateConfigs / Rng / GameSession），不预置结果；非法 JSON 输入展示诊断错误（结果面板标记 data-diag-status="error"）而非成功结果。
- SPEC-5 正式构建不暴露诊断入口：正式游戏构建（`npm run build`，生产模式）不打包诊断页与诊断/观察入口，serve 正式构建目录时访问 /diagnostics.html 返回 404；该产物断言在诊断页实现后补守护用例（BUG-20261217-001 UC-3 同口径，归开发阶段交付）。
- SPEC-6 全量回归与交付证据：所有迁移用例在无头 Chromium 下通过，30 关战役回归、全量测试、lint 和类型检查通过；测试报告附迁移对照，以及 export 清零和正式构建无诊断入口的验证结果。

### 验收口径（承接上方验收条件）

1. 实施前锁定全部 export 用例的基线，逐条维护迁移对照（test-cases.md SPEC-1 的 41 条表），记录新 UI 用例及可复核的结果；每项旧契约均有同等 UI 证据后方可删除原用例。
2. 迁移完成时 tests/export 下测试文件和用例均为零（SC-1 转绿为准）；禁止仅改目录、跳过旧断言，或把原 export 用例改放到其他非 UI 分区。
3. 更新 npm test、配置守护测试及运行说明：测试发现覆盖所有迁移后的 UI 用例，移除已失效的 export 通配与仅为旧测试服务的入口断言；按实际消费者决定是否保留包导出（归 BUG-20261217-003，本单不动清单 exports 字段）。
4. 所有迁移用例在无头 Chromium 下通过，30 关战役回归、全量测试、lint 和类型检查通过；测试报告附迁移对照，以及清零和正式构建无诊断入口的验证结果。

## 界面展示

本单涉及测试构建的新页面级入口（诊断页 SPEC-4），交互演示见 [ui-demo.html](./ui-demo.html)（内联 CSS/JS，无外网依赖）：选择校验或抽样场景 → 填写 JSON 参数 → 点击运行 → 在结果面板查看真实结果或诊断错误；含非法 JSON 输入的诊断错误路径演示。

诊断页界面设计（实现与样式沿用现有预览主题，仅测试构建可访问）：

- 布局：页头（标题「内核契约诊断」与一句用途说明，注明仅测试构建）→ 场景表单区（场景下拉 `select[data-diag-scenario]`，选项 config-validate=配置契约校验、rng-sample=RNG 抽样统计、slot-contract=内核非法索引；参数输入 `textarea[data-diag-input]`，切换场景时预填该场景示例参数；运行按钮 `button[data-diag-run]`）→ 结果面板 `pre[data-diag-result]`（等宽字体展示输出）。
- 状态：初始（面板为空，展示输入说明）、结果（数据结果输出 JSON 文本）、诊断错误（错误说明文本，面板置 `data-diag-status="error"`）。非法 JSON、未知场景、非法参数均走诊断错误路径，不出现成功提示。
- 三类场景输入输出契约（结果面板输出 JSON）：config-validate 输入 `{"level":5,"perWave":3}`，输出生产 validateConfigs 的完整报告（errors/warnings 数组，错误含 `levels[5]` 与约束码 C9）；rng-sample 输入 `{"items":["a","b"],"weights":[0,1],"samples":10000}`，输出各项计数（全权重 [0,1] 时 a:0/b:10000）；slot-contract 输入 `{"slot":99}`，输出 `{"slot":99,"accepted":false}`（第 1 关真实会话越界上阵被拒）。
