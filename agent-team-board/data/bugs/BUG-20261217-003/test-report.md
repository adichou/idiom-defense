# 测试报告 — BUG-20261217-003 UI 用例迁移后清理仅供旧测试使用的包导出入口

- 时间：2026-12-18T04:05:41.665Z
- 执行者：dev-worker-11
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-003
- 上报时工作区 HEAD：2db962de9697ac5de4d0fb7eec6f874f217916b6

收尾轮完成：去 PuzzleDeps export（q3 授权仅此一处）；lint 0错0警（本地插件 /Users/adichou/Documents/src/atb-eslint-plugin 1.2.0，经工作区符号链接）；typecheck 通过；3 条登记用例逐条实跑 3/3 通过；package.test.mjs 整文件 8/8；npm test 全量 53/53 一次通过（无 fight 偶发）。上轮清理实施在场未重做。引入来源 BUG-20261217-002

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T04:29:46.391Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-003 · 3be5088d36243de2fa432e5d9beae2e5753134b1 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T04:29:52.598Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-003 · 3be5088d36243de2fa432e5d9beae2e5753134b1 · `node --test --test-name-pattern ^(?:清单保留项目名称与 lint 命令且不再声明包导出入口|无消费者的公开入口门面文件已删除|仓库内不再有引用包名的模块导入)$ tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单保留项目名称与 lint 命令且不再声明包导出入口
ok 2 - 无消费者的公开入口门面文件已删除
ok 3 - 仓库内不再有引用包名的模块导入
````


## 合回后复验

- 2026-12-18T04:29:53.262Z · /Users/adichou/Documents/src/idiom-defense · edd0f9bf5c73f225f2ad73a4d199927725d7afa7 · `npm install` · 通过（退出码 0）

- 2026-12-18T04:29:54.858Z · /Users/adichou/Documents/src/idiom-defense · edd0f9bf5c73f225f2ad73a4d199927725d7afa7 · `node --test --test-name-pattern ^(?:清单保留项目名称与 lint 命令且不再声明包导出入口|无消费者的公开入口门面文件已删除|仓库内不再有引用包名的模块导入)$ tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单保留项目名称与 lint 命令且不再声明包导出入口
ok 2 - 无消费者的公开入口门面文件已删除
ok 3 - 仓库内不再有引用包名的模块导入
````


完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/BUG-20261217-003/1797568186162-38e4c3f8`。
