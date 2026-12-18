# REQ-20261217-001 接入页面全局写入检查并收敛游戏测试观察接口

- 状态：accepted（第 2 轮分析；第 1 轮因上游规则未就绪受阻，开发零改动退回）
- 创建：2026-12-17T01:33:16.122Z

## 描述

上游 atb-eslint-plugin 的 REQ-20261217-001 已定稿并实现：规则定名 `atb/no-unregistered-browser-global-export`（属主 2026-12-18 定名，插件仓库 dev 功能提交 eec1b75），配置工厂新增 `browserGlobalEntries` 登记清单。本项目主仓的 `node_modules/atb-eslint-plugin` 已由属主链接到插件仓库本地目录（依赖本地调试，属主选定的验收与合回口径），规则已在 dev 生效——当前 dev 口径 `npm run lint` 恰有 1 处 error：`preview/main.ts:1228:5 '__idiomObservation' 未登记为页面全局入口…测试专用入口须以 t_ 前缀命名`，挡住所有条目的合回。本单把它收敛掉：登记唯一确有需要的观察入口（按 t_ 前缀改名）、守住旧入口不挂回、验证级别约束生效。

### 验收条件

1. 盘点 preview 下页面全局写入。集中登记确有需要的观察入口（改名 `t_idiomObservation` 后登记），同步测试侧读取点。核对测试侧种子装配和观察调用仍有效。
2. 保持 `__game`、`__advance` 和 `__render` 不可用。用实际 lint 回归验证 window 别名经类型断言挂回任一旧入口会失败。
3. 验证级别约束生效：测试专用入口不以 t_ 开头（含双下划线形态登记）、把 f_ 私有实现挂上全局、生产代码消费 t_ 入口，均被规则报错。UI 用例用真实操作改变游戏状态，使用页面时钟推进。验证启动、属性观察和正式构建不暴露测试接口。与 BUG-20261217-002 的 UI 全迁移验收衔接。

## 背景

游戏预览页（preview/）是全部浏览器 UI 测试的真实入口：无头 lite-browser 打开 `idiom-defense serve` 服务的页面，用页面虚拟时钟推进，经真实点击、拖拽驱动游戏。BUG-20261217-001 已交付测试构建双入口并收敛了历史遗留的开发句柄：

- `__idiomObservation`（preview/main.ts，`import.meta.env.DEV` 分支内挂载）：只读观察快照，返回本局种子 seed、有界 RNG 原始返回记录 rngLog（≤200、值域 [0,1)）和格位武将快照 slot(index)（BUG-20261217-002 又扩展了敌军快照 monsters()）；
- `__idiomSeedOverride`（仅由测试侧 page.evaluate 写入，preview/main.ts 只读）：进关前固定本局种子；
- 旧的 `__game`、`__advance`、`__render` 开发句柄（曾在开发构建把 GameController 实例与推进、重绘方法经 window 别名 `w` 挂出）已随 BUG-20261217-001 删除。

上游规则把「向页面全局写自定义接口」视为模块导出面之外的另一种导出面，按「文件 + 精确属性名」登记合法入口（`entries`，每项 file / property / description 必填），登记入口沿用模块面 f_/i_/t_/无前缀同一套级别口径：测试专用入口必须以 t_ 开头，双下划线等无级别形态不予登记，f_ 私有实现任何形态不得上全局，生产浏览器源码不得消费 t_ 入口。

### preview 页面全局写入盘点（验收条件 1，含本单改名决定）

| 位置 | 写入形态 | 生效构建 | 结论 |
| --- | --- | --- | --- |
| preview/main.ts（DEV 分支，`const w = window as unknown as {…}; w.__idiomObservation = {…}`） | 别名 + 类型断言点写入 | 仅测试构建 | 唯一确有需要的自定义写入：**改名 `t_idiomObservation` 后登记**为本单唯一合法入口（SPEC-01；双下划线形态不予登记，SC-2 预期 ③ 钉死） |
| preview/main.ts（DEV 分支读取 `window.__idiomSeedOverride`） | 生产源码只读，写入方是测试侧 page.evaluate | 仅测试构建 | 读取不属写入检查面，**保持现名不改**：若改 t_ 前缀，preview/main.ts 的读取反会报 `testOnlyGlobalConsumed`（SPEC-03） |
| preview/main.ts、preview/sound.ts 其余 `window.*` | setTimeout / setInterval / addEventListener / matchMedia / visualViewport / innerWidth 等标准浏览器 API 调用 | 全部构建 | 浏览器内置 API（globals.browser 清单），非自定义接口发布，不登记 |
| preview/art.ts、preview/field.ts、preview/env.d.ts、preview/index.html | 无自定义页面全局写入（index.html 仅 module script 标签，无内联全局） | — | 无需登记 |
| scripts/serve-preview.ts | Node 宿主进程，非页面源码 | — | 不属页面全局写入检查面 |

