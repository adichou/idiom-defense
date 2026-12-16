# 测试报告 — BUG-20261217-001 剩余游戏用例未充分迁移到浏览器 UI 测试

- 时间：2026-12-16T23:06:16.163Z
- 执行者：BUG-20261217-001
- 测试框架：node(litenvi-node, node:test + 无头 lite-browser)

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-001
- 上报时工作区 HEAD：5aabc06ab1acf8b3faf917f3a7b228e92c72d563

核验 SPEC-1/SPEC-2 既有接线（preview/main.ts __idiomObservation/__idiomSeedOverride，仅 DEV）与分析侧修订后的 SC-1/SC-2：npm run lint 0 错误 0 警告，npm run typecheck 通过，node --import tsx --test tests/ui/migration-red.test.mjs 2/2 通过（SC-1 满级关羽快照 40→56→89.6 容差断言，SC-2 固定种子两局牌面与 rngLog 逐位一致）；无实现缺口，未删改已确认用例

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T23:06:28.416Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-001 · 5aabc06ab1acf8b3faf917f3a7b228e92c72d563 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T23:06:29.077Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-001 · 5aabc06ab1acf8b3faf917f3a7b228e92c72d563 · `node --test --test-name-pattern ^(?:样板一红灯基线：拖拽合成满级关羽并从观察快照读攻击力 40 → 56 → 89\.6|样板二红灯基线：固定种子后两次开局牌面与 RNG 记录一致，快照回传本局种子)$ tests/ui/migration-red.test.mjs` · 通过（退出码 0）

````text
ok 1 - 样板一红灯基线：拖拽合成满级关羽并从观察快照读攻击力 40 → 56 → 89.6
ok 2 - 样板二红灯基线：固定种子后两次开局牌面与 RNG 记录一致，快照回传本局种子
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-16T23:06:38.847Z · /Users/adichou/Documents/src/idiom-defense · e6f52d85d4feec2b8a6e4b59834c377c6debd844 · `node --test --test-name-pattern ^(?:样板一红灯基线：拖拽合成满级关羽并从观察快照读攻击力 40 → 56 → 89\.6|样板二红灯基线：固定种子后两次开局牌面与 RNG 记录一致，快照回传本局种子)$ tests/ui/migration-red.test.mjs` · 通过（退出码 0）

````text
ok 1 - 样板一红灯基线：拖拽合成满级关羽并从观察快照读攻击力 40 → 56 → 89.6
ok 2 - 样板二红灯基线：固定种子后两次开局牌面与 RNG 记录一致，快照回传本局种子
````


完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/BUG-20261217-001/1797462388338-0930b67b`。
