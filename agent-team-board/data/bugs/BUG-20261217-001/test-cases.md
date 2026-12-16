# 用例 — BUG-20261217-001 剩余游戏用例未充分迁移到浏览器 UI 测试

## 用例统计

- 本单新登记红灯用例 **2** 条（均在 `tests/ui/migration-red.test.mjs`，当前红灯、接线 SPEC-1/SPEC-2 后转绿）：
  - SC-1 样板一红灯基线（对应 SPEC-1，另覆盖 SPEC-3 样板要求）
  - SC-2 样板二红灯基线（对应 SPEC-2）
- 未修改既有用例与 package.json；tests/export 下 50 条既有用例本轮不动（迁移实施属开发阶段，见 SPEC-3 对照表）。
- 红灯性质：两例均为「测试构建观察/种子入口未接线」的断言红灯（非缺依赖、解析失败或装配问题）；`npm run lint`（0 错误 0 警告）、`npm run typecheck` 通过。
- 关联命令：`node --import tsx --test tests/ui/migration-red.test.mjs`；全量 `npm test`。

## 按预期行为分组

### SPEC-1 测试构建观察快照接口

- SPEC-1 测试构建观察快照接口：仅测试构建（与现有预览测试同口径，`import.meta.env.DEV`）启用页面全局只读快照 `__idiomObservation`，从实际游戏状态返回独立数据：`seed`（本局种子）、`rngLog`（与本局操作关联的有限 RNG 原始返回记录，值域 [0,1)、有界 ≤200）、`slot(index)`（格位武将快照 generalId/level/star/atk 等）；生产构建不暴露该入口，状态变化只由页面操作触发，快照只读、不预置结果；前置条件为无头 lite-browser 真实进入对局，接线前快照缺失即红灯。

##### SC-1 样板一红灯基线：拖拽合成满级关羽并从观察快照读攻击力 40 → 56 → 89.6

- 预期行为：2★ 关羽经真实拼词、上阵、场上合成与保底召唤合成到 Lv3，快照实际攻击力依次为 40 → 56（×1.4）→ 89.6（×1.6）；状态变化全部由页面操作触发。
- 输入与操作：无头 lite-browser 真实进入第 1 关 → 拼桃园结义/水淹七军上阵 → 开战读基线快照 → 场上拖拽合成（留 B 位）→ 第 4/8 波发字续拼单刀赴会/败走麦城上阵 → 二次合成至满级读快照。
- 当前结果：红灯——快照接口未接线（`__idiomObservation` 为 null），断言处即本单交付缺口；转绿条件为 SPEC-1/SPEC-2 接线（见 README 规格）。

```code-ref-js
{
  "path": "tests/ui/migration-red.test.mjs",
  "method": "testMergeChainObservationSnapshot"
}
```

### SPEC-2 测试构建种子固定入口

- SPEC-2 测试构建种子固定入口：进关前在页面全局设置 `__idiomSeedOverride`（数字），则该局 GameSession 使用该种子（battle/puzzle 派生关系不变），未设置时保持现行为（`Date.now()`）；同一固定种子重复相同操作，开局牌面与 `rngLog` 逐位一致；前置条件为固定值在开始守关前写入页面，接线前红灯。

##### SC-2 样板二红灯基线：固定种子后两次开局牌面与 RNG 记录一致，快照回传本局种子

- 预期行为：同一固定种子重复开局，牌面逐位一致，快照 `seed` 回传固定值，`rngLog` 为与本局操作关联、有界（≤200）、值域 [0,1) 的原始返回记录且两次逐位一致。
- 输入与操作：同一预览页两次「设置种子 20261217 → 开始守关 → 记录开局牌面 → 按引导目标拼词上阵开战 → 读快照」，比对两次牌面与 rngLog。
- 当前结果：红灯——种子仍取 `Date.now()` 且快照接口缺失。

```code-ref-js
{
  "path": "tests/ui/migration-red.test.mjs",
  "method": "testSeededRunObservation"
}
```

### SPEC-3 剩余导出用例迁移与入口收敛

- SPEC-3 剩余导出用例迁移与入口收敛：tests/export 下 50 条用例逐条给出迁移对照（触发条件、原断言、迁移后证据与测试入口）；能由真实游戏操作触发的场景迁入 tests/ui，经真实页面操作触发并读回实际业务结果（迁移路径见上方「迁移对照」表，逐条对照见 test-cases.md）；构建/数据校验类（genLevels 烘焙契约、非法配置拒绝）保留生成器/校验入口并写明原因；只有迁移后提供同等证据的旧用例才可删除，最终 package.json 清单与保留的测试入口一致。

