# 设计 — BUG-20261217-002 将所有 export 用例完整迁移为浏览器 UI 测试

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261217-001（经 `atb list` 核验真实存在，状态 merged）。

## 根因分析

1. **迁移范围裁定的口径升级遗留冲突**：BUG-20261217-001 的迁移对照把烘焙数据契约（genLevels 多条）、RNG 内核契约（rng 多条）等裁定为「保留独立入口」，其配套守护用例（tests/config/package.test.mjs 的「export 分区只保留内核与数据守护入口」）也按「恰好保留 7 个文件」写成。本单登记时人工确认口径升级为「全部迁入 tests/ui、tests/export 清零」，旧裁定与旧守护契约随之失效——这是本单要修订守护用例、并给出诊断界面承接方案的原因，不是代码缺陷复发。
2. **分期交付未完结**：BUG-001 交付了观察快照（SPEC-1）、种子固定（SPEC-2）与两个样板，dev 阶段又迁移了存档、拼词和关羽属性用例（50 → 41 条），剩余 41 条仍留在 export 分区经包门面直接驱动内核。属于迁移长流程的未完成部分，本单收尾。
3. **不可触达契约缺少 UI 承接手段**：烘焙校验拒绝、RNG 大样本/任意权重、内核非法索引等契约无法从游戏页面正常操作触达，是它们当初被「保留独立入口」的直接原因。本单以「仅测试构建可访问的诊断页」补上该能力（浏览器填参点击运行、调用生产实现、展示真实结果或诊断错误），使「全部迁 UI、export 清零」成为可执行目标。

## 方案

**开源选型（REQ-20260909-015）**：本单不引入新开源库——迁移复用项目现有 litenvi-node（lite-fs/lite-server/lite-http/lite-child_process/lite-browser）、vite、tsx、node:test 依赖；无合适现成库可替代「测试构建诊断页」这类项目内测试基建。不创建 licenses.md。

1. **迁移路径（对照表驱动）**：按 test-cases.md SPEC-1 的 41 条对照表逐条实施。页面可触达场景迁入 tests/ui，复用既有基座（idiom-defense serve 虚拟安装 + lite-browser 无头 Chromium + 页面时钟 + SPEC-1/SPEC-2 观察接口）；不可触达契约经诊断页承接；已有同等 UI 证据的条目核对后直接删除原用例。
2. **诊断页（SPEC-4）**：新增 `preview/diagnostics.html` + 诊断入口模块，vite 测试构建（mode development，`import.meta.env.DEV` 置真，与 tests/ui/support/preview.mjs 的 i_startPreviewDev 同口径）输出；页面模块 import 生产实现（validateConfigs、Rng、ConfigService/GameSession）真实执行，DOM 契约见 README「界面展示」。正式构建（npm run build，生产模式）不得打包该入口——实现时用 DEV 门控（条件 rollupOptions.input 或等效手段），serve 正式产物访问 /diagnostics.html 必须 404（SPEC-5）。
3. **守护与发现收敛（SPEC-2/SPEC-3）**：tests/config/package.test.mjs 的分区守护用例本轮已改写为「export 清零 + 发现配置无 export 引用」（红灯 SC-1，迁移完成转绿）；scripts.test 移除 `tests/export/*.test.ts` 通配；npm test 发现覆盖、失效通配由既有「npm test 发现配置覆盖全部测试文件且无失效通配」用例继续自动把关；根 README 运行说明的「四分区测试」描述同步更新。
4. **包门面去留归 BUG-20261217-003**：tests/export 清零后 `exports['.']`（src/index.ts）的实际消费者核查与清理由 BUG-003 处理；本单不动清单 exports 字段，清单守护用例（testPackageManifest）保持原断言。

## 风险与边界

- **核验时钟上限**：refine done 的登记用例核验对每次文件运行有 60 秒上限；SC-2 红灯在预览启动后立即断言（实测 1.3 秒），余量充足。迁移后的完整战斗类 UI 用例时长不受该核验约束（绿灯阶段按项目常规执行）。
- **litenvi-node 1.2.0 发布版缺 lite-timer（GAP 记录）**：atb/no-blacklist-module-imports 要求测试内定时器从 `litenvi-node/lite-timer.mjs` 导入，但已发布的 1.2.0（worktrees 共享 node_modules 实测）不含该模块；本地开发版 1.2.0（file: 链接时期来源）有。本单不造轮子补库能力：已把 package.test.mjs 既有 shebang 用例的手工 setTimeout 看门狗改为 AbortSignal.timeout（preview.mjs 既有口径，规则放行），断言集合不变。tests/ui/support/preview.mjs 的同类全局定时器及其余约 13 处既有 lint 错误（battle/merge/puzzle 入口规则、clock.ts/preview.ts 死导出、serve-preview.ts 开发依赖）非本单登记文件，属预存破损：`npm test` 的 pretest lint 当前因此被卡，需 litenvi-node 上游补 lite-timer 或单独登记修复——已在 test-cases.md 影响说明留档，建议人工决定归属（不属本单分析范围，不在分析中扩大改动）。
- **诊断页只进测试构建**：实现若把 diagnostics.html 无条件加入构建入口，正式产物会带出诊断能力（违反 SPEC-5）；守护断言（产物 404）在实现后随开发补登记。诊断页不得写入游戏状态或预置结果（沿用 REQ-20261217-001 的页面全局写入检查口径）。
- **迁移不得为通过而弱化断言**：对照表是「证据等价」核对单——删除旧用例前必须能指到承载同等断言的新 UI 用例；页面确实无法承载的数值口径（如 1e-9 容差比较）沿用既有口径（见 migration-red 对 levelCurve 89.6 的容差处理）。
- **种子确定性边界**：依赖 SPEC-2 种子固定的迁移条目（溢出保护、波次补给复现等）须在进关前写 `__idiomSeedOverride`；非法种子值行为仍按 BUG-001 UC-2 约定由开发接线时定义。
- **同版本号双构建陷阱（2026-12-18 复工核实）**：注册表 `atb-eslint-plugin@1.2.0` / `litenvi-node@1.2.0` tarball 为旧构建（前者无 TS 受管面、后者缺 lite-timer）；本工作区族测试与 lint 一律经父目录 `worktrees/node_modules` 解析到同版本号开发构建。条目工作区内执行 `npm ci`/`npm install` 会以旧构建遮蔽共享环境（.ts 全部漏检、shebang 守护转红），复工复核时已实测复现并还原；验证与合回前须确认工作区内无本地 node_modules。