## 痛点

1. 测试侧规则（如 no-observation-data-write-in-test）能约束测试代码对观察入口的读写，但拦不住生产源码重新把内部对象挂到 window：历史上 `__game`、`__advance`、`__render` 就是这样挂出来的，删除后没有静态防线，回归只能靠人眼翻代码。
2. 观察入口若各自散落挂载，审计「页面上到底暴露了什么」只能全库搜索；没有集中登记，就无法区分「登记过的合法观察快照」和「漏删的测试后门」。
3. 正式构建若泄漏测试接口，玩家环境会暴露内部状态；目前没有用例或流程对「正式构建不暴露测试接口」给出证据。
4. （本轮新增）上游规则生效后，`__idiomObservation` 的双下划线命名与「未登记」状态使 dev 口径 lint 常驻 1 处 error，挡住所有条目的合回——本单是解开它的钥匙。

## 规格

- SPEC-01 页面全局写入集中登记：preview 受管浏览器源码的自定义页面全局写入仅登记一项——文件 `preview/main.ts`、属性名 `t_idiomObservation`（原 `__idiomObservation` 双下划线无级别形态不予登记，须改名并同步测试侧读取点，清单见 test-cases.md 影响说明），登记用途「测试构建只读观察快照」，description 说明数据契约（BUG-20261217-001 SPEC-1：seed / rngLog / slot(index)，BUG-20261217-002 扩展 monsters()；只读、不预置结果）。登记落在项目 lint 配置 `eslint.config.mjs` 的 `createConfig({ browserDir: 'preview', browserGlobalEntries: [{ file, property, description }] })`，按「文件 + 精确属性名」逐条登记，不做目录级或属性名级粗放豁免；登记的入口在真实源码 lint 中不报错。`__idiomSeedOverride` 保持现名（浏览器源码只读，写入方在测试侧；改 t_ 名反触发生产消费 t_ 诊断）。登记能证明的只是「该写入已登记」，不替代只读契约本身（只读性由 BUG-20261217-001 的观察用例与测试侧规则继续把关）。
- SPEC-02 未登记旧入口静态拦截（lint 回归）：`__game`、`__advance`、`__render` 保持不可用；受管浏览器源码（preview/）中以 window 别名（含 TypeScript 类型断言形态 `const w = window as unknown as {…}`）、点访问、静态方括号键、Object.assign、Object.defineProperty 任一形态挂回任一旧入口或新造登记外入口时，lint 回归以 error 报 `unregisteredGlobalExport`；属性名无法静态确定的写入（动态键等）报 `unstaticGlobalWrite` 并给出可操作指引。回归用真实项目配置经 ESLint 官方 API 执行，夹具不落盘。
- SPEC-03 页面全局入口级别约束：登记入口沿用模块面 f_/i_/t_/无前缀同一套级别口径——f_ 前缀属性名、把 f_ 私有实现直挂全局、已登记句柄对象字面量顶层 f_ 成员键报 `filePrivateGlobalExport`；已登记句柄对象字面量顶层与句柄受众不符的 i_/t_ 成员报 `globalHandleLevelExceed`（无前缀成员随句柄不核级，PascalCase 键视为框架协议分派名不核级）；双下划线等未声明级别形态即使登记也不予登记，报 `unnamedLevelGlobalExport`；生产浏览器源码消费 t_ 入口（读取页面全局的 t_ 前缀属性）报 `testOnlyGlobalConsumed`，测试侧读取不在受检面。级别门槛在登记门槛之后，同一写入不叠加双报。