样板基座引用（SC-1 即 SPEC-3 样板一的可执行基座，样板二为 SC-2）：

```code-ref-js
{
  "path": "tests/ui/migration-red.test.mjs",
  "method": "testMergeChainObservationSnapshot"
}
```

豁免专用用例：SPEC-3 的本轮可交付物是逐条迁移对照（下表）与两个样板红灯基线（SC-1/SC-2 即其可执行基座）；50 条用例的实际迁移、旧用例删除与 package.json 入口收敛由开发按表逐条实施并在绿灯阶段登记对应用例，分析阶段不预写无法运行的迁移用例。

**原用例迁移对照（tests/export，共 50 条；「已覆盖」指 tests/ui 已有同等证据、迁移后原用例可删）**

| 原文件 | 原用例 | 去向 | 说明（证据位置/保留原因） |
| --- | --- | --- | --- |
| battlecore | M1 轨道：S_MAIN 等距采样与烘焙格位 | 保留独立入口 | 烘焙几何契约，页面只消费结果；格位布局已有 campaign 页面覆盖 |
| battlecore | 第 1 关：满配全歼 20 波 + 65 字发放节奏 + 第 20 波直接过场 | 迁入 tests/ui | 战役主流程已有（campaign），补 65 字守恒/批次数断言（发字面板计数） |
| battlecore | 第 1 关：每波 9 小兵 + 1 精英，A–E 每四波换组并发提示 | 迁入 tests/ui | 波次标签与编成提示为页面可见面 |
| battlecore | 兵种数值：unitHp/unitSpeed 由 units.json 倍率乘关卡基准 | 迁入 tests/ui | 经观察快照读敌军数值（SPEC-1 扩展） |
| battlecore | Boss 攻城：驻留后每 4 秒扣 1 点直至失败 | 迁入 tests/ui | 复用 battle 近似不设防战败链路，补 HUD ❤ 扣减时序 |
| battlecore | 复活：基地恢复 5 点、小怪清空、Boss 血量保留 | 已覆盖（部分） | stamina-revive 已验恢复 5 点；补「小怪清空/Boss 血量保留」断言后删原用例 |
| battlecore | Boss 技能内核时序：召唤亲兵 / 护盾减伤 | 迁入 tests/ui | 页面推进 + 快照观察亲兵/护盾 |
| battlecore | 上阵位契约：越界槽位拒绝 | 已覆盖（部分） | merge/battle 已覆盖格位操作；补越界索引拒绝（非法 data-action 注入路径）后删 |
| battlecore | HUD 距发字波数：批波当波为 0，第 16 波后收官归 0 | 迁入 tests/ui | HUD 文本为页面可见面（battle SC-22 同链路） |
| battlecore | 波次补给：同关同 seed 可复现，序列不连续 3 次同字 | 迁入 tests/ui | 依赖 SPEC-2 种子固定，比对两局发字面板字面 |
| controller | v1 存档迁移：保留进度与体力，清空图鉴 | 迁入 tests/ui | 预置 v1 存档启动首页（battle.ts 已有读写存档模式） |
| controller | 离线恢复按整周期累积，满体力与时间回拨重置计时 | 已覆盖（部分） | stamina-revive 已覆盖恢复计时；补时间回拨分支后删 |
| controller | 存储被禁用或损坏时可进入游戏，写入失败不崩溃 | 迁入 tests/ui | 注入损坏 localStorage 后走真实首页流程 |
| controller | 后台挂起：suspend 冻结时钟，回到前台仍需手动继续 | 迁入 tests/ui | 页面时钟/可见性事件由门面控制 |
| controller | 主动退出不返还体力，不开放未解锁关卡 | 已覆盖 | battle SC-22（退出不返还）+ campaign（关卡解锁）同等证据，可删 |
| controller | 发字暂停：面板期换字放行，非暂停期拒绝 | 已覆盖 | battle SC-22 同等证据，可删 |
| controller | 模拟广告取消不发奖，看完才扣次数，家长模式拒绝请求 | 已覆盖（部分） | battle SC-22/merge 广告升级已覆盖主链路；补家长模式换字拒绝后删 |
| controller | 战败不返还体力，复活广告中途关闭后仍能放弃返回 | 已覆盖 | stamina-revive 同等证据，可删 |
| controller | 复活后再败同样不返还体力 | 已覆盖（部分） | stamina-revive 覆盖复活续战；补二次战败体力断言后删 |
| genLevels | 烘焙数据通过全部契约校验 C1–C19 | 保留独立入口 | 构建期数据契约，属生成器/校验入口（tools/validateConfigs） |
| genLevels | 30 关结构：固定 20 波 / 每波 10 只 200 只 / 格位 6–10 | 保留独立入口 | 烘焙静态结构；页面 20 波/格位数已有 campaign 佐证 |
| genLevels | 格位约束 C2/C3 + 终点覆盖 | 保留独立入口 | 烘焙几何契约 |
| genLevels | 发字节奏 V2.4.2：开局 + 4 批各 10 字含保底、65 字守恒 | 迁入 tests/ui | 发字面板批次/字数为页面可见面 |
| genLevels | Boss 绑定 C6/C7/C8：30 人一一对应、冻结基准、档次 | 保留独立入口 | 烘焙绑定契约；单关 Boss 呈现已有战役页面佐证 |
| genLevels | Boss 血量上限 C15 | 保留独立入口 | 全 30 关数值契约，UI 无法有界承载 |
| genLevels | 兵种编成 C16/C17/C18：units.json 唯一数据源等 | 保留独立入口 | 烘焙编成契约；页面侧由「兵种数值」迁移条目佐证 |
| genLevels | 校验失败输出关卡与违反约束 | 保留独立入口 | 生成器异常输入行为，按领取回执从生成器入口验证 |
| genLevels | 第 1 关：开局 2 成语均来自 starMax 武将 | 迁入 tests/ui | 开局牌面为页面可见面（SC-2 同链路） |
| genLevels | 第 6/16/23 关为关羽升星节点且解锁 3★/4★/5★ 首将 | 迁入 tests/ui | 选关 + 快照 star 断言（SPEC-1） |
| genLevels | 26–30 关无新解锁武将 | 迁入 tests/ui | 选关后手牌/候选为页面可见面 |
| levelCurve | 关羽动态星级：2★→5★ 攻击力查表 | 迁入 tests/ui | 快照 atk/star 跨关对比（SPEC-1） |
| levelCurve | 5★ 关羽升阶曲线：100→140→224 | 迁入 tests/ui | 样板一完整形态（SC-1 绿后于第 23 关复验，见 UC-1） |
| levelCurve | 2★ 陆逊（法术型）：40→56→89.6 | 迁入 tests/ui | SC-1 已以关羽 2★ 验证同曲线链路；陆逊经对应成语召唤后快照断言 |
| levelCurve | 固定星级武将属性由星级唯一确定 | 迁入 tests/ui | 快照跨关对比同将属性 |
| levelCurve | 暴击率上限 75% 截断 | 迁入 tests/ui | 快照 critRate 满级合成后断言 |
| levelCurve | 怪物曲线烘焙：round(base × growth^(n−1)) | 迁入 tests/ui | 快照敌军数值随波次对比 |
| levelCurve | 词库前缀集合覆盖长短语中间态 | 迁入 tests/ui | 页面真实拼「过五关斩六将」中间态 |
| mergecore | 手牌上限 8 张（§4.4） | 迁入 tests/ui | 满 8 张经长局构造（发字留牌），手牌计数为页面可见面 |
| mergecore | 场上→场上合成：取消复位与挂起重复请求拒绝 | 迁入 tests/ui | merge SC-42 已覆盖留 A/留 B；补挂起期重复拖拽拒绝断言 |
| puzzlecore | 6 字长短语：难度③直接 lv2 | 迁入 tests/ui | 真实拼过五关斩六将，手牌 Lv2 aria 断言 |
| puzzlecore | 溢出保护：>18 随机删上批 2 字，seed 可复现 | 迁入 tests/ui | 依赖 SPEC-2 固定种子 + 字块代际展示 |
| puzzlecore | Boss 贪腐：优先偷废字 | 迁入 tests/ui | Boss 关推进后观察字块被偷 |
| puzzlecore | 废字替换：无可换字时保留原字 | 迁入 tests/ui | 全部成语拼出后的字面状态 |
| puzzlecore | 波次补给：补缺优先，差 1 字成词即给缺字 | 迁入 tests/ui | 发字面板字面比对（固定种子可复现） |
| puzzlecore | 波次补给：标当前代；满 18 格作废 | 迁入 tests/ui | 字块代际展示 + 满格构造 |
| rng | Rng 同种子序列完全一致 | 保留独立入口 + 页面子集 | 纯内核契约保留；页面可见子集由 SC-2 覆盖 |
| rng | Rng 不同种子序列不同 | 保留独立入口 | 纯内核契约，页面操作无法触达任意双流比对 |
| rng | next() 落在 [0,1) | 页面子集 | SC-2 已对 rngLog 全量断言值域；内核全量契约保留独立入口 |
| rng | pickWeighted 全权重落在单点 | 保留独立入口 | 需可控候选池构造，页面无此入口 |
| rng | pickWeighted 大样本频率符合权重 | 保留独立入口 | 10000 次采样无法在有界 UI 场景稳定覆盖（见 UC-4） |

