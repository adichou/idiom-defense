# BUG-20261218-002 恢复 serve-preview 对 mrmime 的依赖并移入 dependencies（撤销 BUG-20261218-001 中的移除）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T00:54:46.411Z

## 问题现象

属主不认可 BUG-20261218-001 第 2 轮移除 mrmime 的做法，要求保留该依赖。

现状：BUG-20261218-001 的 fix 提交 04267d4 把 scripts/serve-preview.ts 的 mrmime.lookup 换成了 bin 内静态扩展名映射表，并从 package.json 的 devDependencies 与 package-lock.json 中删除了 mrmime@2.0.1。该移除不在 0018 登记的 12 处明细内，是子代理自行扩大的范围。

移除的代价：serve-preview 只服务本项目构建输出，静态表看似够用，但映射面被砍到 21 个扩展名——mrmime 认识的大量类型（如 .mp4、.webm、.flac）会回落 application/octet-stream，浏览器无法按正确类型处理预览资源。

## 属主决定（2026-12-18）

mrmime 放进 dependencies，不放回 devDependencies。

原因：移除前 mrmime 位于 devDependencies，主仓口径 lint 对「生产 bin 引用 devDependencies 依赖」报 1 处 error（依赖作用域声明错位），所以不能原样放回；该依赖被生产 bin（scripts/serve-preview.ts）消费，按语义应进 dependencies。

## 复现步骤

1. 在 dev（含 04267d4）上查看 scripts/serve-preview.ts：Content-Type 由 bin 内静态映射表给出，未引用 mrmime。
2. 查看 package.json 与 package-lock.json：均无 mrmime。
3. 构建产物目录里放一个 .mp4 文件并 `idiom-defense serve <目录>`，请求该文件：Content-Type 为 application/octet-stream（mrmime 口径应为 video/mp4）。

## 预期行为

### EXPECT-01 serve-preview 的 Content-Type 映射恢复由 mrmime 提供

scripts/serve-preview.ts 恢复 `import { lookup } from 'mrmime'`，响应头 Content-Type 由 mrmime.lookup 给出（未知扩展名回落 application/octet-stream），去掉 0018 加入的内联静态扩展名映射表。可观察判定：serve 模式请求 .mp4 文件返回 video/mp4；.html 等常规类型保持 text/html 不回退。

### EXPECT-02 清单与锁文件把 mrmime 声明为运行时依赖

package.json 在 dependencies 中以精确版本声明 mrmime（2.0.1，恢复被移除的原依赖），devDependencies 不含 mrmime；package-lock.json 同步出现 node_modules/mrmime 条目且不标记 dev。

### EXPECT-03 全仓 lint 两种口径的结果如实记录并按属主确认的口径验收

- 主仓口径（atb-eslint-plugin、litenvi-node 为本地开发目录链接）：0 错 0 警。
- registry 口径（atb-eslint-plugin 1.2.0 发布版）：实测 1 error（`atb/no-unused-runtime-dependencies-in-package`）。属主已确认接受该 error 存续，见「属主答复」节；本项目验收与合回口径为主仓口径（依赖本地调试）。

## lint 两口径实测结果（2026-12-18，refine-1 实测）

「mrmime 进 dependencies 后 registry 发布版会报无用运行时依赖」的说法**实测成立**。四组全仓 lint（`eslint . --max-warnings 0`）真实运行结果：

| 组 | 清单/源码状态 | 插件装配 | 结果 |
| --- | --- | --- | --- |
| 主仓基线 | 当前 dev（无 mrmime） | 本地开发目录链接（主仓 node_modules） | 0 错 0 警 |
| 主仓目标态 | mrmime 进 dependencies + serve-preview 恢复 import | 同上（临时副本按主仓符号链接形态装配，另装 mrmime 2.0.1） | **0 错 0 警** |
| registry 基线 | 当前 dev（无 mrmime） | npm 安装 atb-eslint-plugin 1.2.0 发布版 | 0 错 0 警 |
| registry 目标态 | 同主仓目标态 | 同上 | **1 error**：`atb/no-unused-runtime-dependencies-in-package`——「依赖 mrmime 声明在 dependencies 但包内无任何导入」（package.json 1:1） |

原因与对照证据：

- 发布版 1.2.0 的依赖使用扫描只覆盖 `js|mjs|cjs`（`JS_EXT` 常量），看不到 serve-preview.ts 的 import；配置工厂也未接 TypeScript 解析面。TS 扫描修复已在本插件仓 dev 的「未发布」段（含伴生认定），尚未发版。
- 主仓口径的负向对照（同一清单，但 serve-preview 换回静态表、不 import mrmime）恰好报这 1 处 error——证明本地版插件的扫描确实覆盖 .ts 文件，主仓口径通过不是巧合。

## 验收说明

- AC-1（对应 EXPECT-01）：tests/bin/serve-preview-mime-tests.mjs 的 testPreviewBinContentTypeComesFromMrmime 在 dev 实测红（.mp4 回落 octet-stream）、在恢复 mrmime 的临时副本实测绿（.mp4 → video/mp4）。
- AC-2（对应 EXPECT-02）：tests/config/package.test.mjs 的 testManifestDeclaresMrmimeAsRuntimeDependency 在 dev 实测红、在恢复 mrmime + 锁文件同步的临时副本实测绿。
- AC-3（对应 EXPECT-03 主仓口径）：主仓目标态全仓 lint 0 错 0 警（已实测，见上表）；开发完成与合回后复跑确认。本条为本单 lint 的验收口径。
- AC-4（对应 EXPECT-03 registry 口径）：属主已确认接受该 1 error 存续（见「属主答复」节），不作为本单验收门槛；不得以改 lint 规则、配置或忽略项的方式消除该 error，等插件发布含 .ts 扫描修复的新版本并升级后自然消除。

## 属主答复（2026-12-18，refine hold 已结）

- q1（是否维持 mrmime 进 dependencies 并接受 registry 口径 1 处 error 存续）：「维持，mrmime 放在 dependencies。接受 registry 口径（atb-eslint-plugin 1.2.0 发布版）lint 的 1 处『无用运行时依赖』error 存续，等插件发布含 .ts 扫描修复的新版本并升级后消除。」属主补充：当前用的是 atb-eslint-plugin 的本地目录做调试，应该已经支持了 .ts 扫描；本项目以依赖本地调试为验收与合回口径，registry 口径的该处 error 不影响本单。
- q2（不接受时的备选）：不适用——q1 已选择维持，不采用「暂不恢复 mrmime」或其他处置。
- 期间影响：纯净环境 `npm install && npm test` 会因 pretest lint 挂在 package.json 这 1 处；合回后复验走调度员重建的本地链接（BUG-20261218-005），不受影响。

## 约束

- 不改 eslint 规则、配置与忽略项。
- 合回会改 package.json 与 package-lock.json，ATB 合回后复验会安装依赖并把本地调试链接换回 npm 版本（已登记 ATB 仓库 BUG-20261218-005）；本单合回后由调度员用 atb deps debug 重建链接再复测。

## 关联

- BUG-20261218-001：被撤销部分所在的条目，其余 lint 修复保留。
- BUG-20261217-002：停放分支也改了 package.json 与 tests/config/package.test.mjs，本单合回时注意同步冲突。本单在该文件只新增一个用例（testManifestDeclaresMrmimeAsRuntimeDependency，插在 shebang 用例之前、不改动既有用例），另新增独立文件 tests/bin/serve-preview-mime-tests.mjs（不与 002 冲突）。
