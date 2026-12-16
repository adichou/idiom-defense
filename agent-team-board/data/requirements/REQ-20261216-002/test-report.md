# 测试报告 — REQ-20261216-002 完成成语合战 V2.4.2 玩法、界面与交付验收

- 时间：2026-12-16T17:42:48.445Z
- 执行者：REQ-20261216-002
- 测试框架：node:test + litenvi-node（浏览器 UI 分区）

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-002
- 上报时工作区 HEAD：2280817abf5a25948553a91138a28000871a7427

修复合回被拒根因：preview.mjs 单槽位 started 被多次启动覆盖，stamina 三例共享一个 after 只清最后一次，每次跑必漏 2 个构建目录，且目录建在项目根、进程被杀时工作区必变。改为实例集合全量收尾、目录移系统临时目录（排除清单收 realpath 双形态）、exit 兜底与启动清扫。lint 0 错 0 警、typecheck 过、关联用例 13 例全绿（含 30 关战役）、SIGKILL 中断演练工作区零残留。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T17:44:01.482Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-002 · 2280817abf5a25948553a91138a28000871a7427 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T17:44:01.885Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-002 · 2280817abf5a25948553a91138a28000871a7427 · `node --test --test-name-pattern ^(?:复活后基地恢复 5 点|主动退出不返还体力|战败不返还体力)$ tests/ui/stamina-revive.test.mjs` · 通过（退出码 0）

````text
ok 1 - 主动退出不返还体力
ok 2 - 战败不返还体力
ok 3 - 复活后基地恢复 5 点
````

- 2026-12-16T17:44:07.119Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-002 · 2280817abf5a25948553a91138a28000871a7427 · `node --import tsx --test --test --test-name-pattern ^(?:30 关结构：固定 20 波 / 每波 10 只 200 只 / 格位 6–10（V2\.4 §4\.1/C9）|格位约束 C2/C3 \+ 终点覆盖（需求 §4\.2\.2 / R4 对策）|校验失败输出关卡与违反约束（异常输入覆盖，§6\.3）|兵种编成 C16/C17/C18：units\.json 唯一数据源、波次计划全覆盖、倍率守恒（V2\.4\.2）|Boss 血量上限 C15：30 关全部不超 DPS 下限 × 可输出窗口（§4\.7\.4/V2\.4\.1）|烘焙数据通过全部契约校验 C1–C19（需求 §6\.3）)$ tests/export/genLevels.test.ts` · 通过（退出码 0）

````text
ok 1 - 烘焙数据通过全部契约校验 C1–C19（需求 §6.3）
ok 2 - 30 关结构：固定 20 波 / 每波 10 只 200 只 / 格位 6–10（V2.4 §4.1/C9）
ok 3 - 格位约束 C2/C3 + 终点覆盖（需求 §4.2.2 / R4 对策）
ok 4 - Boss 血量上限 C15：30 关全部不超 DPS 下限 × 可输出窗口（§4.7.4/V2.4.1）
ok 5 - 兵种编成 C16/C17/C18：units.json 唯一数据源、波次计划全覆盖、倍率守恒（V2.4.2）
ok 6 - 校验失败输出关卡与违反约束（异常输入覆盖，§6.3）
````

- 2026-12-16T17:44:07.292Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-002 · 2280817abf5a25948553a91138a28000871a7427 · `node --import tsx --test --test --test-name-pattern ^(?:第 1 关：每波 9 小兵 \+ 1 精英，A–E 每四波换组并发提示（C17/V2\.4\.2）|兵种数值：unitHp/unitSpeed 由 units\.json 倍率乘以关卡基准（C19）|第 1 关：满配全歼 20 波 \+ 65 字发放节奏 \+ 第 20 波直接过场（A1/A2/C11/C12）|波次补给：同关同 seed 可复现，序列不连续 3 次同字（§4\.3\.2/V2\.4\.1）|复活：基地恢复 5 点、小怪清空、Boss 血量保留（§4\.6/V2\.4\.1）|Boss 攻城：驻留后按守城预算每 4 秒扣 1 点直至失败（C14/§4\.6\.1）)$ tests/export/battlecore.test.ts` · 通过（退出码 0）

````text
ok 1 - 第 1 关：满配全歼 20 波 + 65 字发放节奏 + 第 20 波直接过场（A1/A2/C11/C12）
ok 2 - 第 1 关：每波 9 小兵 + 1 精英，A–E 每四波换组并发提示（C17/V2.4.2）
ok 3 - 兵种数值：unitHp/unitSpeed 由 units.json 倍率乘以关卡基准（C19）
ok 4 - Boss 攻城：驻留后按守城预算每 4 秒扣 1 点直至失败（C14/§4.6.1）
ok 5 - 复活：基地恢复 5 点、小怪清空、Boss 血量保留（§4.6/V2.4.1）
ok 6 - 波次补给：同关同 seed 可复现，序列不连续 3 次同字（§4.3.2/V2.4.1）
````

