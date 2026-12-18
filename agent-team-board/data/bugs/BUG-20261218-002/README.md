# BUG-20261218-002 恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T00:54:46.411Z

## 现象

属主不认可 BUG-20261218-001 第 2 轮移除 mrmime 的做法，要求保留该依赖。

现状：BUG-20261218-001 的 fix 提交 04267d4 把 scripts/serve-preview.ts 的 mrmime.lookup 换成了 bin 内静态扩展名映射表，并从 package.json 的 devDependencies 与 package-lock.json 中删除了 mrmime@2.0.1。该移除不在 0018 登记的 12 处明细内，是子代理自行扩大的范围。

目标：serve-preview 恢复使用 mrmime 做 Content-Type 映射，package.json 与 package-lock.json 恢复 mrmime 依赖。

待分析确认的口径：移除前 mrmime 位于 devDependencies，主仓口径（本地开发树版 atb-eslint-plugin）对其报 1 处 lint error（生产 bin 引用 devDependencies 依赖）。原样放回 devDependencies 会让合回前 lint 门禁重新失败；放进 dependencies 的可行性（两种口径下 lint 是否均通过）需在分析阶段实测后确定，不得靠改 lint 规则或忽略项消除诊断。

关联：BUG-20261217-002 停放分支也改了 package.json，本单合回时注意同步冲突。

## 复现步骤

1.

## 期望行为
