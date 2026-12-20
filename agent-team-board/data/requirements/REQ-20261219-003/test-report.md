# 测试报告 — REQ-20261219-003 0.2.0 发布检查第 1 次

- 时间：2026-12-20T00:33:50.377Z
- 执行者：REQ-20261219-003
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261219-003
- 上报时工作区 HEAD：c1accc00e38ebdd6fbeb6a933dd2901ada5fc429

0.2.0 第 1 次发布检查，发布版本 0.2.0，版本计划 BLD-20261219-001。

合入依据：BUG-20261218-003、BUG-20261218-004、REQ-20261218-001、REQ-20261218-002。

六份发布文档逐份处理结论：
- README.md：安装与升级说明、Node.js 22.6 运行要求和测试分区说明与本版一致，保留未改。
- GUIDE.md：末尾原写「本版为内部检查」，与本版已公开发布不符，已修改：改为「本版已公开发布到 npm，采用 MIT 许可证，正文见 LICENSE」，并补上全局安装后执行 idiom-defense serve 启动浏览器试玩的入口（指向 README 的安装步骤）。
- CHANGELOG.md：已有 0.2.0 独立版本段落（公开发布、发布文件白名单、打包前构建钩子），保留未改。
- FEATURES.md：玩法与浏览器功能清单与本版一致，保留未改。
- AGENTS.md：协作规则与 tests/ui、tests/config、tests/bin 分区说明已是 TypeScript 迁移后的口径，保留未改。
- DESIGN.md：共享内核、浏览器入口与配置边界说明与本版一致，保留未改。

许可证：领取时根目录无任何许可证候选文件，清单也未声明许可协议，按默认新增一份 LICENSE（MIT 标准正文，含授权条款原文），package.json 同步声明 license 为 MIT。

待确认：LICENSE 版权署名暂按 git 提交作者写为 adi chou，请人工核对；是否随公开发布补充英文版文档；CHANGELOG 的 0.2.0 段落是否补记许可证新增与 GUIDE.md 修订。
已验证：npm run lint 通过，关联用例 testPublicReleaseHasSingleMitLicense 通过；testStableReleaseReportEvidence 依赖本报告落盘，由合回前验证复核。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-20T03:24:56.772Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261219-003 · 5ffba04af3dd92915085576345f604a6fba93dca · `npm run lint` · 通过（退出码 0）
- 2026-12-20T03:24:59.741Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261219-003 · 5ffba04af3dd92915085576345f604a6fba93dca · `node --import tsx --test --test --test-name-pattern ^(?:0\.2\.0 发布检查报告具备完整的复核依据|公开发布的仓库交付唯一一份 MIT 许可证)$ tests/config/package.test.ts` · 通过（退出码 0）

````text
ok 1 - 0.2.0 发布检查报告具备完整的复核依据
ok 2 - 公开发布的仓库交付唯一一份 MIT 许可证
````


## 合回后复验

- 2026-12-20T03:25:00.468Z · /Users/adichou/Documents/src/idiom-defense · 7192aca4ed39ae8bf54578b1671864e7ae03f329 · `npm install` · 通过（退出码 0）

- 2026-12-20T03:25:01.243Z · /Users/adichou/Documents/src/idiom-defense · 7192aca4ed39ae8bf54578b1671864e7ae03f329 · `node --import tsx --test --test --test-name-pattern ^(?:0\.2\.0 发布检查报告具备完整的复核依据|公开发布的仓库交付唯一一份 MIT 许可证)$ tests/config/package.test.ts` · 通过（退出码 0）

````text
ok 1 - 0.2.0 发布检查报告具备完整的复核依据
ok 2 - 公开发布的仓库交付唯一一份 MIT 许可证
````


完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/REQ-20261219-003/1797737096677-929b8d95`。