## 场景登记

- SCEN-1 固定种子重复开局，牌面与 rngLog 逐位一致（对应：SPEC-2 SC-2）
- SCEN-2 入口未接线时页面读不到快照，用例红灯暴露缺口（对应：SPEC-1 SC-1、SPEC-2 SC-2）
- SCEN-3 合成满级后快照读数 40 → 56 → 89.6 与配置倍率一致（对应：SPEC-1 SC-1）
- SCEN-4 第 23 关 5★ 形态 100 → 140 → 224 复验（处置：UC-1）
- SCEN-5 清空种子覆盖恢复 Date.now、非法种子值行为（处置：UC-2）
- SCEN-6 生产构建不暴露 `__idiomObservation` / `__idiomSeedOverride`（处置：UC-3）
- SCEN-7 大样本加权频率收敛（处置：UC-4）

## 未覆盖范围

- **UC-1 样板一 5★ 完整形态**：需第 23 关解锁存档前置且开局牌面依赖固定种子，SC-1 转绿后由开发按对照表复验并登记用例；本单红灯阶段不预写。（结论：已答复——5★ 形态留到接线转绿后由开发复验，本阶段不预写；落实：README SPEC-3 验收口径与 SC-1 说明已写明复验要求）
- **UC-2 种子入口异常形态**：非法值（负数/非整数）与对局中改种子的行为未确认，开发接线时一并定义后补用例。（结论：已答复——异常形态由开发在接线时定义行为并补用例；落实：design.md 风险与边界已记录该约定）
- **UC-3 生产构建入口守护**：需对生产构建产物断言不暴露全局入口，属构建守护用例，开发阶段补。（结论：已答复——守护用例归开发阶段随接线一并交付；落实：design.md 方案已写明生产构建不暴露、风险节记录守护要求）
- **UC-4 rng 大样本频率**：有界 UI 场景无法稳定承载万次采样，保留独立入口验证。（结论：不处理——万次采样不适合有界 UI 场景，维持 tests/export 独立入口验证；落实：迁移对照表 rng 大样本条目已标注保留原因）