以上三条是本单可由红灯用例映射的编号规格（分析阶段登记红灯，接线后转绿）。以下三项护栏与衔接口径不设编号规格——当前实现已满足或属流程约定，无法形成断言红灯，随验收条件与场景登记跟踪（见下方验收条件 3–5、test-cases.md 场景登记与未覆盖范围）：

- 测试侧种子装配与观察调用仍有效：lint 接入与改名不改变测试构建运行行为——既有 UI 用例继续以真实操作（点击、拖拽、拼词）改变游戏状态、用页面时钟推进时间，并继续经由登记入口读取观察快照与固定种子（tests/ui/migration-red.test.mjs 两例样板、tests/ui/general-stats.test.ts 为既有证据；读取点随改名同步，见 SCEN-8）。
- 正式构建不暴露测试接口：vite 正式构建（`import.meta.env.DEV = false`）产物的页面全局不存在 `t_idiomObservation`、`__idiomSeedOverride`、`__game`、`__advance`、`__render`，游戏正常启动；当前实现已由 DEV 门控满足（BUG-20261217-001 交付），本单补守护证据并保持不回归。
- 与 BUG-20261217-002 衔接：该单（export 用例全迁移为浏览器 UI 测试）验收时，其新增 UI 用例同样遵守「真实操作改变状态 + 页面时钟推进」，观察读取仅经由登记入口 `t_idiomObservation`，不得新增未登记测试接口。

### 异常流程

- 登记外写入（含把观察入口写到其他文件、旧名 `__idiomObservation` 写回登记文件、或新造 `__debugProbe` 之类入口）：lint 报 `atb/no-unregistered-browser-global-export` 错误，`npm run lint`（--max-warnings 0）失败，合入被拦（SPEC-02，SC-1 / SC-2 预期 ②③）。
- 级别违规（f_ 实现上全局、句柄成员越级、生产消费 t_、双下划线形态登记）：lint 按对应 messageId 报 error，合入同样被拦（SPEC-03，SC-3）。
- 确需新增观察入口时：先在本 README 盘点表与 lint 配置登记表同步登记（写明文件、属性名、用途、生效构建），再接线源码；未登记先行的写入同样被 lint 拦截（SPEC-01 流程约定）。
- 测试侧误用（试图经 page.evaluate 写 `t_idiomObservation` 或预置结果）：由既有测试侧规则拦截，不属于本单登记范围；本单登记不放宽任何测试侧规则。

### 界面设计

本单不改变玩家可见界面。界面面在于「测试构建与正式构建的页面全局入口差异」如何被开发者与评审直观核对，交互演示见 [ui-demo.html](./ui-demo.html)（内联 CSS/JS，无外网依赖、无构建步骤）：

- 布局：三区自上而下——①登记表（文件 × 属性名 × 用途 × 生效构建，默认仅 `preview/main.ts × t_idiomObservation × 测试构建只读观察快照`，并标注旧名 `__idiomObservation` 不予登记）；②源码片段选择器（下拉切换 12 种写入形态：登记入口、未登记同形写入、旧入口挂回 7 形态、动态键、级别违规 3 形态、标准浏览器 API 对照）与「运行 lint 回归」按钮；③结果面板（逐条显示放行 / 拦截 / 不属检查面与原因）。
- 交互与状态反馈：正常态——登记入口写入显示绿色「放行（已登记）」，标准 API 调用显示灰色「不属检查面」；异常态——未登记写入与级别违规显示红色「拦截」并列出规则 ID、messageId、文件与属性名；构建切换——「测试构建 / 正式构建」开关切换后，正式构建侧所有测试入口显示「不可用」，旧入口 `__game` 等在两种构建下都显示「已移除」。
- 演示数据与真实登记表一致，仅用于评审直观核对，不参与任何测试执行。

#### 界面展示

可交互演示：[ui-demo.html](./ui-demo.html)（对应 SPEC-01 / SPEC-02 / SPEC-03 的登记、拦截与级别约束行为，及正式构建入口差异的直观核对）。

### 验收条件（可验证口径，承接上方描述的验收条件 1–3）

