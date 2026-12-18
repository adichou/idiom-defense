# 设计 — REQ-20261217-001 接入页面全局写入检查并收敛游戏测试观察接口

> 由 Agent 在 /dev 开发前补充，人可随时批注。本版为第 2 轮分析（上游规则已定稿实现后的接入口径）。

## 背景

游戏预览页 preview/ 是全部浏览器 UI 测试的真实入口。BUG-20261217-001 已收敛页面全局：唯一确有需要的自定义写入是测试构建只读观察快照 `__idiomObservation`（preview/main.ts，`import.meta.env.DEV` 分支），测试侧经 page.evaluate 写 `__idiomSeedOverride` 固定种子，旧的 `__game` / `__advance` / `__render` 开发句柄已删除。

上游 atb-eslint-plugin REQ-20261217-001 已定稿并实现：规则 `atb/no-unregistered-browser-global-export`（属主 2026-12-18 定名，插件 dev 功能提交 eec1b75），`createConfig` 新增 `browserGlobalEntries`（缺省 []，配置 `browserDir` 时在 JS/TS 浏览器目录专属块以 error 接线）。本项目主仓 `node_modules/atb-eslint-plugin` 已由属主符号链接到插件仓库本地目录（依赖本地调试，属主选定的验收与合回口径），规则已在 dev 生效：`npm run lint` 恰有 1 处 error——`preview/main.ts:1228:5 '__idiomObservation' 未登记为页面全局入口…测试专用入口须以 t_ 前缀命名`，挡住所有条目合回。本单把它收敛掉。

## 方案

（技术选型、接口设计、影响面；**接线由开发实施，本单分析不改业务源码与 lint 配置**）

1. **依赖就位（顺序硬约束，随接线同一改动落地）**：保持主仓 node_modules/atb-eslint-plugin 指向插件仓库本地目录（属主选定口径）；同步 package.json / 锁文件与工作区依赖，保证 eslint.config.mjs、tests/config/eslint.config.test.mjs 及合回验证环境都解析到含规则的同一版本。`createConfig` 对未知入参抛 TypeError——`browserGlobalEntries` 参数传入前插件必须就位，否则配置加载即失败、全仓 lint/test 阻塞；不能先用新参数名配旧版本（上一轮风险 2 的教训沿用）。
2. **入口改名（preview/main.ts，DEV 分支内）**：`__idiomObservation` → `t_idiomObservation`——类型断言键（1188-1194 行附近）与写入（1225 行附近）同步改名；数据契约不变（seed / rngLog / slot(index)，BUG-20261217-002 扩展 monsters()）。`__idiomSeedOverride` **保持现名**：浏览器源码对它只读，写入方在测试侧不在受检面；改 t_ 名反而让 preview/main.ts 的读取触发 `testOnlyGlobalConsumed`。
3. **登记接线（eslint.config.mjs）**：`createConfig` 调用增加：
   `browserGlobalEntries: [{ file: 'preview/main.ts', property: 't_idiomObservation', description: '测试构建只读观察快照：回传本局种子 seed、有界 RNG 记录 rngLog、格位武将快照 slot(index) 与敌军快照 monsters()，只读、不预置结果' }]`
   （`browserDir: 'preview'` 已在位）。登记按文件 + 精确属性名绑定：其他文件写同名属性、旧名写回登记文件均照报。
4. **测试侧读取点同步**（清单与行号见 test-cases.md 影响说明）：tests/ui/migration-red.test.mjs（读取点 2 处 + 断言消息与注释文案）、tests/ui/general-stats.test.ts（类型断言键 + 读取点）；断言集合与「真实操作 + 页面时钟」设计不变。
5. **接线后验证口径**：`npm run lint` 0 错误 0 警告（主仓与工作区同口径，BUG-20261217-003 裁定随本单合回解除）；本单三条红灯用例转绿；tests/ui 既有观察用例不回归；`npm test` 通过（package.test.mjs 的 shebang 预存红灯除外，与本单无关）。

**验证方式（本单分析已交付的红灯用例）**