## 影响说明（既有用例反查）

- 本轮新增标识符 `__idiomObservation` / `__idiomSeedOverride` 为全新入口：反查 tests/ui、tests/export、preview、assets/scripts，无任何现有用例或生产代码引用（grep 核对为零命中），既有用例不受影响。
- 本轮未修改任何既有测试文件、package.json 与测试脚本；迁移阶段删除 tests/export 用例时，须按上表逐条核对「已覆盖/同等证据」后方可删除，并同步 package.json `test` 清单。
- 交回后修订（开发侧 SC-1 交回原因）：`testMergeChainObservationSnapshot` 原先在 Node 侧对 `page.evaluate` 读回的快照对象直接调用 `baseline.slot(4)`——evaluate 序列化会丢弃函数属性，无论 SPEC-1 如何接线该断言必然 TypeError。已改为新增 `f_readSlot(page, index)` 每次传参在页面内调用 `__idiomObservation.slot(i)`；SC-1 红灯性质不变（接线前 `__idiomObservation` 为 null，在断言处红灯）。SC-2 只读 seed/rngLog 数据属性，不受影响、未改动。规格与引用块（path/method）均保持不变。
- 二次交回后修订（run-20261217-008 开发侧证据，SPEC-1/SPEC-2 接线已完成、仅剩断言口径，规格意图不变）：
  - SC-1 `testMergeChainObservationSnapshot` 末断言改为容差比较：内核 ConfigService 连乘 56 × 1.6 的 IEEE 754 实值为 89.60000000000001，deepEqual 精确比较必败；改用 `Math.abs(atk - 89.6) < 1e-9`，与既有 tests/export/levelCurve.test.ts 同值用例口径一致（level 断言保留精确比较）。
  - SC-2 `testSeededRunObservation`「rngLog 非空」断言时机后移：内核两处 rng.next() 分别在武将普攻暴击掷点与 Boss 技能目标选择，首次消耗在首次普攻（开战数秒虚拟时间后），开战 +20ms 窗口内 rngLog 必为空（开发侧探针实测 fight+20ms len=0、fight+8020ms len=7）。改为开战后以 100ms 步长循环推进虚拟时间直至 rngLog 非空（预算 900 帧=90s 虚拟时间守卫），两局同流程推进后仍比对 seed/牌面/rngLog 逐位一致，SPEC-2「种子固定、记录与操作关联」意图不变。
  - 两例的 code-ref-js 引用块（path/method）与规格映射均保持不变；未改业务源码与既有用例。
