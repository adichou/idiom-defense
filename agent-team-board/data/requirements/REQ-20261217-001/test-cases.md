# 测试用例 — REQ-20261217-001 接入页面全局写入检查并收敛游戏测试观察接口

## 用例统计

- 本单新登记红灯用例 **3** 条（均在 `tests/config/eslint.config.test.mjs`，当前红灯、开发接线后转绿）：
  - SC-1 未登记旧入口挂回受管浏览器源码被 lint 检出（对应 SPEC-02）
  - SC-2 登记入口 t_idiomObservation 放行且旧名与新文件写入被拦（对应 SPEC-01）
  - SC-3 页面全局入口级别约束生效（对应 SPEC-03）
- 红灯性质（三条同型）：**断言红灯**——`node --test` 真实执行至 assert 失败（failureType=testCodeFailure）：`Linter.verify` 官方 API + 项目真实 ESLint 配置正常产出消息，当前工作区解析到的注册表 atb-eslint-plugin 1.2.0 尚无 `atb/no-unregistered-browser-global-export` 规则、目标消息为空即红灯；非缺依赖崩溃、非用例解析失败、非装配问题。`npm run lint`（--max-warnings 0）通过（0 错 0 警）。
- 红灯基线：`node --test tests/config/eslint.config.test.mjs` → 4 例 1 绿（既有守护 `testESLintConfig`，未改动）3 红（本单 SC-1/SC-2/SC-3）。
- 转绿条件（同一改动落地，缺一保持红灯）：① 插件升级/链接到含上游 REQ-20261217-001 规则的版本（主仓 node_modules 已由属主链接插件仓库本地目录）；② eslint.config.mjs 以 `browserGlobalEntries` 登记 `preview/main.ts × t_idiomObservation`；③ preview/main.ts 观察入口由 `__idiomObservation` 改名 `t_idiomObservation`；④ tests/ui 读取点同步（清单见「影响说明」）。转绿口径已按链接版插件逐断言实证（见影响说明「转绿口径实证」）。
- README 编号规格为 SPEC-01、SPEC-02、SPEC-03 三条（可由红灯用例映射的部分）；护栏与衔接口径（测试侧观察/种子仍有效、正式构建不暴露、BUG-20261217-002 衔接）不设编号规格，随 README 验收条件 3–5、场景登记（SCEN-4/5/6/8）与未覆盖范围（UC-1/UC-3/UC-4）跟踪。
- 未修改任何既有用例、package.json 与 lint 配置；preview 与业务源码零改动（改名与登记接线由开发实施）。
- 关联命令（ATB 合回前验证口径，.mjs 不带加载器）：`node --test --test-name-pattern '^<用例标题>$' tests/config/eslint.config.test.mjs` 逐条；整文件 `node --test tests/config/eslint.config.test.mjs`；全量 `npm test`；lint `npm run lint`。
- 用例影响：仅新增（3 条红灯），既有守护用例未改动；tests/ui 读取点同步清单见「影响说明」。

## 具体用例

### SPEC-01 页面全局写入集中登记

- SPEC-01 页面全局写入集中登记：preview 受管浏览器源码的自定义页面全局写入仅登记一项——文件 `preview/main.ts`、属性名 `t_idiomObservation`（原 `__idiomObservation` 双下划线无级别形态不予登记，须改名并同步测试侧读取点，清单见 test-cases.md 影响说明），登记用途「测试构建只读观察快照」，description 说明数据契约（BUG-20261217-001 SPEC-1：seed / rngLog / slot(index)，BUG-20261217-002 扩展 monsters()；只读、不预置结果）。登记落在项目 lint 配置 `eslint.config.mjs` 的 `createConfig({ browserDir: 'preview', browserGlobalEntries: [{ file, property, description }] })`，按「文件 + 精确属性名」逐条登记，不做目录级或属性名级粗放豁免；登记的入口在真实源码 lint 中不报错。`__idiomSeedOverride` 保持现名（浏览器源码只读，写入方在测试侧；改 t_ 名反触发生产消费 t_ 诊断）。登记能证明的只是「该写入已登记」，不替代只读契约本身（只读性由 BUG-20261217-001 的观察用例与测试侧规则继续把关）。
- 用例影响：登记未接线或未改名时红灯；前置条件为项目配置注册 ATB 插件、真实 preview/main.ts 源码可读。

