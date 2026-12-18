# 设计 — BUG-20261218-002 恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除）

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261218-001（fix 提交 04267d4 第 2 轮把 mrmime 从 devDependencies、package-lock.json 与 serve-preview.ts 一并移除，该移除不在 0018 登记明细内，属子代理自行扩大的范围；属主不认可，经 `atb list` 核验该单号真实存在）。

## 根因分析

1. 直接根因：BUG-20261218-001 处理 litenvi-node 1.2.0 升级引发的 lint 破损时，把「mrmime 在 devDependencies 被生产 bin 引用」误判为依赖面问题，用自研静态映射表替代第三方库并删除依赖——超出该单登记的修复范围。
2. 结构根因：mrmime 原声明在 devDependencies 属历史错位（生产 bin 消费的依赖应进 dependencies）；移除是朝「消除 lint error」方向走的最小阻力路径，而不是把声明挪到正确的作用域。属主决定后者：dependencies 精确声明 mrmime 2.0.1。
3. 口径根因（实测确认，处置经属主确认）：上一轮「registry 发布版会报无用运行时依赖」的说法属实——atb-eslint-plugin 1.2.0 发布版的依赖使用扫描只覆盖 js/mjs/cjs、工厂未接 TS 解析面，看不到 serve-preview.ts 的 import；该扫描的 TS 覆盖修复在插件仓 dev 的「未发布」段，尚未发版。主仓口径（本地开发目录链接）无此问题（实测 0 错 0 警，负向对照可复现该规则报错）。属主确认：接受 registry 口径该处 error 存续，本项目以依赖本地调试（主仓口径）为验收与合回口径，该 error 不影响本单。

## 方案

**开源选型（REQ-20260909-015）**：本单恢复使用既有开源库 mrmime 2.0.1（原移除版本，License MIT，仓库 https://github.com/lukeed/mrmime ，经 npm 依赖引入、不复制源码），符合白名单与引入方式要求。条目 licenses.md：mrmime 2.0.1 / npm dependencies / MIT / https://github.com/lukeed/mrmime 。（此前的静态映射表属于以自研替代可用开源库，本方案撤销之。）

1. scripts/serve-preview.ts 恢复 04267d4 之前的实现：`import { lookup } from 'mrmime'`，`response.setHeader('Content-Type', lookup(filename) || 'application/octet-stream')`，删除内联 f_MIME 表与 f_contentType。
2. package.json：dependencies 增加 `"mrmime": "2.0.1"`（精确版本），devDependencies 不放回；package-lock.json 经依赖安装同步（node_modules/mrmime 条目不标 dev）。
3. 测试：新增 tests/bin/serve-preview-mime-tests.mjs（Content-Type 行为，红→绿已验证）与 tests/config/package.test.mjs 新用例（清单/锁文件声明，红→绿已验证）。
4. lint：主仓口径目标态 0 错 0 警（已实测），为本单验收口径；registry 口径 1 error（已实测），属主已确认接受存续至插件发版升级后消除，不得改规则/配置/忽略项。

## 风险与边界

- registry 口径 1 error 在插件升级（含 TS 扫描修复的版本发布）前持续存在（属主已确认接受）：期间纯净环境 `npm install && npm test` 会因 pretest lint 失败。合回后复验由调度员 `atb deps debug` 重建本地链接（BUG-20261218-005），走主仓口径不受影响。
- 冲突提示：BUG-20261217-002 正重新实施，其改动涉及 package.json 与 tests/config/package.test.mjs；本单在后者只新增一个用例块（testManifestDeclaresMrmimeAsRuntimeDependency，插在 shebang 用例之前），合回时注意该文件与清单的同步。
- 版本口径：清单用例断言精确版本 2.0.1；如属主后续要求升级 mrmime，须同步更新该用例与锁文件。
- mrmime 2.0.1 engines 为 node>=10，项目要求 node>=22.12，无冲突。
