# 测试报告 — BUG-20261217-002 将所有 export 用例完整迁移为浏览器 UI 测试

- 时间：2026-12-18T02:02:36.001Z
- 执行者：dev-worker-7
- 测试框架：node:test+playwright

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002
- 上报时工作区 HEAD：660a9c265a7c72c33cc355d2ed38abc67427e25f

第5轮复核：SC-19 登记 code-ref-js 指向 .test.ts 即 ATB 现行合同唯一登记形态（无 TS 围栏），登记不改；合回失败「扩展名与语言不符（js）」定位为执行合回验证的 ATB 全局安装 2.0.1 旧构建不认 .ts（开发树 2.0.1 已含 .ts 受管与 tsx 运行器，BUG-20261218-011 修复未同步安装），待人工同步 ATB 安装后重试合回；lint 0错0警、typecheck 通过、18 例关联用例 ATB 口径逐条全绿

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002
- 上报时工作区 HEAD：b2e2098（合回失败停放后第 5 轮复核轮：系统同步 dev——含 BUG-20261218-002 的 mrmime 恢复——并收口本单 test-cases.md 登记形态复核补记，提交 2c818c0；合并提交 b2e2098）

第4轮：解决dev同步冲突（package.test.mjs两侧注释并留、断言不变；package.json去mrmime保持dev现状），合并提交4656767；lint全仓0错0警、typecheck通过、关联用例8文件28例全绿

第5轮（2026-12-18，dev-worker-7）：按属主同意的绕行口径把 `tests/ui/diagnostics-prod.test.mjs` 改回 `.test.ts`（git mv，断言/用例名/用例数不变，仅补 strict 必需的类型标注）——上一轮合回失败是 ATB 对 .mjs 不带 tsx 加载器，SC-19 经虚拟命令宿主内加载 .ts 项目 bin 报 ERR_UNKNOWN_FILE_EXTENSION（ATB 口径缺陷 BUG-20261218-011）；lint全仓0错0警、typecheck通过、全部18例登记关联用例按ATB逐用例口径逐条运行全绿（.mjs 17例不带tsx、.ts 1例带tsx）、npm test 全量 46/46 无回归（含 pretest lint）

第5轮复核（2026-12-18，dev-worker-7，本节即复核轮）：属主反馈合回失败「扩展名与语言不符：tests/ui/diagnostics-prod.test.ts（js）」——经核对 ATB 源码定位：①ATB 用例登记对 Node 测试只有 code-ref-js 引用块一种形态（安装构建与开发树 2.0.1 均无 code-ref-ts 围栏；开发树 case-source 合同注明「引用块仍用 code-ref-js」），SC-19 的 code-ref-js 引用指向 .test.ts 正是开发树现行合同支持的登记写法（.ts 已纳入 js 受管扩展名、运行器按清单 tsx 声明推断 `node --import tsx --test`），登记无需也无法改形态——若改用其他围栏会把 SC-19 静默移出合回验证范围并破坏上报的规格映射核对；②失败真因是执行合回验证的 ATB 全局安装（/usr/local/lib/node_modules，2.0.1）为同版本号旧构建：其 case-source 的 js 受管扩展名仅 .js/.mjs/.cjs（不含 .ts）、逐用例运行器无 tsx 接线，而 ATB 开发树（/Users/adichou/Documents/src/agent-team-board，同版本号 2.0.1）两者都已具备——BUG-20261218-011 的修复已在开发树落地但未同步到全局安装，与本单 design.md「同版本号双构建陷阱」同型；③复核验证（本节下方）：lint 0错0警、typecheck 通过、18 例登记关联用例 ATB 口径逐条全绿。待人工同步 ATB 全局安装至含 .ts 支持的构建（或以开发树构建执行合回验证）后重试合回，本单工作区与登记就绪、无需再改。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

第5轮复核实测（dev-worker-7，2026-12-18，停放现场 b2e2098 上重跑）：