##### SC-2 登记入口 t_idiomObservation 放行且旧名与新文件写入被拦

- 对应规格：SPEC-01。
- 输入与操作：真实项目 ESLint 配置（eslint.config.mjs 导出数组）经 `Linter.verify` 核验三件事——① 经 lite-fs 读取的真实 preview/main.ts 源码（文件名 `preview/main.ts`）；② 登记名 `t_idiomObservation` 的类型断言别名写入片段落在未登记文件名 `preview/field.ts`；③ 旧名 `__idiomObservation` 的类型断言别名写入片段落在登记文件名 `preview/main.ts` 本身。夹具不落盘。
- 预期：① 真实源码零条 `atb/no-unregistered-browser-global-export` error（登记入口放行——改名与登记缺一，此断言即红）；②③ 分别报 `unregisteredGlobalExport` error（登记按文件 + 精确属性名绑定；旧名不予登记，改名是硬约束）。
- 当前结果：红灯——预期 ② 断言失败（规则未接线，field.ts 无该规则消息）；预期 ① 当前因规则缺失平凡成立，接线后承担「登记放行」回归。
- 转绿条件：见用例统计「转绿条件」四项同一次落地。

```code-ref-js
{
  "path": "tests/config/eslint.config.test.mjs",
  "method": "testRegisteredObservationEntryIsAllowlisted"
}
```

### SPEC-02 未登记旧入口静态拦截（lint 回归）

- SPEC-02 未登记旧入口静态拦截（lint 回归）：`__game`、`__advance`、`__render` 保持不可用；受管浏览器源码（preview/）中以 window 别名（含 TypeScript 类型断言形态 `const w = window as unknown as {…}`）、点访问、静态方括号键、Object.assign、Object.defineProperty 任一形态挂回任一旧入口或新造登记外入口时，lint 回归以 error 报 `unregisteredGlobalExport`；属性名无法静态确定的写入（动态键等）报 `unstaticGlobalWrite` 并给出可操作指引。回归用真实项目配置经 ESLint 官方 API 执行，夹具不落盘。
- 用例影响：前置条件为项目配置注册 ATB 插件；规则未接线或任一形态漏检即红灯。

##### SC-1 未登记旧入口挂回受管浏览器源码被 lint 检出

- 对应规格：SPEC-02（覆盖验收条件 2「window 别名经类型断言挂回任一旧入口会失败」）。
- 输入与操作：9 条写入片段逐一经真实配置 lint——3 条旧入口的 TS 类型断言别名（`__game` / `__advance` / `__render`，虚拟文件名 preview/probe.ts）+ 4 条无类型标注的 JS 常见形态（JS 别名点写、方括号键、Object.assign、Object.defineProperty，preview/probe.mjs）+ 1 条新造入口（`__debugProbe` 点写）+ 1 条动态键写入（`window[key]`，preview/probe.mjs）。JS 片段必须纯 JS 形态：TS 类型标注会使 Espree 解析失败而漏检（本轮实证教训，已写入用例注释）。
- 预期：前 8 条片段报 `unregisteredGlobalExport` error，动态键片段报 `unstaticGlobalWrite` error（messageId 逐形态钉死）。
- 当前结果：红灯——首条「TS 类型断言别名挂回 __game」断言即失败（规则未接线，消息为空）。
- 转绿条件：同 SC-2 ①②；任一形态漏检则保持红灯并按形态定位规则缺口。

```code-ref-js
{
  "path": "tests/config/eslint.config.test.mjs",
  "method": "testUnregisteredLegacyEntriesAreFlagged"
}
```

### SPEC-03 页面全局入口级别约束

