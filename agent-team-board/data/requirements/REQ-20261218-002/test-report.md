# 测试报告 — REQ-20261218-002 0.1.0 发布检查第 1 次

- 时间：2026-12-18T15:42:06.160Z
- 执行者：codex-idiom-dev
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261218-002
- 上报时工作区 HEAD：ed9631ad913229b437704366dcec7cfccaa63af6

0.1.0 第 1 次内部发布检查，版本计划 BLD-20261218-001。

合入依据：REQ-20261216-001、REQ-20261216-002、BUG-20261217-001、BUG-20261217-002、REQ-20261217-001、BUG-20261217-003、BUG-20261218-001、BUG-20261218-002。已对照 dev 提交历史核查。

- README.md：更新需求文档入口、配置路径和过时的全局调试接口说明。
- GUIDE.md：补齐浏览器试玩与内部核对步骤。
- CHANGELOG.md：新增 0.1.0 版本段落。
- FEATURES.md：补齐玩法与浏览器功能清单。
- AGENTS.md：补齐协作和测试分区说明。
- DESIGN.md：补齐共享内核、浏览器入口与配置边界。

三个项目版本字段均为 0.1.0，依赖版本沿用 dev，未发现自有插件清单。内部检查仅覆盖中文，跳过许可证和翻译。待确认的微信真机、广告、性能和体积指标不计入本次检查结论。
已验证：npm run lint 通过，4 个关联用例通过。合回待调度。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T15:44:56.338Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261218-002 · ed9631ad913229b437704366dcec7cfccaa63af6 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T15:44:59.504Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261218-002 · ed9631ad913229b437704366dcec7cfccaa63af6 · `node --import tsx --test --test --test-name-pattern ^(?:项目清单与锁文件的版本一致|清单版本在中文变更记录中有独立段落|私有项目交付齐全的中文发布文档|首次发布报告具备完整的复核依据)$ tests/config/package.test.ts` · 通过（退出码 0）

````text
ok 1 - 项目清单与锁文件的版本一致
ok 2 - 清单版本在中文变更记录中有独立段落
ok 3 - 私有项目交付齐全的中文发布文档
ok 4 - 首次发布报告具备完整的复核依据
````


## 合回后复验

- 2026-12-18T15:44:59.957Z · /Users/adichou/Documents/src/idiom-defense · 9f0709de8f696416806146ada9686b9f964c5e90 · `npm install` · 通过（退出码 0）

- 2026-12-18T15:45:01.783Z · /Users/adichou/Documents/src/idiom-defense · 9f0709de8f696416806146ada9686b9f964c5e90 · `node --import tsx --test --test --test-name-pattern ^(?:项目清单与锁文件的版本一致|清单版本在中文变更记录中有独立段落|私有项目交付齐全的中文发布文档|首次发布报告具备完整的复核依据)$ tests/config/package.test.ts` · 通过（退出码 0）

````text
ok 1 - 项目清单与锁文件的版本一致
ok 2 - 清单版本在中文变更记录中有独立段落
ok 3 - 私有项目交付齐全的中文发布文档
ok 4 - 首次发布报告具备完整的复核依据
````


完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/REQ-20261218-002/1797608696271-4bfbd3d7`。