- `npm run lint` → 0 错误 0 警告（退出码 0）；`npm run typecheck` → 通过（退出码 0）。
- 全部 18 例登记关联用例按 ATB 逐用例口径逐条重跑全绿（.mjs 17 例用 `node --test --test-name-pattern '^<用例名>$' <文件>` 不带 tsx；.ts 1 例用 `node --import tsx --test --test-name-pattern '^<用例名>$' <文件>`）：package.test.mjs 1（SC-1）、diagnostics-red.test.mjs 5（SC-2～SC-6）、puzzle-economy.test.mjs 3（SC-12～SC-14）、general-stats-migrated.test.mjs 3（SC-16～SC-18）、kernel-battle.test.mjs 5（SC-7～SC-11）、diagnostics-prod.test.ts 1（SC-19）。逐条输出均为顶层 ok 行，无失败无跳过。
- 第 5 轮（上一轮）`npm test` 全量 46/46 无回归（含 pretest lint），本轮代码零改动，结论继续有效。
- 其余登记用例「文件扩展名—语言」核对：本单 code-ref-js 引用共涉及 6 文件——5 份 .mjs 与 1 份 .test.ts，均指向真实在盘文件、围栏形态一致，无其他 .ts 登记引用，无同类拦截隐患。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-18T02:34:54.307Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002 · 23227d260894a43eb83edd76aecdce7133d1ad84 · `npm run lint` · 通过（退出码 0）
- 2026-12-18T02:34:56.711Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002 · 23227d260894a43eb83edd76aecdce7133d1ad84 · `node --test --test-name-pattern ^(?:export 分区迁移完成后清零且发现配置不再引用)$ tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - export 分区迁移完成后清零且发现配置不再引用
````

- 2026-12-18T02:34:56.910Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002 · 23227d260894a43eb83edd76aecdce7133d1ad84 · `node --test --test-name-pattern ^(?:诊断页三类契约场景经界面运行并展示真实结果|诊断页轨道契约：第 1 关 PathTrack 等距采样与出口几何|诊断页烘焙契约：空补丁全量放行，非法补丁族报错含关卡与约束码|诊断页 RNG 契约：同种子一致、异种子不同、值域与频率符合权重|诊断页攻城契约：Boss 驻留后按 4 秒间隔恰扣满基地生命)$ tests/ui/diagnostics-red.test.mjs` · 通过（退出码 0）

````text
ok 1 - 诊断页三类契约场景经界面运行并展示真实结果
ok 2 - 诊断页轨道契约：第 1 关 PathTrack 等距采样与出口几何
ok 3 - 诊断页烘焙契约：空补丁全量放行，非法补丁族报错含关卡与约束码
ok 4 - 诊断页 RNG 契约：同种子一致、异种子不同、值域与频率符合权重
ok 5 - 诊断页攻城契约：Boss 驻留后按 4 秒间隔恰扣满基地生命
````

- 2026-12-18T02:34:59.700Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002 · 23227d260894a43eb83edd76aecdce7133d1ad84 · `node --test --test-name-pattern ^(?:迁移：第 1 关满配通关的发字节奏、65 字守恒、波次编成与 HUD 距发字公式|迁移：固定种子两局的波次补给字面序列逐字一致且不连续 3 次同字|迁移：第 9 波 S03/E03 的血量与体型由 units\.json 倍率乘以关卡基准|迁移：Boss 技能——19 关召唤 2 只精英亲兵、25 关护盾激活与偷字优先废字|迁移：后台挂起冻结对局，回前台弹窗仍暂停，关闭弹窗后恢复推进)$ tests/ui/kernel-battle.test.mjs` · 通过（退出码 0）

````text
ok 1 - 迁移：第 1 关满配通关的发字节奏、65 字守恒、波次编成与 HUD 距发字公式
ok 2 - 迁移：固定种子两局的波次补给字面序列逐字一致且不连续 3 次同字
ok 3 - 迁移：第 9 波 S03/E03 的血量与体型由 units.json 倍率乘以关卡基准
ok 4 - 迁移：Boss 技能——19 关召唤 2 只精英亲兵、25 关护盾激活与偷字优先废字
ok 5 - 迁移：后台挂起冻结对局，回前台弹窗仍暂停，关闭弹窗后恢复推进
````

- 2026-12-18T02:35:55.981Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002 · 23227d260894a43eb83edd76aecdce7133d1ad84 · `node --test --test-name-pattern ^(?:迁移：溢出保护同种子可复现、补给标当前代、满槽作废|迁移：波次补给补缺优先，差 1 字成词即给缺字|迁移：全部成语拼出后发字批字面保持原样（无可换字）)$ tests/ui/puzzle-economy.test.mjs` · 通过（退出码 0）

````text
ok 1 - 迁移：溢出保护同种子可复现、补给标当前代、满槽作废
ok 2 - 迁移：波次补给补缺优先，差 1 字成词即给缺字
ok 3 - 迁移：全部成语拼出后发字批字面保持原样（无可换字）
````

- 2026-12-18T02:36:10.881Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002 · 23227d260894a43eb83edd76aecdce7133d1ad84 · `node --test --test-name-pattern ^(?:迁移：第 6/16/23 关结识周瑜/岳飞/项羽，26–30 关无新解锁武将|迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300|迁移：周瑜固定星级属性跨关一致（atk 60/暴击 5%/攻速 1\.2/射程 305）)$ tests/ui/general-stats-migrated.test.mjs` · 通过（退出码 0）

````text
ok 1 - 迁移：第 6/16/23 关结识周瑜/岳飞/项羽，26–30 关无新解锁武将
ok 2 - 迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300
ok 3 - 迁移：周瑜固定星级属性跨关一致（atk 60/暴击 5%/攻速 1.2/射程 305）
````

- 2026-12-18T02:36:20.579Z · /Users/adichou/Documents/src/idiom-defense-worktrees/BUG-20261217-002 · 23227d260894a43eb83edd76aecdce7133d1ad84 · `node --import tsx --test --test --test-name-pattern ^(?:正式构建不暴露诊断入口（serve /diagnostics\.html 404）)$ tests/ui/diagnostics-prod.test.ts` · 通过（退出码 0）

````text
ok 1 - 正式构建不暴露诊断入口（serve /diagnostics.html 404）
````


## 合回后复验

- 2026-12-18T02:36:21.921Z · /Users/adichou/Documents/src/idiom-defense · 098bd8ef77cceb9b4e1e7f4b8e5d9cc08e97aa8f · `npm install` · 通过（退出码 0）

- 2026-12-18T02:36:22.680Z · /Users/adichou/Documents/src/idiom-defense · 098bd8ef77cceb9b4e1e7f4b8e5d9cc08e97aa8f · `node --test --test-name-pattern ^(?:export 分区迁移完成后清零且发现配置不再引用)$ tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - export 分区迁移完成后清零且发现配置不再引用
````