- SPEC-03 页面全局入口级别约束：登记入口沿用模块面 f_/i_/t_/无前缀同一套级别口径——f_ 前缀属性名、把 f_ 私有实现直挂全局、已登记句柄对象字面量顶层 f_ 成员键报 `filePrivateGlobalExport`；已登记句柄对象字面量顶层与句柄受众不符的 i_/t_ 成员报 `globalHandleLevelExceed`（无前缀成员随句柄不核级，PascalCase 键视为框架协议分派名不核级）；双下划线等未声明级别形态即使登记也不予登记，报 `unnamedLevelGlobalExport`；生产浏览器源码消费 t_ 入口（读取页面全局的 t_ 前缀属性）报 `testOnlyGlobalConsumed`，测试侧读取不在受检面。级别门槛在登记门槛之后，同一写入不叠加双报。
- 用例影响：前置条件同 SC-1；规则未接线或任一级别形态漏检即红灯。

##### SC-3 页面全局入口级别约束生效

- 对应规格：SPEC-03。
- 输入与操作：5 条片段逐一经真实配置 lint——① f_ 属性名挂全局（preview/probe.mjs）；② 登记入口 `t_idiomObservation` 直挂 f_ 私有实现（登记文件名 preview/main.ts）；③ t_ 句柄对象字面量顶层 i_ 成员越级（preview/main.ts）；④ 生产源码读取 t_ 入口（preview/probe.mjs）；⑤ 双下划线形态 `__debugProbe` 经「探针派生配置」登记后写入（preview/probe.ts；派生配置 = 真实配置仅替换规则 options 的 entries 为探针登记项，插件、解析面与全部规则块不变，用于验证「登记形态本身不豁免双下划线」）。
- 预期：①② 报 `filePrivateGlobalExport`；③ 报 `globalHandleLevelExceed`；④ 报 `testOnlyGlobalConsumed`；⑤ 报 `unnamedLevelGlobalExport`（messageId 逐形态钉死）。
- 当前结果：红灯——预期 ① 断言即失败（规则未接线，消息为空）。
- 转绿条件：同 SC-2 ①②（②③④ 依赖登记接线就位，⑤ 依赖规则版本就位）。

```code-ref-js
{
  "path": "tests/config/eslint.config.test.mjs",
  "method": "testGlobalEntryLevelConstraints"
}
```

## 场景登记

- SCEN-1 未登记旧入口经类型断言别名或常见写入形态挂回 preview 受管浏览器源码，lint 回归 error 拦截（对应：SPEC-02 SC-1）
- SCEN-2 登记入口 preview/main.ts 真实源码放行，同形写入到 preview/field.ts 仍拦截（对应：SPEC-01 SC-2）
- SCEN-3 确需新增观察入口：先登记（盘点表 + lint 配置）再接线，未登记先行的写入被 lint 拦截（对应：SPEC-01 SC-2）
- SCEN-4 接线后既有观察/种子 UI 用例（真实操作 + 页面时钟）不回归（处置：UC-4）
- SCEN-5 正式构建页面全局无任何测试入口且游戏可正常启动（处置：UC-1）
- SCEN-6 BUG-20261217-002 全迁移用例的观察读取仅经登记入口（处置：UC-3）
- SCEN-7 级别违规形态（f_ 挂全局、直挂 f_ 实现、句柄成员越级、生产消费 t_、双下划线登记）逐形态被规则按 messageId 检出（对应：SPEC-03 SC-3）
- SCEN-8 preview/main.ts 改名后 tests/ui 读取点全部同步到 `t_idiomObservation`，无「实施后测试侧还在读旧名字」遗漏（对应：SPEC-01 SC-2 预期 ③ 钉死旧名不予登记；同步清单见影响说明）

## 未覆盖范围

