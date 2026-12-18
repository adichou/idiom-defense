## 概览

- 关联提交：2 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：10 个
- 变更行数：新增 115 行 · 修改 0 行 · 删除 0 行

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：4（test-cases.md 登记引用解析到的现存用例）
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 8e5172d doc: 0.1.0 发布检查第 1 次 REQ-20261218-002
  - `agent-team-board/data/requirements/REQ-20261218-002/README.md`（修改文件）：行 +12 −20
    - + ## 背景
    - + 版本计划 BLD-20261218-001 从不稳定变为稳定时，看板自动创建首次内部发布检查。
    - + 本次依据 8 个已合入条目：REQ-20261216-001（迁移游戏行为测试到浏览器 UI 用例）、REQ-20261216-002（完成成语合战 V2.4.2 玩法、界面与交付验收）、BUG-20261217-001（剩余游戏用例未充分迁移到浏览器 UI 测试）、BUG-20261217-002（将所有 export 用例完整迁移为浏览器 UI 测试）、REQ-20261217-001（接入页面全局写入检查并收敛游戏测试观察接口）、BUG-20261217-003（UI 用例迁移后清理仅供旧测试使用的包导出入口）、BUG-20261218-001（litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回）、BUG-20261218-002（恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除））
    - + ## 痛点
    - + 合入条目与内部发布资料分开维护，需要核对版本字段、中文文档与处理记录，供验收人追溯。
    - + ## 规格
    - + - SPEC-01 版本清单与变更记录。版本计划 BLD-20261218-001 达到稳定且检查获准后，在 dev 上核对并同步项目自有版本字段。package.json 的 version、package-lock.json 的 version 和根包 version 均为 0.1.0，存在的项目插件清单也同步，依赖版本保持原值。中文 CHANGELOG.md 含 0.1.0 独立版本段落，记录本版变更，交付由开发阶段提交到 dev。
    - + - SPEC-02 中文发布文档与结论。首次内部发布检查执行时，逐份核对中文 README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md 和 DESIGN.md，缺失则创建，已有且准确则保留。交付时条目 test-report.md 写明第 1 次、发布版本 0.1.0、版本计划、8 个依据条目的编号和每份文档的处理结论。根据人工答复，本次范围仅含中文，项目不对外发布，跳过 LICENSE.md 和翻译。
    - + - SPEC-03 缺件或信息不一致。发布核对发现版本不一致、中文文档缺失或处理结论缺项时，检查未通过。补齐并复核后方可记录通过；未经确认的项目事实在报告标为「待确认」，记录受影响项。
    - + ## 界面展示
    - + 本次为内部发布核对，不涉及界面改动。
    - + <!-- atb:root-docs README.md GUIDE.md CHANGELOG.md FEATURES.md AGENTS.md DESIGN.md -->
    - − - 状态：submitted（待人工接受）
    - − - 创建：2026-12-18T07:17:34.963Z
    - − ## 描述
    - − 本需求由看板在版本从不稳定变为稳定时自动创建，是发布前的例行检查：人工接受后交 AI 开发按说明执行，处理结论写进本需求的 test-report.md，便于人工核对。
    - − ## 发布检查（第 1 次）
    - − - 版本计划：BLD-20261218-001 · 0.1.0
    - − - 本次是第 1 次发布检查。
    - − - 依据当前已合入条目（8 个）：REQ-20261216-001（迁移游戏行为测试到浏览器 UI 用例）、REQ-20261216-002（完成成语合战 V2.4.2 玩法、界面与交付验收）、BUG-20261217-001（剩余游戏用例未充分迁移到浏览器 UI 测试）、BUG-20261217-002（将所有 export 用例完整迁移为浏览器 UI 测试）、REQ-20261217-001（接入页面全局写入检查并收敛游戏测试观察接口）、BUG-20261217-003（UI 用例迁移后清理仅供旧测试使用的包导出入口）、BUG-20261218-001（litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回）、BUG-20261218-002（恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除））
    - − ### 一、把版本号写入 dev 并提交
    - − - 把版本号 0.1.0 写入项目里所有带版本字段的位置（package.json、package-lock.json、存在的插件清单等），并提交到 dev 分支。
    - − ### 二、逐份核对发布文档是否需要优化
    - − - 逐份核对以下发布文档是否需要随本版内容优化（不存在的自动创建）：README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md、LICENSE.md 及其语言变体。
    - − - CHANGELOG.md 需要有版本 0.1.0 对应的变更记录段落。
    - − - LICENSE.md 不存在时，默认按 MIT 协议准备。
    - − - 需要优化的文档随本需求的 AI 开发完成修改，并完成各语言翻译；翻译沿用「文档与翻译」页签的翻译流程。
    - − ### 三、处理结论留痕
    - − - 开发完成后在本需求 test-report.md 写明：本次是第几次、依据了哪些条目或 Bug、每份文档的处理结论。
    - − ## 验收标准
    - − 
    - − - [ ] （待补充）
  - `agent-team-board/data/requirements/REQ-20261218-002/design.md`（修改文件）：行 +4 −16
    - + # 设计：0.1.0 发布检查第 1 次
    - + 版本清单和锁文件的三个项目版本字段均为 0.1.0，沿用现有版本和依赖。项目没有发现自有插件清单。
    - + 以版本计划的八个合入条目为依据，补齐根目录中文文档。条目 README 登记六份根文档，以便收口时随条目合回。复用分析阶段已确认的配置用例核对版本、文档和报告。
    - + 本次为内部检查，跳过许可证及翻译。微信真机、广告、性能和体积指标另行验收。
    - − # 设计 — REQ-20261218-002 0.1.0 发布检查第 1 次
    - − > 由 Agent 在 /dev 开发前补充，人可随时批注。
    - − ## 背景
    - − ## 方案
    - − 
    - − （技术选型、接口设计、影响面）
    - − 
    - − **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - − （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - − 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - − MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - − 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - − 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - − 未使用开源库的条目不创建该文件。
    - − 
    - − ## 风险与边界