- 2026-12-16T17:44:07.450Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-002 · 2280817abf5a25948553a91138a28000871a7427 · `node --import tsx --test --test --test-name-pattern ^(?:波次补给：补缺优先，差 1 字成词即给缺字（V2\.4 §4\.3\.2）)$ tests/export/puzzlecore.test.ts` · 通过（退出码 0）

````text
ok 1 - 波次补给：补缺优先，差 1 字成词即给缺字（V2.4 §4.3.2）
````

- 2026-12-16T17:44:07.597Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-002 · 2280817abf5a25948553a91138a28000871a7427 · `node --import tsx --test --test --test-name-pattern ^(?:主动退出不返还体力，不开放未解锁关卡（V2\.4\.2）|战败不返还体力，复活广告中途关闭后仍能放弃返回（V2\.4\.2）|复活后再败同样不返还体力（V2\.4\.2）|发字暂停：面板期换字放行，非暂停期拒绝（§4\.3\.4）|模拟广告取消不发奖，看完才扣次数，家长模式拒绝请求|v1 存档迁移：保留进度与体力，清空图鉴（§4\.9）)$ tests/export/controller.test.ts` · 通过（退出码 0）

````text
ok 1 - v1 存档迁移：保留进度与体力，清空图鉴（§4.9）
ok 2 - 主动退出不返还体力，不开放未解锁关卡（V2.4.2）
ok 3 - 发字暂停：面板期换字放行，非暂停期拒绝（§4.3.4）
ok 4 - 模拟广告取消不发奖，看完才扣次数，家长模式拒绝请求
ok 5 - 战败不返还体力，复活广告中途关闭后仍能放弃返回（V2.4.2）
ok 6 - 复活后再败同样不返还体力（V2.4.2）
````

- 2026-12-16T17:44:07.754Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-002 · 2280817abf5a25948553a91138a28000871a7427 · `node --import tsx --test --test --test-name-pattern ^(?:30 关均从第 1 波推进到第 20 波并击退 Boss)$ tests/ui/campaign.test.ts` · 通过（退出码 0）

````text
ok 1 - 30 关均从第 1 波推进到第 20 波并击退 Boss
````


## 合回后复验

- 2026-12-16T17:48:34.082Z · /Users/adichou/Documents/src/idiom-defense · 431ddb097a523667128b883d002cbce3f39e1e57 · `npm install` · 通过（退出码 0）

- 2026-12-16T17:48:34.837Z · /Users/adichou/Documents/src/idiom-defense · 431ddb097a523667128b883d002cbce3f39e1e57 · `node --test --test-name-pattern ^(?:复活后基地恢复 5 点|主动退出不返还体力|战败不返还体力)$ tests/ui/stamina-revive.test.mjs` · 通过（退出码 0）

````text
ok 1 - 主动退出不返还体力
ok 2 - 战败不返还体力
ok 3 - 复活后基地恢复 5 点
````

- 2026-12-16T17:48:40.339Z · /Users/adichou/Documents/src/idiom-defense · 431ddb097a523667128b883d002cbce3f39e1e57 · `node --import tsx --test --test --test-name-pattern ^(?:30 关结构：固定 20 波 / 每波 10 只 200 只 / 格位 6–10（V2\.4 §4\.1/C9）|格位约束 C2/C3 \+ 终点覆盖（需求 §4\.2\.2 / R4 对策）|校验失败输出关卡与违反约束（异常输入覆盖，§6\.3）|兵种编成 C16/C17/C18：units\.json 唯一数据源、波次计划全覆盖、倍率守恒（V2\.4\.2）|Boss 血量上限 C15：30 关全部不超 DPS 下限 × 可输出窗口（§4\.7\.4/V2\.4\.1）|烘焙数据通过全部契约校验 C1–C19（需求 §6\.3）)$ tests/export/genLevels.test.ts` · 通过（退出码 0）

