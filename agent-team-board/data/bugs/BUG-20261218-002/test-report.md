# 测试报告 — BUG-20261218-002 恢复 serve-preview 对 mrmime 的依赖（撤销 BUG-20261218-001 中的移除）

- 时间：2026-12-18T02:24:46.759Z
- 执行者：dev-worker-8
- 测试框架：node:test

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261218-002
- 上报时工作区 HEAD：fd7423375cabf70c94edaf623b3399fa1bcadeea

恢复 serve-preview 对 mrmime 的依赖并移入 dependencies，撤销 BUG-20261218-001（04267d4）的移除：serve-preview.ts 恢复 import { lookup } from 'mrmime' 并删除内联静态映射表；package.json dependencies 精确声明 mrmime 2.0.1，package-lock.json 同步（node_modules/mrmime 不标 dev）。引入来源 BUG-20261218-001。两例登记用例 ATB 口径转绿；bin 用例为裸 node --test 注册内联 loader hook 做类型剥离（沿 tests/ui/support/preview.mjs 先例），断言未改。lint（主仓口径）0 错 0 警，typecheck 通过，npm test 72/72 无回归。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证

- 登记用例逐条裸跑（ATB 合回口径：不带加载器的 `node --test --test-name-pattern`，node v22.12.0；pattern 用用例标题——ATB 单用例运行按 test() 首个字符串字面量构造 pattern，方法名 pattern 只命中文件级包装、不构成有效通过）：
  - tests/bin/serve-preview-mime-tests.mjs · testPreviewBinContentTypeComesFromMrmime（标题「预览 bin 的 Content-Type 映射由 mrmime 提供」）：退出码 0，顶层 ok 行精确等于用例名，无 SKIP/TODO，pass 1 / fail 0。
  - tests/config/package.test.mjs · testManifestDeclaresMrmimeAsRuntimeDependency（标题「清单把 mrmime 声明为运行时依赖且锁文件同步」）：退出码 0，顶层 ok 行精确等于用例名，无 SKIP/TODO，pass 1 / fail 0。
  - tsx 口径（`node --import tsx --test --test-name-pattern`）两例同样通过；bin 用例裸口径连跑 5 次全部通过。
- lint（主仓口径，atb-eslint-plugin / litenvi-node 为本地开发目录链接）：`npm run lint`（eslint . --max-warnings 0）退出码 0，0 错 0 警——本单验收口径（README EXPECT-03 / AC-3）。registry 口径（atb-eslint-plugin 1.2.0 发布版）的 1 处 `atb/no-unused-runtime-dependencies-in-package` error 属属主确认接受的存续项（AC-4），未做任何消除动作，未改 eslint 规则/配置/忽略项。
- typecheck：`npm run typecheck`（tsc --noEmit）退出码 0。
- 全量：`npm test`（pretest lint + 全部测试分区）退出码 0，72 tests / 72 pass / 0 fail / 0 skipped，无回归。

### 用例装配调整说明（不改断言集合）

- tests/bin/serve-preview-mime-tests.mjs：裸 node --test 进程没有 strip-types/tsx 管线，虚拟 Node 在测试宿主进程内 import scripts/serve-preview.ts 会报 ERR_UNKNOWN_FILE_EXTENSION（实施时实测复现）。按 tests/ui/support/preview.mjs 的既有先例，在文件顶部以内联 data: 模块注册 loader hook 做类型剥离（`module.register`，经 import.meta.resolve 注入 vite 与 lite-fs 绝对地址，语义与 bin shebang 的 --experimental-strip-types 一致）。用例的虚拟全局安装、内存 HTTP、夹具与全部断言均未改动。
- tests/config/package.test.mjs：无装配调整（纯真实文件读取）。

### 环境装配说明

- 工作区验证环境：mrmime 2.0.1 已就位于本工作区 node_modules（gitignored 调试装配，内容为 npm registry 校验过的包，未执行 npm install / npm ci / atb deps，未触碰主仓 node_modules / package.json / package-lock.json）。合回后复验按 README「约束」节由调度员重建依赖与本地链接（BUG-20261218-005）。

### 未验证 / 阻塞项

- 合回 dev 与合回后复验：autoCommit 为并发模式延迟合回（在途清零后由 `atb loop mergeback` 串行执行），本报告只覆盖工作区验证；BUG-20261217-002 停放分支与 package.json、tests/config/package.test.mjs 的潜在同步冲突在合回时处理。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T02:27:11.530Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261218-002 · fd7423375cabf70c94edaf623b3399fa1bcadeea · `npm run lint` · 通过（退出码 0）
- 2026-12-18T02:27:14.298Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261218-002 · fd7423375cabf70c94edaf623b3399fa1bcadeea · `node --test --test-name-pattern ^(?:预览 bin 的 Content-Type 映射由 mrmime 提供)$ tests/bin/serve-preview-mime-tests.mjs` · 通过（退出码 0）

````text
ok 1 - 预览 bin 的 Content-Type 映射由 mrmime 提供
````

- 2026-12-18T02:27:14.579Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261218-002 · fd7423375cabf70c94edaf623b3399fa1bcadeea · `node --test --test-name-pattern ^(?:清单把 mrmime 声明为运行时依赖且锁文件同步)$ tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单把 mrmime 声明为运行时依赖且锁文件同步
````


## 合回后复验

- 2026-12-18T02:27:14.921Z · /Users/adichou/Documents/src/idiom-defense · a0d2c38953dc0595c06a4d7a8d2467d8e50d3b5e · `npm install` · 通过（退出码 0）

- 2026-12-18T02:34:40.328Z · /Users/adichou/Documents/src/idiom-defense · 183c77e6a36081ff76be43e23a134e741eaea399 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T02:34:42.587Z · /Users/adichou/Documents/src/idiom-defense · 183c77e6a36081ff76be43e23a134e741eaea399 · `node --test --test-name-pattern ^(?:预览 bin 的 Content-Type 映射由 mrmime 提供)$ tests/bin/serve-preview-mime-tests.mjs` · 通过（退出码 0）

````text
ok 1 - 预览 bin 的 Content-Type 映射由 mrmime 提供
````

- 2026-12-18T02:34:42.797Z · /Users/adichou/Documents/src/idiom-defense · 183c77e6a36081ff76be43e23a134e741eaea399 · `node --test --test-name-pattern ^(?:清单把 mrmime 声明为运行时依赖且锁文件同步)$ tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - 清单把 mrmime 声明为运行时依赖且锁文件同步
````


完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/BUG-20261218-002/1797560831482-43c49a7d`。