- **UC-1 正式构建守护用例（对应 README 验收条件 4）**：正式构建不暴露测试接口当前由 `import.meta.env.DEV` 门控满足（BUG-20261217-001 交付，观察与种子入口仅存在于开发构建），「正式构建不暴露」的分析期用例必然绿灯，无法形成本单断言红灯，按 v2 约定护栏用例不登记。生产构建守护用例（以 vite 正式构建产物起服务，断言页面全局无 `t_idiomObservation`、`__idiomSeedOverride`、`__game`、`__advance`、`__render` 且首页可开始守关）归开发随接线一并交付并登记。（结论：已答复——守护用例归开发阶段随接线一并交付；落实：README 验收条件 4、design.md 风险 4、SCEN-5 已记录口径）
- **UC-2 规则对无法静态确定的写入（动态键、运行时拼名）的诊断形态**：上游规则已定稿并实现（`unstaticGlobalWrite` 给出可操作指引），本单已按上一轮承诺把动态键形态补入 SC-1 片段清单（9 条片段覆盖）；更复杂的运行时拼名（跨函数传播、Reflect.set、Object.defineProperties 等）属上游声明的静态边界，不在本单断言面。（结论：已落实——动态键形态入 SC-1；静态边界保持上游口径）
- **UC-3 tests/export 剩余用例迁移与观察读取衔接（对应 README 验收条件 4 之外的衔接口径）**：迁移实施属 BUG-20261217-002 范围；该单验收时按 README 衔接口径复核其新增 UI 用例的观察读取仅经登记入口 `t_idiomObservation`，本单不预写对方用例。（结论：不处理——归属明确；落实：SCEN-6 已记录衔接口径）
- **UC-4 既有观察/种子用例回归护栏（对应 README 验收条件 3）**：tests/ui/migration-red.test.mjs 的 `testMergeChainObservationSnapshot`（真实拼词/上阵/拖拽合成 + 页面时钟，经登记入口读观察快照）、`testSeededRunObservation`（真实操作 + 固定种子 + 快照回传）与 tests/ui/general-stats.test.ts 的观察调用用例已提供同等证据；lint 接入与改名不改变这些用例「真实操作 + 页面时钟」的设计，开发随改名同步其读取点后以全量 `npm test` 复核（SCEN-8）。（结论：不处理——既有证据充分；落实：README 验收条件 3、SCEN-4/SCEN-8 已记录口径）

## 影响说明（既有用例反查与读取点同步清单）

- 本单改动面（规则 ID 定稿 `atb/no-unregistered-browser-global-export`、登记方式定稿 `createConfig({ browserDir, browserGlobalEntries })`、入口改名 `__idiomObservation → t_idiomObservation`）触发的**测试侧读取点同步清单**（开发随接线一并修改，避免实施后测试侧还在读旧名字；grep `tests/` 全目录反查，命中点全列）：
  - `tests/ui/migration-red.test.mjs:84`——`globalThis.__idiomObservation ?? null`（快照读取）；
  - `tests/ui/migration-red.test.mjs:91`——`globalThis.__idiomObservation`（slot 读取）；
  - `tests/ui/migration-red.test.mjs:116`、`:209`——断言消息字符串中的旧名（同步文案）；
  - `tests/ui/migration-red.test.mjs:8`、`:12`、`:13`、`:87`——注释中的旧名（同步文案）；
  - `tests/ui/general-stats.test.ts:45-46`——类型断言读取 `__idiomObservation?.slot(0)`（类型标注键名 + 读取点同步改名）；
  - `tests/config/eslint.config.test.mjs`——本单用例文件，已按定稿口径改写（上轮引用块全部替换，属本轮新登记）。
  - **不改**：`tests/ui/migration-red.test.mjs:180`、`:210` 与 preview/main.ts:205 的 `__idiomSeedOverride`——测试侧写入、浏览器源码只读，保持现名（改名反而触发 `testOnlyGlobalConsumed`，见 SPEC-01 说明）。
