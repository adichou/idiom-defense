# BUG-20261218-002 恢复 serve-preview 对 mrmime 的依赖并移入 dependencies（撤销 BUG-20261218-001 中的移除）

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-18T00:54:46.411Z

## 现象

属主不认可 BUG-20261218-001 第 2 轮移除 mrmime 的做法，要求保留该依赖。

现状：BUG-20261218-001 的 fix 提交 04267d4 把 scripts/serve-preview.ts 的 mrmime.lookup 换成了 bin 内静态扩展名映射表，并从 package.json 的 devDependencies 与 package-lock.json 中删除了 mrmime@2.0.1。该移除不在 0018 登记的 12 处明细内，是子代理自行扩大的范围。

## 属主决定（2026-12-18）

mrmime 放进 dependencies，不放回 devDependencies。

## 期望行为

1. scripts/serve-preview.ts 恢复使用 mrmime 做 Content-Type 映射，去掉 0018 加入的静态扩展名映射表。
2. package.json 在 dependencies 中声明 mrmime，package-lock.json 同步。
3. 全仓 lint 在主仓口径（依赖本地调试：atb-eslint-plugin、litenvi-node 链接到本地开发目录）下 0 错 0 警；锁文件口径（registry 版）一并实测并如实记录结果。

## 分析阶段需要实测确认

移除前 mrmime 位于 devDependencies，主仓口径对其报 1 处 lint error（生产 bin 引用 devDependencies 依赖），所以不能原样放回。

上一轮子代理称：mrmime 放进 dependencies 后，registry 发布版 lint 插件会报「无用运行时依赖」，理由是其依赖使用扫描不覆盖 .ts 文件，看不到 serve-preview.ts 对 mrmime 的引用。该结论未经实测。分析阶段请把 mrmime 实际放进 dependencies，在两种口径下各跑一次全仓 lint，以实测结果为准：

- 主仓口径通过：按本单目标实施。
- 出现 error：不得靠改 lint 规则、配置或忽略项消除，按分析挂起（refine hold）交属主确认。

## 复现步骤

1. 在 dev（含 04267d4）上查看 scripts/serve-preview.ts：Content-Type 由 bin 内静态映射表给出，未引用 mrmime。
2. 查看 package.json 与 package-lock.json：均无 mrmime。

## 约束

- 不改 eslint 规则、配置与忽略项。
- 合回会改 package.json 与 package-lock.json，ATB 合回后复验会安装依赖并把本地调试链接换回 npm 版本（已登记 ATB 仓库 BUG-20261218-005）；本单合回后由调度员用 atb deps debug 重建链接再复测。

## 关联

- BUG-20261218-001：被撤销部分所在的条目，其余 lint 修复保留。
- BUG-20261217-002：停放分支也改了 package.json 与 tests/config/package.test.mjs，本单合回时注意同步冲突。
