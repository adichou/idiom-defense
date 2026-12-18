# 测试报告 — REQ-20261217-001 接入页面全局写入检查并收敛游戏测试观察接口

- 时间：2026-12-18T03:47:48.714Z
- 执行者：dev-worker-10
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261217-001
- 上报时工作区 HEAD：02545deee4ff9548b30b991b8c0ac9596129af50

接入 atb/no-unregistered-browser-global-export：main.ts 观察入口改名 t_idiomObservation 并在 eslint.config.mjs browserGlobalEntries 唯一登记；tests/ui 七文件读取点全同步（含 dev 合并带入的 kernel-battle/general-stats-migrated/stamina-revive/diagnostics-prod）；__idiomSeedOverride 保持现名。3 条登记用例 ATB 口径逐条绿、config 整文件 4/4 绿；lint 0 错 0 警（工作区与主仓同为本地插件调试链接口径）；typecheck 通过；npm test 全量 51 例复跑全绿（首跑唯一红为并发负载点击超时抖动，单跑与复跑均绿）；shebang 预存红灯在本地 litenvi 链接口径下为绿

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T03:49:00.486Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261217-001 · 02545deee4ff9548b30b991b8c0ac9596129af50 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T03:49:04.567Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261217-001 · 02545deee4ff9548b30b991b8c0ac9596129af50 · `node --test --test-name-pattern ^(?:登记入口 t_idiomObservation 放行且旧名与新文件写入被拦|未登记旧入口挂回受管浏览器源码被 lint 检出|页面全局入口级别约束生效)$ tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - 登记入口 t_idiomObservation 放行且旧名与新文件写入被拦
ok 2 - 未登记旧入口挂回受管浏览器源码被 lint 检出
ok 3 - 页面全局入口级别约束生效
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-18T03:49:06.294Z · /Users/adichou/Documents/src/idiom-defense · fad648afcd0bcd9f65bd14482016bffdc1d00a7a · `node --test --test-name-pattern ^(?:登记入口 t_idiomObservation 放行且旧名与新文件写入被拦|未登记旧入口挂回受管浏览器源码被 lint 检出|页面全局入口级别约束生效)$ tests/config/eslint.config.test.mjs` · 通过（退出码 0）

````text
ok 1 - 登记入口 t_idiomObservation 放行且旧名与新文件写入被拦
ok 2 - 未登记旧入口挂回受管浏览器源码被 lint 检出
ok 3 - 页面全局入口级别约束生效
````


完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/REQ-20261217-001/1797565740394-4f473556`。
