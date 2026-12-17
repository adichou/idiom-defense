# BUG-20261218-001 litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T20:16:27.891Z

## 现象

atb-eslint 1.2.0 规则启用与 litenvi-node 1.2.0 依赖切换（commit eb88435）后，项目根 npm run lint（eslint . --max-warnings 0）存在 12 处预存 error（tests/ui 既有用例入口规则 9 处、support 死导出 2 处、preview.mjs 全局定时器 1 处——后者需 litenvi 发布版尚未提供的 lite-timer 模块），atb 合回前验证跑全仓 lint 被卡，所有条目无法合回。本单只登记问题与修复方向，不改源码。

## 复现步骤

1.

## 期望行为
