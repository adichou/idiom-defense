# 测试报告 — REQ-20261216-001 迁移游戏行为测试到浏览器 UI 用例

- 时间：2026-12-16T15:26:27.123Z
- 执行者：REQ-20261216-001
- 测试框架：node:test + litenvi-node（lite-browser/Playwright 无头 Chromium）

## 开发自测

- 工作区：/Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001
- 上报时工作区 HEAD：a50a000e92bfd17f7c8885d9e61b91b4d78ccbbe

复核上报（run-20261216-004）：迁移完成全量跑绿——npm test 四分区 53/53（pretest 先 lint）、lint 0 错 0 警、typecheck 通过；litenvi-node 以 file:../litenvi-node 接入解除 bin TS shebang 预存破损（SC-63 绿）。本轮复工复核未改代码，证据落盘 run-20261216-004。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

### 已验证（本轮复核，run-20261216-004，2026-12-16）

上一轮（run-20261216-003）已完成实施并上报，但回执未交、运行中断；本轮复工后在工作区原样复核，未改任何代码与用例。

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| lint | `npm run lint`（eslint . --max-warnings 0） | 0 错误 0 警告，退出码 0 |
| typecheck | `npm run typecheck`（tsc --noEmit） | 通过 |
| 全量测试 | `npm test`（pretest 先跑 lint；tests/export + tests/ui + tests/config + tests/bin 四分区） | 53 例全部通过、0 失败，退出码 0，耗时约 308 秒 |

运行记录（完整输出落盘 `agent-team-board/runtime/dispatch/runs/run-20261216-004/`）：

- `npm-test-full.log`（本轮全量四分区 53/53 全绿、EXIT=0）

### 已验证（上一轮实施证据，run-20261216-003）

- SC-63 运行时守护：`node --import tsx --test tests/config/package.test.mjs` 5 例全绿（litenvi-node 以 `file:../litenvi-node` 接入本地检出后转绿）。
- 运行记录：`npm-test-full.log`（竞态修复前 52 绿 1 红）、`npm-test-final3.log`（修复后 53/53、EXIT=0）、`ui-stability-loop.log`（三新文件循环两轮 8/8 × 2）。

### 稳定性复核（新增界面用例 8 例，run-20261216-003 完成）

- 循环复跑：battle / merge / puzzle 三文件连续两轮，每轮 8/8 全绿（`ui-stability-loop.log`）。
- 并行运行：与既有首页 / 30 关战役用例同进程全量并发跑 1 次（53/53，含 30 关 campaign 全程），全绿。

### 修复说明（首轮 UI 用例从未实跑，复工首跑暴露 8 例红灯，逐例归因后修复，未改业务源码）

预览装配改为 DEV 口径构建启用模拟激励视频（mockAds）；批次保底/换字保底对齐 levels.json 烘焙数据与连击奖励规则；图鉴灰卡按卡面编号定位；发字倒计时改区间+走动断言；体力返还算术修正；`f_reachIssue` 去掉「点继续」分支消除发字面板渲染竞态。详见 design.md「实施记录（dev 复工轮）」。

### 未验证 / 阻塞