## 产品文档变更

- 8e5172d doc: 0.1.0 发布检查第 1 次 REQ-20261218-002
  - `AGENTS.md`（新增文件）：行 +5 −0
    - + # 项目协作
    - + 
    - + - 新增或修改代码注释时默认使用中文。引用外部接口、协议和固定术语时可保留原文。
    - + - 浏览器玩法用例在 `tests/ui`，配置守护用例在 `tests/config`，命令入口用例在 `tests/bin`。
    - + - 开发看板条目时按条目确认的用例实施，执行 `npm run lint` 和条目关联用例。修改关卡配置时参考[调试与协作指南](docs/调试与协作指南.md)。
  - `CHANGELOG.md`（新增文件）：行 +8 −0
    - + # 成语合战变更记录
    - + 
    - + ## 0.1.0
    - + 
    - + - 完成 V2.4.2 的玩法与浏览器交付验收，覆盖关卡、拼词、武将合成、Boss 和结算。
    - + - 将游戏行为及旧模块导出测试迁移到真实浏览器，增加配置守护和内核诊断入口。
    - + - 加入测试页面的全局写入检查，收敛游戏测试观察接口，移除只供旧测试使用的包导出和误入库的临时构建文件。
    - + - 更新轻量测试环境 litenvi-node 至 1.2.0，恢复预览服务解析静态资源类型所需的 mrmime 依赖。
  - `DESIGN.md`（新增文件）：行 +7 −0
    - + # 成语合战设计
    - + 
    - + 浏览器入口位于 `preview/`，共享界面控制器位于 `assets/scripts/ui/`。控制器把页面操作转成游戏指令，`GameSession` 协调战斗、拼词与合成规则。内核使用 TypeScript，浏览器预览和关卡工具复用同一套规则。
    - + 
    - + 游戏数据位于 `assets/resources/config/`。关卡生成由 `tools/genLevels.ts` 处理，配置校验与模拟核对分别由 `tools/validateConfigs.ts` 与 `tools/verifyLevels.ts` 执行。
    - + 
    - + 界面、交互和数据口径见 [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md)。Cocos 接入路径与浏览器预览边界见[接入说明](docs/UI预览与接入.md)。
  - `FEATURES.md`（新增文件）：行 +6 −0
    - + # 成语合战功能
    - + 
    - + - 关卡采用 S 形道路。玩家布阵抵御 20 波敌人，然后迎战历史 Boss。
    - + - 战斗中分批发字。使用候选字拼出成语可查看释义并召唤武将。
    - + - 武将可拖入战场格位，相同武将与星级的卡可合成。场上合成时可从原格位中选择落点。
    - + - 浏览器可体验选关、战斗、发字、Boss 登场、警世录和结算。体力、广告和存档的目标行为见 [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md)。
  - `GUIDE.md`（新增文件）：行 +7 −0
    - + # 成语合战试玩与核对指南
    - + 
    - + 在项目根执行 `npm install`，再执行 `npm run dev`，打开终端给出的本地地址。进入关卡后，用候选字拼成成语，将召唤的武将拖至路旁格位。相同武将与星级的卡可合成。守住基地并击退本关 Boss 即可通关。
    - + 
    - + 执行 `npm run build` 生成浏览器试玩产物。局域网预览和调参步骤见[调试与协作指南](docs/调试与协作指南.md)。测试构建可在 `/diagnostics.html` 检查配置和内核契约。
    - + 
    - + 本版为内部检查。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。
  - `README.md`（修改文件）：行 +4 −6
    - + # 成语合战（Idiom Defense）
    - + - [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md) —— 当前玩法与验收口径
    - + - [试玩指南](GUIDE.md) · [功能清单](FEATURES.md) · [架构设计](DESIGN.md) · [变更记录](CHANGELOG.md)
    - + - `UI_AI编程规格_v2.1.md` + `assets/resources/config/ui-tokens.json`（v2.2.0）—— UI 编程规格与机器可读 Token
    - − # 成语合战（Idiom Defense）V2.0
    - − - `成语塔防_需求文档_v2.0.md` —— V2.0 需求（最高优先级，含 V2.2 交互修订）
    - − - `UI_AI编程规格_v2.1.md` + `config/ui-tokens.json`（v2.2.0）—— UI 编程规格与机器可读 Token
    - − 
    - − 浏览器预览 DEV 构建暴露 `window.__game` / `window.__advance(秒)` / `window.__render()` 调试句柄，
    - − 供自动化测试在 rAF 被节流的环境中驱动对局。