- 生产侧同步点（开发实施，本单未动源码）：`preview/main.ts` DEV 分支的类型断言键与写入（现 1188-1194、1225 行附近）改名 `t_idiomObservation`；`eslint.config.mjs` 的 `createConfig` 增加 `browserGlobalEntries: [{ file: 'preview/main.ts', property: 't_idiomObservation', description: '测试构建只读观察快照：回传本局种子 seed、有界 RNG 记录 rngLog、格位武将快照 slot(index) 与敌军快照 monsters()，只读、不预置结果' }]`（`browserDir: 'preview'` 已在位）。
- `tests/` 其余文件反查依据：`grep -rln "__idiomObservation|__idiomSeedOverride" tests/` 仅命中上述三个文件；tests/ui 其余用例不读观察入口、不 import preview 源码，不受 lint 接入影响 → 不受影响，保留不改。
- 既有守护 `testESLintConfig`（tests/config/eslint.config.test.mjs）未改动，本轮实测 ok。
- **预存红灯（与本单无关，不修不掩盖）**：`tests/config/package.test.mjs` `testRuntimeBinExecutorAcceptsServePreviewShebang` 在注册表 litenvi-node 1.2.0 下红灯（bin 执行器仅认标准 Node shebang 或 #!/bin/sh）。本轮复核 4 绿 1 红，与上一轮记录一致；源于 commit eb88435 的依赖方式切换，先于本单存在，如需修复另立条目处理。
- **与 BUG-20261217-003 的边界（属主裁定）**：preview/main.ts:1228 的未登记报错归本单处理，本单合回后主仓口径 lint 回到 0 错 0 警；BUG-20261217-003 自己负责它删除 src/index.ts 后暴露的 PuzzleDeps 死导出。其停放工作区（package.json、src/index.ts、tsconfig.json、assets/scripts/puzzle/PuzzleCore.ts、根 README.md 的改动）与本单不重叠，本单未触碰。
- **当前 dev 口径实锤（主仓，node_modules 链接插件仓库本地目录）**：`npx eslint preview/main.ts` → 1 error：`preview/main.ts 1228:5  error  '__idiomObservation' 未登记为页面全局入口…测试专用入口须以 t_ 前缀命名  atb/no-unregistered-browser-global-export`。这正是本单红灯用例要钉死并转绿的现状。
- **转绿口径实证（本轮分析完成，链接版插件 /Users/adichou/Documents/src/atb-eslint-plugin dev 功能提交 eec1b75）**：以插件 `createConfig` 按项目形态装配（`browserDir: 'preview'` + 登记 `t_idiomObservation`），对 SC-1/SC-2/SC-3 的全部 17 条断言片段逐条验证——预期 messageId 全部命中；并做改名模拟：主仓真实 main.ts 全量替换 `__idiomObservation → t_idiomObservation` 后 lint 零该规则消息，且全 preview 目录（main.ts / sound.ts / art.ts / field.ts / env.d.ts）无其他自定义页面全局写入被检出——证明「改名 + 登记」实施后三条红灯用例整体转绿、`npm run lint` 回到 0 错 0 警。
- 本轮执行记录（工作区，注册表 1.2.0，红灯基线）：`npm run lint` → 0 错误 0 警告（通过）；`node --test tests/config/eslint.config.test.mjs` → 4 例 1 绿 3 红；逐条 ATB 口径——
  - `node --test --test-name-pattern '^登记入口 t_idiomObservation 放行且旧名与新文件写入被拦$' tests/config/eslint.config.test.mjs` → not ok（AssertionError：field.ts 无目标规则消息，failureType=testCodeFailure）；
  - `node --test --test-name-pattern '^未登记旧入口挂回受管浏览器源码被 lint 检出$' tests/config/eslint.config.test.mjs` → not ok（AssertionError：首条类型断言片段无目标规则消息，failureType=testCodeFailure）；
  - `node --test --test-name-pattern '^页面全局入口级别约束生效$' tests/config/eslint.config.test.mjs` → not ok（AssertionError：f_ 属性名片段无目标规则消息，failureType=testCodeFailure）；
  - `node --test tests/config/package.test.mjs` → 4 绿 1 红（预存红灯，与本单无关）。
