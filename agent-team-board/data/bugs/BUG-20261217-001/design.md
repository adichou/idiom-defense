# 设计 — BUG-20261217-001 剩余游戏用例未充分迁移到浏览器 UI 测试

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261216-001（浏览器 UI 测试迁移只完成了首页、30 关战役和部分玩法，剩余 7 个文件 36 条包导出用例未迁入；合入提交 46db695，编号经条目数据目录核验存在）。

## 根因分析

REQ-20261216-001 的迁移按「先样板、再铺开」推进，但合入时只覆盖了能复用现有页面断言面（aria-label、HUD、结算弹窗）的场景；其余场景依赖两类当时未建立的测试构建入口，导致迁移停在中途：

1. **缺观察面**：格位武将的精确属性（攻击力/星级/阶数）、字块代际、与本局关联的 RNG 原始返回值，页面上没有独立只读快照可读，只能靠 aria-label 等展示文案间接推断，精确数值断言（如 100→140→224）无从落地。
2. **缺种子控制**：`GameController.nextSeed` 默认 `Date.now()`，测试无法固定本局种子，可复现类场景（波次补给、溢出删字、加权抽样）无法在页面层重复验证。

于是这 36 条用例继续留在 tests/export，通过包导出直接调用内核（`import … from 'idiom-defense'`），场外构造内核对象，不经过真实页面操作——与「状态变化由页面操作触发」的本单目标不符。

调用链核对：`GameSession` 接受注入 seed（`seed ^ 0x9e3779b9` 派生 puzzle 流），`GameController` 第 192 行是唯一创建点，`nextSeed` 有默认参数——在测试构建给 `nextSeed` 接观察/覆盖入口不影响生产路径；`assets/scripts/cocos`（Cocos 宿主）不进 vite 预览构建，无连带影响。

## 方案

- **测试构建双入口（SPEC-1/SPEC-2）**：与现有预览测试同口径（`import.meta.env.DEV`，见 tests/ui/support/preview.ts 的 define 说明），在 `preview/main.ts` / `GameController` 接线：`__idiomSeedOverride`（进关前设置则本局用该种子）与 `__idiomObservation`（只读快照：seed、有界 rngLog、slot(index) 只读武将快照）。生产构建不暴露；快照只读、不预置结果，状态变化仍只由页面操作触发。
- **迁移路径（SPEC-3）**：按 README「迁移对照」表逐文件迁移，逐条对照见 test-cases.md；构建/数据校验类（genLevels 烘焙契约、非法配置拒绝）保留生成器/校验入口并写明原因；旧用例只有迁移后提供同等证据才删除，最终收敛 package.json `test` 清单。
- **红灯基线**：tests/ui/migration-red.test.mjs 已登记 SC-1（拖拽合成满级关羽读快照 40→56→89.6）与 SC-2（固定种子两次开局牌面与 rngLog 逐位一致）两例红灯，均为观察/种子入口未接线的断言红灯；接线后转绿即完成两个样板（5★ 100→140→224 形态在绿后于第 23 关复验）。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。
本单方案：不引入新开源库；环境能力由已声明的 litenvi-node（lite-browser/lite-server 等门面）承担，观察/种子入口为项目自身的测试构建接线，不属于环境能力补造。

## 风险与边界

- 观察快照只挂在测试构建，需守护生产包不暴露（`import.meta.env.DEV` 同口径即可，与现有 mockAds 一致）。
- `rngLog` 必须有界（本单约定 ≤200 条），避免长战斗内存无限增长。
- SC-1 的 5★ 形态依赖第 23 关开局牌面与关卡解锁存档前置，接线后由开发在绿灯阶段复验（见 test-cases.md 未覆盖范围 UC-1）。
- 迁移只删「已提供同等证据」的旧用例；tests/export 清单调整必须与 package.json `test` 脚本同步，防止入口漂移。