无。本轮范围内全部用例已实测；真机/微信环境与画布渲染不在仓库用例范围（见 test-cases.md「未覆盖范围」）。

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-16T15:37:44.996Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `npm run lint` · 通过（退出码 0）
- 2026-12-16T15:37:45.488Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `node --test --test-name-pattern ^(?:npm test 发现配置覆盖全部测试文件且无失效通配|UI 迁移用例文件已就位|export 分区只保留内核与数据守护入口|测试运行时放行 serve-preview 的 TypeScript bin shebang)$ tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - npm test 发现配置覆盖全部测试文件且无失效通配
ok 2 - export 分区只保留内核与数据守护入口
ok 3 - UI 迁移用例文件已就位
ok 4 - 测试运行时放行 serve-preview 的 TypeScript bin shebang
````

- 2026-12-16T15:37:45.614Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `node --import tsx --test --test --test-name-pattern ^(?:战斗控制面：发字暂停冻结波次，换字广告放行，暂停弹窗与倍速，退出返还体力（§3\.1/§4\.3\.4）|失败与复活：失败结算即返还体力，复活广告看完恢复续战，再败不重复返还（§4\.6）|首关通关持久化：引导开战、Boss 过场与守城结算、解锁图鉴与家长模式（A1/§14\.2）)$ tests/ui/battle.test.ts` · 通过（退出码 0）

````text
ok 1 - 战斗控制面：发字暂停冻结波次，换字广告放行，暂停弹窗与倍速，退出返还体力（§3.1/§4.3.4）
ok 2 - 失败与复活：失败结算即返还体力，复活广告看完恢复续战，再败不重复返还（§4.6）
ok 3 - 首关通关持久化：引导开战、Boss 过场与守城结算、解锁图鉴与家长模式（A1/§14.2）
````

- 2026-12-16T15:38:08.416Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `node --import tsx --test --test --test-name-pattern ^(?:拼词三分支与退字清空：命中、前缀、拒绝退回，长按弃字（§4\.2/§4\.3\.3）|批次经济：连击文思泉涌、已拼成语字不再投放、两代回收与换字保底（§4\.3/§14\.1）)$ tests/ui/puzzle.test.ts` · 通过（退出码 0）

````text
ok 1 - 拼词三分支与退字清空：命中、前缀、拒绝退回，长按弃字（§4.2/§4.3.3）
ok 2 - 批次经济：连击文思泉涌、已拼成语字不再投放、两代回收与换字保底（§4.3/§14.1）
````

- 2026-12-16T15:38:15.725Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `node --import tsx --test --test --test-name-pattern ^(?:上阵与手牌合成：点选上阵锁定，异级拒绝提示，手牌间升阶（§4\.4/§4\.5）|场上合成：落位二选一，留 A/留 B 各自落位（V2\.2 §4\.2\.3）|广告升级：仅 lv1 手牌可升，中途关闭不发奖，家长模式隐藏入口（§4\.8）)$ tests/ui/merge.test.ts` · 通过（退出码 0）

````text
ok 1 - 上阵与手牌合成：点选上阵锁定，异级拒绝提示，手牌间升阶（§4.4/§4.5）
ok 2 - 场上合成：落位二选一，留 A/留 B 各自落位（V2.2 §4.2.3）
ok 3 - 广告升级：仅 lv1 手牌可升，中途关闭不发奖，家长模式隐藏入口（§4.8）
````

- 2026-12-16T15:38:37.745Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `node --import tsx --test --test --test-name-pattern ^(?:M1 轨道：S_MAIN 等距采样与烘焙格位（V2\.0 §4\.2\.1）|Boss 驻留：到终点不消失，每 2 秒扣 1 点直至失败（§4\.6）|Boss 技能内核时序：召唤亲兵 / 护盾减伤（§4\.7\.3）|上阵位契约：越界槽位拒绝)$ tests/export/battlecore.test.ts` · 通过（退出码 0）

````text
ok 1 - M1 轨道：S_MAIN 等距采样与烘焙格位（V2.0 §4.2.1）
ok 2 - Boss 驻留：到终点不消失，每 2 秒扣 1 点直至失败（§4.6）
ok 3 - Boss 技能内核时序：召唤亲兵 / 护盾减伤（§4.7.3）
ok 4 - 上阵位契约：越界槽位拒绝
````

- 2026-12-16T15:38:37.920Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `node --import tsx --test --test --test-name-pattern ^(?:手牌上限 8 张（§4\.4）|场上→场上合成：取消复位与挂起重复请求拒绝（V2\.2 §4\.2\.3）)$ tests/export/mergecore.test.ts` · 通过（退出码 0）

````text
ok 1 - 手牌上限 8 张（§4.4）
ok 2 - 场上→场上合成：取消复位与挂起重复请求拒绝（V2.2 §4.2.3）
````

- 2026-12-16T15:38:38.069Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `node --import tsx --test --test --test-name-pattern ^(?:6 字长短语：过五关斩六将 → 难度③直接 lv2（§4\.5）|溢出保护：>18 时随机删上批 2 字，seed 可复现（V2\.2 §4\.3\.3\.1）|Boss 贪腐：优先偷废字（§4\.7\.3）|废字替换：无可换字（成语全部拼出）时保留原字|精英掉字：只从"未使用成语所需"的字中抽取（2026-11-24 测试反馈）|精英掉字：满 18 格作废（§4\.3\.1）)$ tests/export/puzzlecore.test.ts` · 通过（退出码 0）

````text
ok 1 - 6 字长短语：过五关斩六将 → 难度③直接 lv2（§4.5）
ok 2 - 溢出保护：>18 时随机删上批 2 字，seed 可复现（V2.2 §4.3.3.1）
ok 3 - Boss 贪腐：优先偷废字（§4.7.3）
ok 4 - 废字替换：无可换字（成语全部拼出）时保留原字
ok 5 - 精英掉字：只从"未使用成语所需"的字中抽取（2026-11-24 测试反馈）
ok 6 - 精英掉字：满 18 格作废（§4.3.1）
````

- 2026-12-16T15:38:38.221Z · /Users/adichou/Documents/src/idiom-defense-worktrees/REQ-20261216-001 · 8cf96dacef10f64c00a96f078841644b3b7dd363 · `node --import tsx --test --test --test-name-pattern ^(?:v1 存档迁移：保留进度与体力，清空图鉴（§4\.9）|离线恢复按整周期累积，满体力与时间回拨重置计时|存储被禁用或损坏时可进入游戏，写入失败不崩溃|后台挂起：suspend 冻结时钟，回到前台仍需手动继续)$ tests/export/controller.test.ts` · 通过（退出码 0）

````text
ok 1 - v1 存档迁移：保留进度与体力，清空图鉴（§4.9）
ok 2 - 离线恢复按整周期累积，满体力与时间回拨重置计时
ok 3 - 存储被禁用或损坏时可进入游戏，写入失败不崩溃
ok 4 - 后台挂起：suspend 冻结时钟，回到前台仍需手动继续
````


## 合回后复验

- 2026-12-16T15:38:38.637Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `npm install` · 通过（退出码 0）

- 2026-12-16T15:38:39.720Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `node --test --test-name-pattern ^(?:npm test 发现配置覆盖全部测试文件且无失效通配|UI 迁移用例文件已就位|export 分区只保留内核与数据守护入口|测试运行时放行 serve-preview 的 TypeScript bin shebang)$ tests/config/package.test.mjs` · 通过（退出码 0）

````text
ok 1 - npm test 发现配置覆盖全部测试文件且无失效通配
ok 2 - export 分区只保留内核与数据守护入口
ok 3 - UI 迁移用例文件已就位
ok 4 - 测试运行时放行 serve-preview 的 TypeScript bin shebang
````

- 2026-12-16T15:38:39.863Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `node --import tsx --test --test --test-name-pattern ^(?:战斗控制面：发字暂停冻结波次，换字广告放行，暂停弹窗与倍速，退出返还体力（§3\.1/§4\.3\.4）|失败与复活：失败结算即返还体力，复活广告看完恢复续战，再败不重复返还（§4\.6）|首关通关持久化：引导开战、Boss 过场与守城结算、解锁图鉴与家长模式（A1/§14\.2）)$ tests/ui/battle.test.ts` · 通过（退出码 0）

````text
ok 1 - 战斗控制面：发字暂停冻结波次，换字广告放行，暂停弹窗与倍速，退出返还体力（§3.1/§4.3.4）
ok 2 - 失败与复活：失败结算即返还体力，复活广告看完恢复续战，再败不重复返还（§4.6）
ok 3 - 首关通关持久化：引导开战、Boss 过场与守城结算、解锁图鉴与家长模式（A1/§14.2）
````

- 2026-12-16T15:39:03.547Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `node --import tsx --test --test --test-name-pattern ^(?:拼词三分支与退字清空：命中、前缀、拒绝退回，长按弃字（§4\.2/§4\.3\.3）|批次经济：连击文思泉涌、已拼成语字不再投放、两代回收与换字保底（§4\.3/§14\.1）)$ tests/ui/puzzle.test.ts` · 通过（退出码 0）

````text
ok 1 - 拼词三分支与退字清空：命中、前缀、拒绝退回，长按弃字（§4.2/§4.3.3）
ok 2 - 批次经济：连击文思泉涌、已拼成语字不再投放、两代回收与换字保底（§4.3/§14.1）
````

- 2026-12-16T15:39:11.008Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `node --import tsx --test --test --test-name-pattern ^(?:上阵与手牌合成：点选上阵锁定，异级拒绝提示，手牌间升阶（§4\.4/§4\.5）|场上合成：落位二选一，留 A/留 B 各自落位（V2\.2 §4\.2\.3）|广告升级：仅 lv1 手牌可升，中途关闭不发奖，家长模式隐藏入口（§4\.8）)$ tests/ui/merge.test.ts` · 通过（退出码 0）

````text
ok 1 - 上阵与手牌合成：点选上阵锁定，异级拒绝提示，手牌间升阶（§4.4/§4.5）
ok 2 - 场上合成：落位二选一，留 A/留 B 各自落位（V2.2 §4.2.3）
ok 3 - 广告升级：仅 lv1 手牌可升，中途关闭不发奖，家长模式隐藏入口（§4.8）
````

- 2026-12-16T15:39:32.287Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `node --import tsx --test --test --test-name-pattern ^(?:M1 轨道：S_MAIN 等距采样与烘焙格位（V2\.0 §4\.2\.1）|Boss 驻留：到终点不消失，每 2 秒扣 1 点直至失败（§4\.6）|Boss 技能内核时序：召唤亲兵 / 护盾减伤（§4\.7\.3）|上阵位契约：越界槽位拒绝)$ tests/export/battlecore.test.ts` · 通过（退出码 0）

````text
ok 1 - M1 轨道：S_MAIN 等距采样与烘焙格位（V2.0 §4.2.1）
ok 2 - Boss 驻留：到终点不消失，每 2 秒扣 1 点直至失败（§4.6）
ok 3 - Boss 技能内核时序：召唤亲兵 / 护盾减伤（§4.7.3）
ok 4 - 上阵位契约：越界槽位拒绝
````

- 2026-12-16T15:39:32.455Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `node --import tsx --test --test --test-name-pattern ^(?:手牌上限 8 张（§4\.4）|场上→场上合成：取消复位与挂起重复请求拒绝（V2\.2 §4\.2\.3）)$ tests/export/mergecore.test.ts` · 通过（退出码 0）

````text
ok 1 - 手牌上限 8 张（§4.4）
ok 2 - 场上→场上合成：取消复位与挂起重复请求拒绝（V2.2 §4.2.3）
````

- 2026-12-16T15:39:32.611Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `node --import tsx --test --test --test-name-pattern ^(?:6 字长短语：过五关斩六将 → 难度③直接 lv2（§4\.5）|溢出保护：>18 时随机删上批 2 字，seed 可复现（V2\.2 §4\.3\.3\.1）|Boss 贪腐：优先偷废字（§4\.7\.3）|废字替换：无可换字（成语全部拼出）时保留原字|精英掉字：只从"未使用成语所需"的字中抽取（2026-11-24 测试反馈）|精英掉字：满 18 格作废（§4\.3\.1）)$ tests/export/puzzlecore.test.ts` · 通过（退出码 0）

````text
ok 1 - 6 字长短语：过五关斩六将 → 难度③直接 lv2（§4.5）
ok 2 - 溢出保护：>18 时随机删上批 2 字，seed 可复现（V2.2 §4.3.3.1）
ok 3 - Boss 贪腐：优先偷废字（§4.7.3）
ok 4 - 废字替换：无可换字（成语全部拼出）时保留原字
ok 5 - 精英掉字：只从"未使用成语所需"的字中抽取（2026-11-24 测试反馈）
ok 6 - 精英掉字：满 18 格作废（§4.3.1）
````

- 2026-12-16T15:39:32.768Z · /Users/adichou/Documents/src/idiom-defense · 46db695061e8d7eac64222b60a50e77bf2f4973c · `node --import tsx --test --test --test-name-pattern ^(?:v1 存档迁移：保留进度与体力，清空图鉴（§4\.9）|离线恢复按整周期累积，满体力与时间回拨重置计时|存储被禁用或损坏时可进入游戏，写入失败不崩溃|后台挂起：suspend 冻结时钟，回到前台仍需手动继续)$ tests/export/controller.test.ts` · 通过（退出码 0）

````text
ok 1 - v1 存档迁移：保留进度与体力，清空图鉴（§4.9）
ok 2 - 离线恢复按整周期累积，满体力与时间回拨重置计时
ok 3 - 存储被禁用或损坏时可进入游戏，写入失败不崩溃
ok 4 - 后台挂起：suspend 冻结时钟，回到前台仍需手动继续
````


完整命令和日志保存在 `/Users/adichou/Documents/src/idiom-defense/agent-team-board/runtime/commits/verification/REQ-20261216-001/1797435464861-343957e6`。
