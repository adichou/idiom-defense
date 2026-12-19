# 测试用例 — REQ-20261218-001 统一测试文件为 TypeScript

## 用例统计

- 总数：3 例，全部为本轮新增的红灯守护用例；开发迁移时已把 package.test.mjs 的 8 例与本批 3 例守护一并并入 tests/config/package.test.ts，本文三处引用的 path 与围栏语言已同步更新为 .ts / code-ref-ts，此后长期作为三分区 .ts 收敛守护。
- 规格维度与编号：SPEC-1 → SC-01、SC-02（2 例）；SPEC-2 → SC-03（1 例，SC-01 兼盖发现配置的 .mjs 通配收敛）；SPEC-3 → 豁免专用用例（理由见 SPEC-3 节）。
- 文件/方法：
  - SC-01 → tests/config/package.test.ts / testPartitionMjsFilesAndDiscoveryTokensCleared
  - SC-02 → tests/config/package.test.ts / testMigratedTsCasesDiscoveredAndPreserved
  - SC-03 → tests/config/package.test.ts / testDiscoveryCoversTsFormsInAllPartitions
- 用例影响：本轮全部为新增；既有用例（package.test.mjs 既有 8 例、package.test.ts 既有 4 例、各分区 .mjs 用例、ui 浏览器用例）保留不动，迁移由开发按冻结清单实施，用例断言不随实现改动。SC-02 所用冻结清单（f_MIGRATION_MANIFEST）为领取时（2026-12-19）逐字提取的全部 10 个 .mjs 测试文件及 36 个注册标题。
- 关联用例命令：
  - `node --import tsx --test tests/config/package.test.ts`（迁移并入后 15 例全绿：本批 3 例守护 + 既有 12 例）
  - 交付验收：`npm run lint`、`npm run typecheck`、`npm test`（全量，含 ui 浏览器用例）
- 当前红绿结果（2026-12-19，lint 0 错误 0 警告、typecheck 通过）：SC-01 红（列出 3 个 .mjs 发现通配）、SC-02 红（10 个迁移目标文件缺失）、SC-03 红（tests/bin 缺 .ts 形态通配）；同文件既有 8 例与 package.test.ts 既有 4 例保持绿。
- 未覆盖范围：迁移后各 .ts 用例的行为等价性由既有用例本体在 `npm test` 中自证，不另立断言；`npm test` 全量运行因浏览器用例耗时长，不进入单例红灯验证，作为交付验收命令；辅助模块合并的入口行为由既有 ui 用例运行时承接（见 SPEC-2 异常流程说明）。

## 具体用例

### SPEC-1 三个分区内的测试与辅助模块统一为 `.ts`，现有用例仍在原分区验证相同行为。

迁移对照：kernel-battle / puzzle-economy / general-stats-migrated / stamina-revive / diagnostics-red / migration-red（ui 分区 6 例）、eslint.config.test（config 分区）、serve-preview-mime-tests / serve-preview-help-tests（bin 分区）按同名 .ts 一一对应；package.test.mjs（含本批 3 例守护共 11 例）并入既有 tests/config/package.test.ts；辅助模块 clock.mjs、preview.mjs 并入同名 .ts。

#### 正常流程

##### SC-01 三分区 .mjs 测试与辅助模块清零且发现配置无 .mjs 通配

- 对应规格：SPEC-1（兼盖 SPEC-2 的发现配置收敛）。
- 前置：真实文件系统与真实 package.json（lite-fs 排除项目根落真实侧）。
- 输入与操作：递归扫描 tests/bin、tests/config、tests/ui 下的 .mjs 文件；读取清单 scripts.test 发现项列表。
- 预期：分区 .mjs 文件清单为空；发现项不含 .mjs 通配。迁移完成前分别列出 12 个待迁移文件与 3 个待改通配。
- 实际文件/方法：

```code-ref-ts
{
  "path": "tests/config/package.test.ts",
  "method": "testPartitionMjsFilesAndDiscoveryTokensCleared"
}
```

##### SC-02 迁移后的 .ts 用例文件就位、被发现配置覆盖且逐一保留原注册用例

- 对应规格：SPEC-1。
- 前置：领取时冻结的迁移对照与标题清单（同文件 f_MIGRATION_MANIFEST，10 文件 / 36 标题）。
- 输入与操作：逐迁移目标核对 .ts 文件存在性；读取清单发现项核对每个目标文件被覆盖（不新增孤儿入口）；经 TypeScript 语法树提取目标文件注册标题，核对冻结标题逐个保留（原标题为迁移后标题集合的子集，新增用例不受限）。
- 预期：目标文件全部就位、全部被发现、36 例标题无丢失；package.test.mjs 的 11 例并入 package.test.ts 后在本清单下逐个可查。
- 实际文件/方法：

```code-ref-ts
{
  "path": "tests/config/package.test.ts",
  "method": "testMigratedTsCasesDiscoveredAndPreserved"
}
```

### SPEC-2 更新测试发现规则、分区守护和模块引用，确保 `npm test` 发现全部用例。核对预览启动、停止及浏览器时钟辅助模块的行为后合并实现。

#### 正常流程

##### SC-03 npm test 发现配置按 .ts 形态覆盖三分区

- 对应规格：SPEC-2。
- 前置：真实 package.json。
- 输入与操作：读取清单 scripts.test 发现项，对 bin/config/ui 三分区分别以 `probe.test.ts` 与 `probe-tests.ts` 样例路径按通配正则匹配。
- 预期：每个分区至少有一个能覆盖 .ts 用例形态的发现项；迁移完成前 tests/bin 只有 `tests/bin/*.mjs` 通配，本例红灯。
- 实际文件/方法：

```code-ref-ts
{
  "path": "tests/config/package.test.ts",
  "method": "testDiscoveryCoversTsFormsInAllPartitions"
}
```

#### 异常流程

- 豁免专用用例：辅助模块合并（`i_startPreviewDev` / `i_stopPreviewDev` / `i_installClock` 以单一 .ts 实现保留原入口）与模块引用同步更新，不另立红灯用例——合并后的入口被既有 tests/ui 浏览器用例在运行时直接消费，入口缺失或引用未更新即模块加载失败、`npm test` 变红；行为等价性同样由既有 ui 用例全量运行把关（合并行为差异清单见 design.md「辅助模块合并」）。分区守护的形态正则更新由 SC-01/SC-03 与既有发现守护用例共同把关。

### SPEC-3 补齐测试所需的 `litenvi-node` 类型声明，迁移后的测试通过 `npm run lint`、`npm run typecheck` 和 `npm test`。

- 豁免专用用例：litenvi-node 1.3.0 已随全部 16 个门面模块交付 .d.mts 类型声明；2026-12-19 以临时探针（用后即删）核实 .mjs 用例迁移后将用的 API 面（lite-fs、lite-os.tmpdir、lite-child_process spawn timeout、lite-http、lite-server.t_port、lite-cmd-node、import.meta.dirname 等）在当前 tsconfig 下 `npx tsc --noEmit` 退出码 0（证据与命令见 design.md「类型声明核实」），类型声明无本单新增行为可立红灯。三条命令为交付验收门：迁移完成时由开发执行 `npm run lint`（0 错误 0 警告）、`npm run typecheck`、`npm test` 并在测试报告记录结果；若迁移中出现个别类型缺口，按 design.md 方案以项目侧最小 ambient 声明补齐。