1. 盘点表（本 README）与实施后源码一致：preview 下自定义页面全局写入仅 `preview/main.ts` 的 `t_idiomObservation` 一处（由 `__idiomObservation` 改名而来）；登记表集中写在 lint 配置 `browserGlobalEntries`（SPEC-01，SC-2）。
2. lint 回归可复现拦截：在 preview 任一受管浏览器源码以 window 别名（含类型断言）挂回 `__game` / `__advance` / `__render` 任一旧入口、或以方括号 / Object.assign / Object.defineProperty / 新造入口写登记外属性，`npm run lint` 失败并给出 `unregisteredGlobalExport` 诊断，动态键写入给出 `unstaticGlobalWrite` 诊断（SPEC-02，SC-1）；级别违规五形态按对应 messageId 检出（SPEC-03，SC-3）；登记入口 `preview/main.ts` 真实源码 lint 无该规则消息（SPEC-01，SC-2 预期 ①）。
3. 测试侧种子装配与观察调用仍有效：preview/main.ts 改名后 tests/ui 读取点全部同步（清单见 test-cases.md 影响说明，SCEN-8），tests/ui/migration-red.test.mjs 与 general-stats 观察用例全绿，UI 用例仍为真实操作 + 页面时钟（护栏口径，见场景登记 SCEN-4 与未覆盖范围 UC-4）。
4. 正式构建不暴露测试接口且有守护证据、可正常启动（护栏口径；守护用例由开发随接线交付，见未覆盖范围 UC-1）。
5. `npm run lint`（0 错误 0 警告）与 `npm test` 通过。按属主对相邻条目 BUG-20261217-003 的裁定：preview/main.ts:1228 的未登记报错归本单处理，**本单合回后主仓口径 lint 必须回到 0 错 0 警**（BUG-20261217-003 自己负责它删除 src/index.ts 后暴露的 PuzzleDeps 死导出）；tests/config/package.test.mjs 的 bin shebang 用例为预存红灯（litenvi-node 1.2.0 执行器限制，与本单无关），不因本单扩大或掩盖。

## 验收标准

- [ ] preview/main.ts 观察入口改名 `t_idiomObservation` 并在 eslint.config.mjs `browserGlobalEntries` 登记（file + property + description），盘点表与源码一致、登记项唯一且集中（SPEC-01）
- [ ] 登记入口真实源码放行；同形写入到其他受管浏览器文件、旧名 `__idiomObservation` 写回登记文件均被拦截（SPEC-01，SC-2）
- [ ] lint 回归：旧入口挂回 8 形态 + 动态键写入被 `atb/no-unregistered-browser-global-export` 以 error 检出（SPEC-02，SC-1）
- [ ] 级别约束五形态（f_ 挂全局、登记入口直挂 f_ 实现、句柄 i_ 成员越级、生产消费 t_、双下划线登记）按 messageId 检出（SPEC-03，SC-3）
- [ ] tests/ui 读取点全部同步到 `t_idiomObservation`（清单见 test-cases.md 影响说明），既有观察与种子 UI 用例全绿，仍为真实操作 + 页面时钟（验收条件 3，SCEN-8）
- [ ] 正式构建产物页面无测试全局入口且游戏可正常启动，守护证据随接线交付（验收条件 4）
- [ ] 本单合回后主仓口径 `npm run lint` 回到 0 错 0 警（属主对 BUG-20261217-003 的裁定）；BUG-20261217-002 验收时复核其用例的观察读取路径仅经登记入口（SCEN-6）

## 待确认

- ~~上游规则最终规则 ID 与登记参数形态~~ **已定稿（2026-12-18）**：规则 ID `atb/no-unregistered-browser-global-export`，登记参数 `createConfig({ browserDir, browserGlobalEntries })`（entries 每项 file / property / description 必填），插件仓库 dev 功能提交 eec1b75 已实现并经本轮转绿口径实证。
- 依赖落地形态：主仓 node_modules/atb-eslint-plugin 已由属主链接到插件仓库本地目录（验收与合回口径）；开发随接线同步 package.json / 锁文件与工作区依赖，保证工作区与合回验证环境解析到同一含规则版本——`eslint.config.mjs` 传 `browserGlobalEntries` 前插件必须就位，否则 createConfig 对未知入参抛 TypeError、全仓 lint/test 阻塞（顺序硬约束，见 design.md 风险 1）。上游正式发版后回填版本号，不阻塞本单实施。
