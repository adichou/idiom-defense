# 设计 — BUG-20261218-001 litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：未定位（排查过程：破损由两个独立引入点叠加暴露，均为 git 直查的可定位提交，但无法归属到单一 REQ/BUG 编号的已登记交付——① atb-eslint-plugin 1.2.0 与 lint 规则集接入于 commit f388cc0「chore: lint 规则接入与内核导出分级」（2026-12-16，REQ-20261216-001 工作流分支包含该提交）；② litenvi-node 依赖方式由 `file:../litenvi-node` 本地链接切换为 `1.2.0` 发布版于 commit eb88435「fix: 更改 litenvi-node 的依赖方式」（2026-12-17，提交序列位于 BUG-20261217-003 工作流创建条目与条目文档提交之间；切换后发布版不含本地源码才有的 lite-timer 模块）。两提交 author 均为仓库属主（人工操作线索），无法从提交信息定位到已登记条目编号，故按规则写「未定位」并留排查线索；BUG-20261217-002 的 UC-4 留档与本单登记同源。

## 根因分析

12 处预存 error 分三类机制：

1. **入口规则 9 处**（battle.test.ts ×3+1、merge.test.ts ×3、puzzle.test.ts ×2）：atb-eslint 1.2.0 的 `no-undeclared-entry-in-test` / `no-unmocked-litenvi-in-test` 规则启用时，tests/ui 三份**既有** .ts 用例仍走旧的 `i_startPreview`（support/preview.ts）装配——规则识别的装配形态与旧 helper 不匹配（判定为「未实际执行 uiTest.startup / 未装配内存世界」）。后续新写用例统一改走 `i_startPreviewDev`（preview.mjs）装配链后规则放行，既有三份未随迁移改动，破损留存。
2. **死导出 2 处**（support/clock.ts 的 i_installClock、support/preview.ts 的 i_startPreview）：`no-unused-exports` 的受管图对 .ts 用例中**无扩展名相对导入**（`import { i_installClock } from './support/clock'`）解析不完整，判为「无人导入」。实际 battle/merge/puzzle 等多处消费——属规则的导入图解析盲区，修复可经导入形态统一（补扩展名）或规则适配。
3. **全局定时器 1 处**（preview.mjs:187）：`no-blacklist-module-imports` 要求定时器从 `litenvi-node/lite-timer.mjs` 导入，但 litenvi-node **1.2.0 发布版不含该模块**（本地源码 file: 链接时代曾具备；eb88435 切换到发布版后缺口暴露）——上游能力缺口，项目内无合规替代（NODE_OPTIONS 注入亦被虚拟命令环境刻意剥离）。

阻塞机制：atb 合回流程（autocommit / loop mergeback）的合回前验证执行全仓 `eslint . --max-warnings 0`，12 处预存 error 使验证必失败，任何条目（含已完成验收的 BUG-20261217-002）均无法合回。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