- 2026-12-18T02:36:22.848Z · /Users/adichou/Documents/src/idiom-defense · 098bd8ef77cceb9b4e1e7f4b8e5d9cc08e97aa8f · `node --test --test-name-pattern ^(?:诊断页三类契约场景经界面运行并展示真实结果|诊断页轨道契约：第 1 关 PathTrack 等距采样与出口几何|诊断页烘焙契约：空补丁全量放行，非法补丁族报错含关卡与约束码|诊断页 RNG 契约：同种子一致、异种子不同、值域与频率符合权重|诊断页攻城契约：Boss 驻留后按 4 秒间隔恰扣满基地生命)$ tests/ui/diagnostics-red.test.mjs` · 失败（退出码 1）

````text
not ok 1 - 诊断页三类契约场景经界面运行并展示真实结果
not ok 2 - 诊断页轨道契约：第 1 关 PathTrack 等距采样与出口几何
not ok 3 - 诊断页烘焙契约：空补丁全量放行，非法补丁族报错含关卡与约束码
not ok 4 - 诊断页 RNG 契约：同种子一致、异种子不同、值域与频率符合权重
not ok 5 - 诊断页攻城契约：Boss 驻留后按 4 秒间隔恰扣满基地生命
````

- 2026-12-18T02:36:23.854Z · /Users/adichou/Documents/src/idiom-defense · 098bd8ef77cceb9b4e1e7f4b8e5d9cc08e97aa8f · `node --test --test-name-pattern ^(?:迁移：第 1 关满配通关的发字节奏、65 字守恒、波次编成与 HUD 距发字公式|迁移：固定种子两局的波次补给字面序列逐字一致且不连续 3 次同字|迁移：第 9 波 S03/E03 的血量与体型由 units\.json 倍率乘以关卡基准|迁移：Boss 技能——19 关召唤 2 只精英亲兵、25 关护盾激活与偷字优先废字|迁移：后台挂起冻结对局，回前台弹窗仍暂停，关闭弹窗后恢复推进)$ tests/ui/kernel-battle.test.mjs` · 失败（退出码 1）