````text
ok 1 - 烘焙数据通过全部契约校验 C1–C19（需求 §6.3）
ok 2 - 30 关结构：固定 20 波 / 每波 10 只 200 只 / 格位 6–10（V2.4 §4.1/C9）
ok 3 - 格位约束 C2/C3 + 终点覆盖（需求 §4.2.2 / R4 对策）
ok 4 - Boss 血量上限 C15：30 关全部不超 DPS 下限 × 可输出窗口（§4.7.4/V2.4.1）
ok 5 - 兵种编成 C16/C17/C18：units.json 唯一数据源、波次计划全覆盖、倍率守恒（V2.4.2）
ok 6 - 校验失败输出关卡与违反约束（异常输入覆盖，§6.3）
````

- 2026-12-16T17:48:40.555Z · /Users/adichou/Documents/src/idiom-defense · 431ddb097a523667128b883d002cbce3f39e1e57 · `node --import tsx --test --test --test-name-pattern ^(?:第 1 关：每波 9 小兵 \+ 1 精英，A–E 每四波换组并发提示（C17/V2\.4\.2）|兵种数值：unitHp/unitSpeed 由 units\.json 倍率乘以关卡基准（C19）|第 1 关：满配全歼 20 波 \+ 65 字发放节奏 \+ 第 20 波直接过场（A1/A2/C11/C12）|波次补给：同关同 seed 可复现，序列不连续 3 次同字（§4\.3\.2/V2\.4\.1）|复活：基地恢复 5 点、小怪清空、Boss 血量保留（§4\.6/V2\.4\.1）|Boss 攻城：驻留后按守城预算每 4 秒扣 1 点直至失败（C14/§4\.6\.1）)$ tests/export/battlecore.test.ts` · 通过（退出码 0）

````text
ok 1 - 第 1 关：满配全歼 20 波 + 65 字发放节奏 + 第 20 波直接过场（A1/A2/C11/C12）
ok 2 - 第 1 关：每波 9 小兵 + 1 精英，A–E 每四波换组并发提示（C17/V2.4.2）
ok 3 - 兵种数值：unitHp/unitSpeed 由 units.json 倍率乘以关卡基准（C19）
ok 4 - Boss 攻城：驻留后按守城预算每 4 秒扣 1 点直至失败（C14/§4.6.1）
ok 5 - 复活：基地恢复 5 点、小怪清空、Boss 血量保留（§4.6/V2.4.1）
ok 6 - 波次补给：同关同 seed 可复现，序列不连续 3 次同字（§4.3.2/V2.4.1）
````

- 2026-12-16T17:48:40.732Z · /Users/adichou/Documents/src/idiom-defense · 431ddb097a523667128b883d002cbce3f39e1e57 · `node --import tsx --test --test --test-name-pattern ^(?:波次补给：补缺优先，差 1 字成词即给缺字（V2\.4 §4\.3\.2）)$ tests/export/puzzlecore.test.ts` · 通过（退出码 0）

````text
ok 1 - 波次补给：补缺优先，差 1 字成词即给缺字（V2.4 §4.3.2）
````

- 2026-12-16T17:48:40.909Z · /Users/adichou/Documents/src/idiom-defense · 431ddb097a523667128b883d002cbce3f39e1e57 · `node --import tsx --test --test --test-name-pattern ^(?:主动退出不返还体力，不开放未解锁关卡（V2\.4\.2）|战败不返还体力，复活广告中途关闭后仍能放弃返回（V2\.4\.2）|复活后再败同样不返还体力（V2\.4\.2）|发字暂停：面板期换字放行，非暂停期拒绝（§4\.3\.4）|模拟广告取消不发奖，看完才扣次数，家长模式拒绝请求|v1 存档迁移：保留进度与体力，清空图鉴（§4\.9）)$ tests/export/controller.test.ts` · 通过（退出码 0）

````text
ok 1 - v1 存档迁移：保留进度与体力，清空图鉴（§4.9）
ok 2 - 主动退出不返还体力，不开放未解锁关卡（V2.4.2）
ok 3 - 发字暂停：面板期换字放行，非暂停期拒绝（§4.3.4）
ok 4 - 模拟广告取消不发奖，看完才扣次数，家长模式拒绝请求
ok 5 - 战败不返还体力，复活广告中途关闭后仍能放弃返回（V2.4.2）
ok 6 - 复活后再败同样不返还体力（V2.4.2）
````

- 2026-12-16T17:48:41.093Z · /Users/adichou/Documents/src/idiom-defense · 431ddb097a523667128b883d002cbce3f39e1e57 · `node --import tsx --test --test --test-name-pattern ^(?:30 关均从第 1 波推进到第 20 波并击退 Boss)$ tests/ui/campaign.test.ts` · 通过（退出码 0）

````text
ok 1 - 30 关均从第 1 波推进到第 20 波并击退 Boss
````


完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/REQ-20261216-002/1797443041367-dd6aab42`。
