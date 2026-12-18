# BUG-20261218-004 全量测试重跑转通过：迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T03:55:33.195Z

## 现象

- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）
看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。

- 转通过用例：迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300
- 所在测试文件：/Users/adichou/Documents/src/idiom-defense/tests/ui/general-stats-migrated.test.mjs
- 转通过轮次：第 1 轮
- 首轮错误：locator.click: Timeout 30000ms exceeded.

- 当次运行：fulltest-2026-12-18T03-55-24-898Z.log
- 输出位置：全量测试日志 agent-team-board/runtime/dispatch/fulltest-2026-12-18T03-55-24-898Z.log
- 被测提交：1e8a8dddb804c11853f06fd11a700202a507827a

重跑转通过，属偶发失败；现象只陈述、原因待排查（引入来源未定位，排查过程见当次运行记录）。

## 复现步骤

1.

## 期望行为
