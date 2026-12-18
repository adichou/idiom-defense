# 测试报告 — BUG-20261218-001 litenvi-node 1.2.0 依赖切换引发全仓预存 lint 破损阻塞条目合回

- 时间：2026-12-18T00:40:29.182Z
- 执行者：dev-worker-5
- 测试框架：node-test

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261218-001
- 上报时工作区 HEAD：3d015774cc4ecd86cff82dc1c8b4304ddd2bb062

按人工答复转为代码修复轮：根因为同名 .mjs/.ts helper 的说明符解析不对称（分析图 js 优先 vs 运行时 tsx 落 .ts）。三 ui 文件导入改 TS 约定 .js 说明符恢复入口链与 t_mock 证据；两看门狗改 AbortSignal.timeout；serve-preview 移除 mrmime 改静态 mime 映射并同步清单与锁文件。主仓口径（开发树软链）与锁文件口径 lint 均 0 错 0 警；battle 3/3、merge 3/3、puzzle 2/2、package+bin 6/6、抽样 4/4 全绿，typecheck 0。未改规则/配置/忽略项与既有断言。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T00:41:07.916Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261218-001 · cc52ee71593b7e760a0c70b00f226822ecb08c77 · `npm run lint` · 通过（退出码 0）

## 合回后复验

- 2026-12-18T00:41:08.688Z · /Users/adichou/Documents/src/idiom-defense · 04267d4160493cc57fc992530f8f8dfec4eb48bb · `npm install` · 通过（退出码 0）

关联用例尚未运行。

完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/BUG-20261218-001/1797554467858-c18877aa`。