- tests/config/eslint.config.test.mjs 三条红灯用例（SC-1 / SC-2 / SC-3）：ESLint 官方 API（`Linter.verify`）+ 项目真实配置数组，夹具为不落盘的虚拟 preview 文件名（probe.ts / probe.mjs / field.ts / main.ts 名），不改业务源码、不给 `npm run lint` 增加噪音；messageId 逐形态钉死（unregisteredGlobalExport / unstaticGlobalWrite / filePrivateGlobalExport / globalHandleLevelExceed / testOnlyGlobalConsumed / unnamedLevelGlobalExport）。
- 级别约束的「双下划线形态即使登记也不予登记」用**探针派生配置**验证：以真实配置为基础仅替换规则 options 的 entries 为探针登记项（插件、解析面与全部规则块不变）——项目登记面永远不会登记双下划线形态，该形态只能这样钉死。
- **转绿口径实证（本轮已完成）**：用链接版插件按项目形态装配配置，对三条用例的全部 17 条断言片段逐条验证 messageId 全部命中；主仓真实 main.ts 做 `__idiomObservation → t_idiomObservation` 全量替换模拟后 lint 零该规则消息，且全 preview 目录无其他自定义写入被检出——「改名 + 登记」实施后三条用例整体转绿、lint 回到 0 错 0 警。
- 运行时护栏（观察/种子仍有效、正式构建不暴露，README 验收条件 3/4）由既有 tests/ui 用例与开发交付的正式构建守护覆盖，本单分析不新增运行时用例。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

**本单结论**：无新增开源库。检测能力完全复用既有 devDependency `atb-eslint-plugin`（MIT，本机源码仓
/Users/adichou/Documents/src/atb-eslint-plugin，上游条目 REQ-20261217-001 已实现待收尾），仅做版本落地与配置登记；
不复制其源码进本仓，licenses.md 不适用。

## 风险与边界

1. **依赖落地与接线必须同一次改动（关键路径）**：`createConfig` 对未知入参（如 `browserGlobalEntries`）抛 TypeError——参数先于插件就位会让配置加载失败、全仓 lint/test 阻塞；插件就位但登记未接线则 SC-2 预期 ① 保持红灯（观察入口未登记）。工作区（合回验证环境）的依赖解析必须与主仓口径一致（含规则版本），否则合回验证时用例环境与 dev 口径漂移。
2. **主仓与注册表产物差异**：注册表 1.2.0 tarball 无该规则（工作区当前解析到它，是本单红灯基线的来源）；主仓 node_modules 为属主链接的插件仓库本地目录（含规则）。开发落地时以「含上游 REQ-20261217-001 的版本」为准统一两仓解析，不参照注册表 1.2.0 的旧能力推断规则行为。
3. **JS 夹具形态陷阱（本轮实证教训）**：`.mjs` 虚拟片段若带 TS 类型标注（如 `(): void => {}`），Espree 解析失败、规则不执行，断言红灯是「假红」且实施后永不转绿——SC-1 的 JS 片段已全部用纯 JS 形态并写入用例注释；新增片段时沿用该口径。
4. **正式构建守护归开发**：正式构建不暴露测试接口当前由 DEV 门控满足（BUG-20261217-001 已交付），本单分析阶段无法对「已满足的行为」产出红灯；守护用例（构建产物页面全局断言，断言清单含改名后的 `t_idiomObservation`）由开发随接线一并交付并登记（见 test-cases.md UC-1）。
5. **预存红灯（与本单无关）**：tests/config/package.test.mjs 的 `testRuntimeBinExecutorAcceptsServePreviewShebang` 在注册表 litenvi-node 1.2.0 下红灯（bin 执行器仅认标准 Node shebang 或 #!/bin/sh，拒绝 serve-preview 的 `#!/usr/bin/env -S node --experimental-strip-types`）。本轮复核 4 绿 1 红，与上一轮记录一致；源于 commit eb88435 的依赖方式切换，本单不修、不掩盖；如需修复应另立条目处理 litenvi-node 上游或 shebang 形态。
6. **衔接边界（属主裁定）**：preview/main.ts:1228 的未登记报错归本单处理，本单合回后主仓口径 lint 回到 0 错 0 警；BUG-20261217-003 负责其删除 src/index.ts 后暴露的 PuzzleDeps 死导出，其停放工作区（package.json、src/index.ts、tsconfig.json、assets/scripts/puzzle/PuzzleCore.ts、根 README.md）与本单不重叠。BUG-20261217-002 全迁移用例的观察读取仅经由登记入口 `t_idiomObservation`（README 衔接口径与 test-cases.md SCEN-6/UC-3）。
