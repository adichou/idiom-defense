# BUG-20261218-001 litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T20:16:27.891Z

## 现象

项目根 `npm run lint`（`eslint . --max-warnings 0`）存在 **12 处预存 error**，全部位于 tests/ui 既有文件与 support 装配（非任一条目的登记文件）。atb 合回流程的合回前验证执行全仓 lint，`--max-warnings 0` 口径下被这 12 处卡死——**本项目当前所有条目的 autocommit 合回全部失败**（BUG-20261217-002 实测两次重试均被同一堵墙拦截）。修复工作只能挂起等待本单，条目交付被阻塞。

### 12 处预存破损明细（2026-12-18 实测 `eslint . --max-warnings 0`）

| 文件 | 位置 | 规则 | 错误 |
| --- | --- | --- | --- |
| tests/ui/battle.test.ts | 138 / 210 / 286 | atb/no-undeclared-entry-in-test | ui 分区测试必须实际执行 uiTest.startup 命令（'idiom-defense serve'），可通过已调用的 helper 完成 |
| tests/ui/battle.test.ts | 286 | atb/no-unmocked-litenvi-in-test | 用例「首关通关持久化：…」使用 litenvi-node/lite-fs.mjs，但本例及适用 hook/helper 链内没有对应的 t_mock 装配 |
| tests/ui/merge.test.ts | 105 / 167 / 229 | atb/no-undeclared-entry-in-test | 同上（ui 分区入口规则） |
| tests/ui/puzzle.test.ts | 69 / 163 | atb/no-undeclared-entry-in-test | 同上（ui 分区入口规则） |
| tests/ui/support/clock.ts | 4 | atb/no-unused-exports | 导出 'i_installClock' 无任何消费方（死导出） |
| tests/ui/support/preview.ts | 24 | atb/no-unused-exports | 导出 'i_startPreview' 无任何消费方（死导出） |
| tests/ui/support/preview.mjs | 187 | atb/no-blacklist-module-imports | 直接调用了全局定时器 setTimeout：请从 litenvi-node/lite-timer.mjs 导入（litenvi-node 1.2.0 发布版无 lite-timer 模块） |

### 影响面

- `npm test` 的 pretest 同样执行全仓 lint，被同口径卡死——分区单例命令可绕过（登记用例逐文件执行不受影响，BUG-20261217-002 已按此口径完成验收），但**合回门禁无法绕过**。
- preview.mjs:187 的修复方向依赖 litenvi-node 提供 `lite-timer.mjs` 模块，属上游能力缺口（1.2.0 发布版未含）；其余 11 处可在项目内修复（入口规则适配或用例装配补齐、死导出清理），但涉及既有用例装配语义，需人工确认修复口径，不宜由合回流程顺手改动。

## 复现步骤

1. cd 项目根（idiom-defense）。
2. 跑 `npm run lint`（或 `npx eslint . --max-warnings 0`）。
3. 退出码 1，输出上表 12 处 error（0 warnings）。
4. 任一条目 autocommit 合回（如 `atb loop mergeback`）→ 合回前验证跑全仓 lint → 被同 12 处拦截，合回失败。

## 期望行为

项目根 `npm run lint` 全仓 **0 错 0 警**，`npm test`（含 pretest）与 atb 合回前验证恢复可用，条目合回门禁解除。

## 修复方向参考（登记视角，未实施）

1. tests/ui 三份既有用例的入口规则 9 处：统一改走与 kernel-battle / diagnostics-red 相同的 `i_startPreviewDev`（preview.mjs）装配链，或经入口规则适配豁免既有形态——口径需人工确认（涉及已确认用例的装配改动）。
2. clock.ts / preview.ts 死导出 2 处：删除死导出或将消费方接入受管图（i_startPreview 仍被 battle/merge/puzzle 引用，属规则解析与 .ts 导入形态的匹配问题，可连同第 1 项一并处理）。
3. preview.mjs 全局定时器 1 处：需 litenvi-node 上游发布含 `lite-timer.mjs` 的版本（1.2.0 未含），升级后替换 import；或经入口规则适配临时豁免。