## 本次合回的文件

- `package.json`
- `tests/config/package.test.ts`
- `AGENTS.md`
- `CHANGELOG.md`
- `DESIGN.md`
- `FEATURES.md`
- `GUIDE.md`
- `README.md`
- `agent-team-board/data/requirements/REQ-20261218-002/README.md`
- `agent-team-board/data/requirements/REQ-20261218-002/design.md`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261218-002","commits":2,"excluded":0,"unreadable":[],"lineStats":{"added":115,"modified":0,"deleted":0},"timeline":[{"short":"8e5172d","subject":"doc: 0.1.0 发布检查第 1 次 REQ-20261218-002","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261218-002/README.md","status":"M","lines":{"added":["## 背景","版本计划 BLD-20261218-001 从不稳定变为稳定时，看板自动创建首次内部发布检查。","本次依据 8 个已合入条目：REQ-20261216-001（迁移游戏行为测试到浏览器 UI 用例）、REQ-20261216-002（完成成语合战 V2.4.2 玩法、界面与交付验收）、BUG-20261217-001（剩余游戏用例未充分迁移到浏览器 UI 测试）、BUG-20261217-002（将所有 export 用例完整迁移为浏览器 UI 测试）、REQ-20261217-001（接入页面全局写入检查并收敛游戏测试观察接口）、BUG-20261217-003（UI 用例迁移后清理仅供旧测试使用的包导出入口）、BUG-20261218-001（litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回）、BUG-20261218-002（恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除））","## 痛点","合入条目与内部发布资料分开维护，需要核对版本字段、中文文档与处理记录，供验收人追溯。","## 规格","- SPEC-01 版本清单与变更记录。版本计划 BLD-20261218-001 达到稳定且检查获准后，在 dev 上核对并同步项目自有版本字段。package.json 的 version、package-lock.json 的 version 和根包 version 均为 0.1.0，存在的项目插件清单也同步，依赖版本保持原值。中文 CHANGELOG.md 含 0.1.0 独立版本段落，记录本版变更，交付由开发阶段提交到 dev。","- SPEC-02 中文发布文档与结论。首次内部发布检查执行时，逐份核对中文 README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md 和 DESIGN.md，缺失则创建，已有且准确则保留。交付时条目 test-report.md 写明第 1 次、发布版本 0.1.0、版本计划、8 个依据条目的编号和每份文档的处理结论。根据人工答复，本次范围仅含中文，项目不对外发布，跳过 LICENSE.md 和翻译。","- SPEC-03 缺件或信息不一致。发布核对发现版本不一致、中文文档缺失或处理结论缺项时，检查未通过。补齐并复核后方可记录通过；未经确认的项目事实在报告标为「待确认」，记录受影响项。","## 界面展示","本次为内部发布核对，不涉及界面改动。","<!-- atb:root-docs README.md GUIDE.md CHANGELOG.md FEATURES.md AGENTS.md DESIGN.md -->"],"removed":["- 状态：submitted（待人工接受）","- 创建：2026-12-18T07:17:34.963Z","## 描述","本需求由看板在版本从不稳定变为稳定时自动创建，是发布前的例行检查：人工接受后交 AI 开发按说明执行，处理结论写进本需求的 test-report.md，便于人工核对。","## 发布检查（第 1 次）","- 版本计划：BLD-20261218-001 · 0.1.0","- 本次是第 1 次发布检查。","- 依据当前已合入条目（8 个）：REQ-20261216-001（迁移游戏行为测试到浏览器 UI 用例）、REQ-20261216-002（完成成语合战 V2.4.2 玩法、界面与交付验收）、BUG-20261217-001（剩余游戏用例未充分迁移到浏览器 UI 测试）、BUG-20261217-002（将所有 export 用例完整迁移为浏览器 UI 测试）、REQ-20261217-001（接入页面全局写入检查并收敛游戏测试观察接口）、BUG-20261217-003（UI 用例迁移后清理仅供旧测试使用的包导出入口）、BUG-20261218-001（litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回）、BUG-20261218-002（恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除））","### 一、把版本号写入 dev 并提交","- 把版本号 0.1.0 写入项目里所有带版本字段的位置（package.json、package-lock.json、存在的插件清单等），并提交到 dev 分支。","### 二、逐份核对发布文档是否需要优化","- 逐份核对以下发布文档是否需要随本版内容优化（不存在的自动创建）：README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md、LICENSE.md 及其语言变体。","- CHANGELOG.md 需要有版本 0.1.0 对应的变更记录段落。","- LICENSE.md 不存在时，默认按 MIT 协议准备。","- 需要优化的文档随本需求的 AI 开发完成修改，并完成各语言翻译；翻译沿用「文档与翻译」页签的翻译流程。","### 三、处理结论留痕","- 开发完成后在本需求 test-report.md 写明：本次是第几次、依据了哪些条目或 Bug、每份文档的处理结论。","## 验收标准","","- [ ] （待补充）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"# REQ-20261218-002 0.1.0 发布检查第 1 次"},{"k":"ctx","t":""},{"k":"del","t":"- 状态：submitted（待人工接受）"},{"k":"del","t":"- 创建：2026-12-18T07:17:34.963Z"},{"k":"add","t":"## 背景"},{"k":"ctx","t":""},{"k":"del","t":"## 描述"},{"k":"add","t":"版本计划 BLD-20261218-001 从不稳定变为稳定时，看板自动创建首次内部发布检查。"},{"k":"ctx","t":""},{"k":"del","t":"本需求由看板在版本从不稳定变为稳定时自动创建，是发布前的例行检查：人工接受后交 AI 开发按说明执行，处理结论写进本需求的 test-report.md，便于人工核对。"},{"k":"add","t":"本次依据 8 个已合入条目：REQ-20261216-001（迁移游戏行为测试到浏览器 UI 用例）、REQ-20261216-002（完成成语合战 V2.4.2 玩法、界面与交付验收）、BUG-20261217-001（剩余游戏用例未充分迁移到浏览器 UI 测试）、BUG-20261217-002（将所有 export 用例完整迁移为浏览器 UI 测试）、REQ-20261217-001（接入页面全局写入检查并收敛游戏测试观察接口）、BUG-20261217-003（UI 用例迁移后清理仅供旧测试使用的包导出入口）、BUG-20261218-001（litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回）、BUG-20261218-002（恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除））"},{"k":"ctx","t":""},{"k":"del","t":"## 发布检查（第 1 次）"},{"k":"add","t":"## 痛点"},{"k":"ctx","t":""},{"k":"del","t":"- 版本计划：BLD-20261218-001 · 0.1.0"},{"k":"del","t":"- 本次是第 1 次发布检查。"},{"k":"del","t":"- 依据当前已合入条目（8 个）：REQ-20261216-001（迁移游戏行为测试到浏览器 UI 用例）、REQ-20261216-002（完成成语合战 V2.4.2 玩法、界面与交付验收）、BUG-20261217-001（剩余游戏用例未充分迁移到浏览器 UI 测试）、BUG-20261217-002（将所有 export 用例完整迁移为浏览器 UI 测试）、REQ-20261217-001（接入页面全局写入检查并收敛游戏测试观察接口）、BUG-20261217-003（UI 用例迁移后清理仅供旧测试使用的包导出入口）、BUG-20261218-001（litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回）、BUG-20261218-002（恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除））"},{"k":"add","t":"合入条目与内部发布资料分开维护，需要核对版本字段、中文文档与处理记录，供验收人追溯。"},{"k":"ctx","t":""},{"k":"del","t":"### 一、把版本号写入 dev 并提交"},{"k":"add","t":"## 规格"},{"k":"ctx","t":""},{"k":"del","t":"- 把版本号 0.1.0 写入项目里所有带版本字段的位置（package.json、package-lock.json、存在的插件清单等），并提交到 dev 分支。"},{"k":"add","t":"- SPEC-01 版本清单与变更记录。版本计划 BLD-20261218-001 达到稳定且检查获准后，在 dev 上核对并同步项目自有版本字段。package.json 的 version、package-lock.json 的 version 和根包 version 均为 0.1.0，存在的项目插件清单也同步，依赖版本保持原值。中文 CHANGELOG.md 含 0.1.0 独立版本段落，记录本版变更，交付由开发阶段提交到 dev。"},{"k":"ctx","t":""},{"k":"del","t":"### 二、逐份核对发布文档是否需要优化"},{"k":"add","t":"- SPEC-02 中文发布文档与结论。首次内部发布检查执行时，逐份核对中文 README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md 和 DESIGN.md，缺失则创建，已有且准确则保留。交付时条目 test-report.md 写明第 1 次、发布版本 0.1.0、版本计划、8 个依据条目的编号和每份文档的处理结论。根据人工答复，本次范围仅含中文，项目不对外发布，跳过 LICENSE.md 和翻译。"},{"k":"ctx","t":""},{"k":"del","t":"- 逐份核对以下发布文档是否需要随本版内容优化（不存在的自动创建）：README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md、LICENSE.md 及其语言变体。"},{"k":"del","t":"- CHANGELOG.md 需要有版本 0.1.0 对应的变更记录段落。"},{"k":"del","t":"- LICENSE.md 不存在时，默认按 MIT 协议准备。"},{"k":"del","t":"- 需要优化的文档随本需求的 AI 开发完成修改，并完成各语言翻译；翻译沿用「文档与翻译」页签的翻译流程。"},{"k":"add","t":"- SPEC-03 缺件或信息不一致。发布核对发现版本不一致、中文文档缺失或处理结论缺项时，检查未通过。补齐并复核后方可记录通过；未经确认的项目事实在报告标为「待确认」，记录受影响项。"},{"k":"ctx","t":""},{"k":"del","t":"### 三、处理结论留痕"},{"k":"add","t":"## 界面展示"},{"k":"ctx","t":""},{"k":"del","t":"- 开发完成后在本需求 test-report.md 写明：本次是第几次、依据了哪些条目或 Bug、每份文档的处理结论。"},{"k":"add","t":"本次为内部发布核对，不涉及界面改动。"},{"k":"ctx","t":""},{"k":"del","t":"## 验收标准"},{"k":"del","t":""},{"k":"del","t":"- [ ] （待补充）"},{"k":"add","t":"<!-- atb:root-docs README.md GUIDE.md CHANGELOG.md FEATURES.md AGENTS.md DESIGN.md -->"}]}]}},{"path":"agent-team-board/data/requirements/REQ-20261218-002/design.md","status":"M","lines":{"added":["# 设计：0.1.0 发布检查第 1 次","版本清单和锁文件的三个项目版本字段均为 0.1.0，沿用现有版本和依赖。项目没有发现自有插件清单。","以版本计划的八个合入条目为依据，补齐根目录中文文档。条目 README 登记六份根文档，以便收口时随条目合回。复用分析阶段已确认的配置用例核对版本、文档和报告。","本次为内部检查，跳过许可证及翻译。微信真机、广告、性能和体积指标另行验收。"],"removed":["# 设计 — REQ-20261218-002 0.1.0 发布检查第 1 次","> 由 Agent 在 /dev 开发前补充，人可随时批注。","## 背景","## 方案","","（技术选型、接口设计、影响面）","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。","","## 风险与边界"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"# 设计 — REQ-20261218-002 0.1.0 发布检查第 1 次"},{"k":"add","t":"# 设计：0.1.0 发布检查第 1 次"},{"k":"ctx","t":""},{"k":"del","t":"> 由 Agent 在 /dev 开发前补充，人可随时批注。"},{"k":"add","t":"版本清单和锁文件的三个项目版本字段均为 0.1.0，沿用现有版本和依赖。项目没有发现自有插件清单。"},{"k":"ctx","t":""},{"k":"del","t":"## 背景"},{"k":"add","t":"以版本计划的八个合入条目为依据，补齐根目录中文文档。条目 README 登记六份根文档，以便收口时随条目合回。复用分析阶段已确认的配置用例核对版本、文档和报告。"},{"k":"ctx","t":""},{"k":"del","t":"## 方案"},{"k":"del","t":""},{"k":"del","t":"（技术选型、接口设计、影响面）"},{"k":"del","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"del","t":""},{"k":"del","t":"## 风险与边界"},{"k":"add","t":"本次为内部检查，跳过许可证及翻译。微信真机、广告、性能和体积指标另行验收。"}]}]}}],"productDocs":[{"path":"AGENTS.md","status":"A","lines":{"added":["# 项目协作","","- 新增或修改代码注释时默认使用中文。引用外部接口、协议和固定术语时可保留原文。","- 浏览器玩法用例在 \u0060tests/ui\u0060，配置守护用例在 \u0060tests/config\u0060，命令入口用例在 \u0060tests/bin\u0060。","- 开发看板条目时按条目确认的用例实施，执行 \u0060npm run lint\u0060 和条目关联用例。修改关卡配置时参考[调试与协作指南](docs/调试与协作指南.md)。"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 项目协作"},{"k":"add","t":""},{"k":"add","t":"- 新增或修改代码注释时默认使用中文。引用外部接口、协议和固定术语时可保留原文。"},{"k":"add","t":"- 浏览器玩法用例在 \u0060tests/ui\u0060，配置守护用例在 \u0060tests/config\u0060，命令入口用例在 \u0060tests/bin\u0060。"},{"k":"add","t":"- 开发看板条目时按条目确认的用例实施，执行 \u0060npm run lint\u0060 和条目关联用例。修改关卡配置时参考[调试与协作指南](docs/调试与协作指南.md)。"}]}]}},{"path":"CHANGELOG.md","status":"A","lines":{"added":["# 成语合战变更记录","","## 0.1.0","","- 完成 V2.4.2 的玩法与浏览器交付验收，覆盖关卡、拼词、武将合成、Boss 和结算。","- 将游戏行为及旧模块导出测试迁移到真实浏览器，增加配置守护和内核诊断入口。","- 加入测试页面的全局写入检查，收敛游戏测试观察接口，移除只供旧测试使用的包导出和误入库的临时构建文件。","- 更新轻量测试环境 litenvi-node 至 1.2.0，恢复预览服务解析静态资源类型所需的 mrmime 依赖。"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 成语合战变更记录"},{"k":"add","t":""},{"k":"add","t":"## 0.1.0"},{"k":"add","t":""},{"k":"add","t":"- 完成 V2.4.2 的玩法与浏览器交付验收，覆盖关卡、拼词、武将合成、Boss 和结算。"},{"k":"add","t":"- 将游戏行为及旧模块导出测试迁移到真实浏览器，增加配置守护和内核诊断入口。"},{"k":"add","t":"- 加入测试页面的全局写入检查，收敛游戏测试观察接口，移除只供旧测试使用的包导出和误入库的临时构建文件。"},{"k":"add","t":"- 更新轻量测试环境 litenvi-node 至 1.2.0，恢复预览服务解析静态资源类型所需的 mrmime 依赖。"}]}]}},{"path":"DESIGN.md","status":"A","lines":{"added":["# 成语合战设计","","浏览器入口位于 \u0060preview/\u0060，共享界面控制器位于 \u0060assets/scripts/ui/\u0060。控制器把页面操作转成游戏指令，\u0060GameSession\u0060 协调战斗、拼词与合成规则。内核使用 TypeScript，浏览器预览和关卡工具复用同一套规则。","","游戏数据位于 \u0060assets/resources/config/\u0060。关卡生成由 \u0060tools/genLevels.ts\u0060 处理，配置校验与模拟核对分别由 \u0060tools/validateConfigs.ts\u0060 与 \u0060tools/verifyLevels.ts\u0060 执行。","","界面、交互和数据口径见 [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md)。Cocos 接入路径与浏览器预览边界见[接入说明](docs/UI预览与接入.md)。"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 成语合战设计"},{"k":"add","t":""},{"k":"add","t":"浏览器入口位于 \u0060preview/\u0060，共享界面控制器位于 \u0060assets/scripts/ui/\u0060。控制器把页面操作转成游戏指令，\u0060GameSession\u0060 协调战斗、拼词与合成规则。内核使用 TypeScript，浏览器预览和关卡工具复用同一套规则。"},{"k":"add","t":""},{"k":"add","t":"游戏数据位于 \u0060assets/resources/config/\u0060。关卡生成由 \u0060tools/genLevels.ts\u0060 处理，配置校验与模拟核对分别由 \u0060tools/validateConfigs.ts\u0060 与 \u0060tools/verifyLevels.ts\u0060 执行。"},{"k":"add","t":""},{"k":"add","t":"界面、交互和数据口径见 [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md)。Cocos 接入路径与浏览器预览边界见[接入说明](docs/UI预览与接入.md)。"}]}]}},{"path":"FEATURES.md","status":"A","lines":{"added":["# 成语合战功能","","- 关卡采用 S 形道路。玩家布阵抵御 20 波敌人，然后迎战历史 Boss。","- 战斗中分批发字。使用候选字拼出成语可查看释义并召唤武将。","- 武将可拖入战场格位，相同武将与星级的卡可合成。场上合成时可从原格位中选择落点。","- 浏览器可体验选关、战斗、发字、Boss 登场、警世录和结算。体力、广告和存档的目标行为见 [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md)。"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 成语合战功能"},{"k":"add","t":""},{"k":"add","t":"- 关卡采用 S 形道路。玩家布阵抵御 20 波敌人，然后迎战历史 Boss。"},{"k":"add","t":"- 战斗中分批发字。使用候选字拼出成语可查看释义并召唤武将。"},{"k":"add","t":"- 武将可拖入战场格位，相同武将与星级的卡可合成。场上合成时可从原格位中选择落点。"},{"k":"add","t":"- 浏览器可体验选关、战斗、发字、Boss 登场、警世录和结算。体力、广告和存档的目标行为见 [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md)。"}]}]}},{"path":"GUIDE.md","status":"A","lines":{"added":["# 成语合战试玩与核对指南","","在项目根执行 \u0060npm install\u0060，再执行 \u0060npm run dev\u0060，打开终端给出的本地地址。进入关卡后，用候选字拼成成语，将召唤的武将拖至路旁格位。相同武将与星级的卡可合成。守住基地并击退本关 Boss 即可通关。","","执行 \u0060npm run build\u0060 生成浏览器试玩产物。局域网预览和调参步骤见[调试与协作指南](docs/调试与协作指南.md)。测试构建可在 \u0060/diagnostics.html\u0060 检查配置和内核契约。","","本版为内部检查。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 成语合战试玩与核对指南"},{"k":"add","t":""},{"k":"add","t":"在项目根执行 \u0060npm install\u0060，再执行 \u0060npm run dev\u0060，打开终端给出的本地地址。进入关卡后，用候选字拼成成语，将召唤的武将拖至路旁格位。相同武将与星级的卡可合成。守住基地并击退本关 Boss 即可通关。"},{"k":"add","t":""},{"k":"add","t":"执行 \u0060npm run build\u0060 生成浏览器试玩产物。局域网预览和调参步骤见[调试与协作指南](docs/调试与协作指南.md)。测试构建可在 \u0060/diagnostics.html\u0060 检查配置和内核契约。"},{"k":"add","t":""},{"k":"add","t":"本版为内部检查。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。"}]}]}},{"path":"README.md","status":"M","lines":{"added":["# 成语合战（Idiom Defense）","- [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md) —— 当前玩法与验收口径","- [试玩指南](GUIDE.md) · [功能清单](FEATURES.md) · [架构设计](DESIGN.md) · [变更记录](CHANGELOG.md)","- \u0060UI_AI编程规格_v2.1.md\u0060 + \u0060assets/resources/config/ui-tokens.json\u0060（v2.2.0）—— UI 编程规格与机器可读 Token"],"removed":["# 成语合战（Idiom Defense）V2.0","- \u0060成语塔防_需求文档_v2.0.md\u0060 —— V2.0 需求（最高优先级，含 V2.2 交互修订）","- \u0060UI_AI编程规格_v2.1.md\u0060 + \u0060config/ui-tokens.json\u0060（v2.2.0）—— UI 编程规格与机器可读 Token","","浏览器预览 DEV 构建暴露 \u0060window.__game\u0060 / \u0060window.__advance(秒)\u0060 / \u0060window.__render()\u0060 调试句柄，","供自动化测试在 rAF 被节流的环境中驱动对局。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"del","t":"# 成语合战（Idiom Defense）V2.0"},{"k":"add","t":"# 成语合战（Idiom Defense）"},{"k":"ctx","t":""},{"k":"ctx","t":"合成塔防 + 成语拼词的微信小游戏（V2.0：固定 20 波 + 30 名历史 Boss）。怪物沿 S 形道路分 20 波进攻，每打完 4 波获得 10 个新字块；玩家拼出成语召唤武将，拖到路旁随机生成的格位上布阵，同将同级拖动合成升阶（落位二选一）；扛过 20 波后击退本关 Boss（历史昏君/奸臣）即可通关。目标用户：中小学生（教育向，无内购、纯本地存档）。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 文档"},{"k":"ctx","t":""},{"k":"del","t":"- \u0060成语塔防_需求文档_v2.0.md\u0060 —— V2.0 需求（最高优先级，含 V2.2 交互修订）"},{"k":"del","t":"- \u0060UI_AI编程规格_v2.1.md\u0060 + \u0060config/ui-tokens.json\u0060（v2.2.0）—— UI 编程规格与机器可读 Token"},{"k":"add","t":"- [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md) —— 当前玩法与验收口径"},{"k":"add","t":"- [试玩指南](GUIDE.md) · [功能清单](FEATURES.md) · [架构设计](DESIGN.md) · [变更记录](CHANGELOG.md)"},{"k":"add","t":"- \u0060UI_AI编程规格_v2.1.md\u0060 + \u0060assets/resources/config/ui-tokens.json\u0060（v2.2.0）—— UI 编程规格与机器可读 Token"},{"k":"ctx","t":"- \u0060UI设计评审与优化方案_v2.1.md\u0060 —— UI 评审记录"},{"k":"ctx","t":"- \u0060成语塔防_V2.1_UI可视化.html\u0060 —— 五屏视觉参考（数值以 Token 为准）"},{"k":"ctx","t":"- \u0060成语塔防_需求文档_v1.0.md\u0060 / \u0060成语合战_详细设计_v1.0.md\u0060 —— V1.0 留档（名册/词库/拼词/合成规则沿用）"}]},{"start":81,"rows":[{"k":"ctx","t":"（HUD 84 / 战场 642 / 手牌 104 / 拼词 64 / 字块 320）；颜色经 \u0060tools/genTokens.ts\u0060 注入 CSS 变量，单一真源。"},{"k":"ctx","t":"Cocos 程序化参考组件 \u0060assets/scripts/cocos/IdiomGame.ts\u0060 保持官方类型检查通过；完整 UI 以浏览器预览为验收载体。"},{"k":"ctx","t":"Cocos 场景创建、组件挂载和微信真机验证仍需在编辑器中完成。"},{"k":"del","t":""},{"k":"del","t":"浏览器预览 DEV 构建暴露 \u0060window.__game\u0060 / \u0060window.__advance(秒)\u0060 / \u0060window.__render()\u0060 调试句柄，"},{"k":"del","t":"供自动化测试在 rAF 被节流的环境中驱动对局。"}]}]}}],"entryFields":[]},{"short":"9f0709d","subject":"feat: 0.1.0 发布检查第 1 次 REQ-20261218-002","config":[{"path":"package.json","status":"M","lines":{"added":["    \"test\": \"node --import tsx --test tests/ui/*.test.ts tests/ui/*.test.mjs tests/config/*.test.mjs tests/config/*.test.ts tests/bin/*.mjs\","],"removed":["    \"test\": \"node --import tsx --test tests/ui/*.test.ts tests/ui/*.test.mjs tests/config/*.test.mjs tests/bin/*.mjs\","],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":9,"rows":[{"k":"ctx","t":"    \"validate\": \"tsx tools/validateConfigs.ts\","},{"k":"ctx","t":"    \"gen\": \"tsx tools/genLevels.ts\","},{"k":"ctx","t":"    \"verify\": \"tsx tools/verifyLevels.ts\","},{"k":"del","t":"    \"test\": \"node --import tsx --test tests/ui/*.test.ts tests/ui/*.test.mjs tests/config/*.test.mjs tests/bin/*.mjs\","},{"k":"add","t":"    \"test\": \"node --import tsx --test tests/ui/*.test.ts tests/ui/*.test.mjs tests/config/*.test.mjs tests/config/*.test.ts tests/bin/*.mjs\","},{"k":"ctx","t":"    \"dev\": \"vite\","},{"k":"ctx","t":"    \"build\": \"vite build\","},{"k":"ctx","t":"    \"preview\": \"vite preview --host 0.0.0.0\","}]}]},"deps":{"added":[],"changed":[],"removed":[]}}],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":["package.json"],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261218-002/README.md","status":"M"},{"path":"agent-team-board/data/requirements/REQ-20261218-002/design.md","status":"M"}],"productDocs":[{"path":"AGENTS.md","status":"A"},{"path":"CHANGELOG.md","status":"A"},{"path":"DESIGN.md","status":"A"},{"path":"FEATURES.md","status":"A"},{"path":"GUIDE.md","status":"A"},{"path":"README.md","status":"M"}],"entryFields":[],"testCases":{"total":4,"invalidRefs":[]}}
```