````text
not ok 1 - 迁移：第 1 关满配通关的发字节奏、65 字守恒、波次编成与 HUD 距发字公式
not ok 2 - 迁移：固定种子两局的波次补给字面序列逐字一致且不连续 3 次同字
not ok 3 - 迁移：第 9 波 S03/E03 的血量与体型由 units.json 倍率乘以关卡基准
not ok 4 - 迁移：Boss 技能——19 关召唤 2 只精英亲兵、25 关护盾激活与偷字优先废字
not ok 5 - 迁移：后台挂起冻结对局，回前台弹窗仍暂停，关闭弹窗后恢复推进
````

- 2026-12-18T02:36:24.897Z · /Users/adichou/Documents/src/idiom-defense · 098bd8ef77cceb9b4e1e7f4b8e5d9cc08e97aa8f · `node --test --test-name-pattern ^(?:迁移：溢出保护同种子可复现、补给标当前代、满槽作废|迁移：波次补给补缺优先，差 1 字成词即给缺字|迁移：全部成语拼出后发字批字面保持原样（无可换字）)$ tests/ui/puzzle-economy.test.mjs` · 失败（退出码 1）

````text
not ok 1 - 迁移：溢出保护同种子可复现、补给标当前代、满槽作废
not ok 2 - 迁移：波次补给补缺优先，差 1 字成词即给缺字
not ok 3 - 迁移：全部成语拼出后发字批字面保持原样（无可换字）
````

- 2026-12-18T02:36:25.703Z · /Users/adichou/Documents/src/idiom-defense · 098bd8ef77cceb9b4e1e7f4b8e5d9cc08e97aa8f · `node --test --test-name-pattern ^(?:迁移：第 6/16/23 关结识周瑜/岳飞/项羽，26–30 关无新解锁武将|迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300|迁移：周瑜固定星级属性跨关一致（atk 60/暴击 5%/攻速 1\.2/射程 305）)$ tests/ui/general-stats-migrated.test.mjs` · 失败（退出码 1）

````text
not ok 1 - 迁移：第 6/16/23 关结识周瑜/岳飞/项羽，26–30 关无新解锁武将
not ok 2 - 迁移：2★ 陆逊法术型攻击 40→56，弹道 spell、射程 300
not ok 3 - 迁移：周瑜固定星级属性跨关一致（atk 60/暴击 5%/攻速 1.2/射程 305）
````

- 2026-12-18T02:36:26.469Z · /Users/adichou/Documents/src/idiom-defense · 098bd8ef77cceb9b4e1e7f4b8e5d9cc08e97aa8f · `node --import tsx --test --test --test-name-pattern ^(?:正式构建不暴露诊断入口（serve /diagnostics\.html 404）)$ tests/ui/diagnostics-prod.test.ts` · 失败（退出码 1）

````text
not ok 1 - 正式构建不暴露诊断入口（serve /diagnostics.html 404）
````


已合回，复验失败：关联用例未通过（17 条）：诊断页三类契约场景经界面运行并展示真实结果；诊断页轨道契约：第 1 关 PathTrack 等距采样与出口几何；诊断页烘焙契约：空补丁全量放行，非法补丁族报错含关卡与约束码；诊断页 RNG 契约：同种子一致、异种子不同、值域与频率符合权重；诊断页攻城契约：Boss 驻留后按 4 秒间隔恰扣满基地生命；另 12 条

完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/BUG-20261217-002/1797561294140-aea81f38`。
