# BUG-20261217-003 用例文档 — 包导出入口清理

本单是删除性清理：移除 `package.json` 的 `exports` 声明与 `src/index.ts` 门面文件，并让守护断言、运行文档同步收敛。用例按 README 期望行为（EXPECT-01～05）分组；登记的用例全部是「清理后状态」的守护用例，当前为真实断言红灯，开发实施后转绿。

## 用例统计

- 总数：3 个红灯守护用例，0 个新增绿灯用例；全部位于 `tests/config/package.test.mjs`。
- 预期行为与用例对应：EXPECT-01 → SC-01；EXPECT-02 → SC-02、SC-03；EXPECT-03 → 豁免（承载者即 SC-01～SC-03 修订后的守护断言）；EXPECT-04 → 豁免（文档评审）；EXPECT-05 → 豁免（既有护栏承载）。
- 用例来源：上一轮分析（2026-12-18 凌晨，dev 尚未合回 BUG-20261217-002）登记；本轮重新分析时 BUG-20261217-002 已合回 dev（fix 提交 098bd8e），已把当前 dev 合并进本单工作区分支（合并干净），三条引用块原文未改，并在合并结果上逐条重新实测（结果见下），红灯性质与转绿条件仍然成立。
- 执行命令（与看板核验同口径，.mjs 用例不带加载器、按用例标题单例运行，工作区根执行）：
  - `node --test --test-name-pattern '^清单保留项目名称与 lint 命令且不再声明包导出入口$' tests/config/package.test.mjs`
  - `node --test --test-name-pattern '^无消费者的公开入口门面文件已删除$' tests/config/package.test.mjs`
  - `node --test --test-name-pattern '^仓库内不再有引用包名的模块导入$' tests/config/package.test.mjs`
  当前结果：3 例均 `not ok`、`failureType: 'testCodeFailure'`、`code: 'ERR_ASSERTION'`，退出码 1（2026-12-18 在合并 dev 后的工作区逐条实测）；整文件运行 8 例 = 本单 3 红 + dev 既有护栏 5 绿（含 BUG-20261217-002 清零用例与 BUG-20261218-002 mrmime 用例）；lint（`eslint --max-warnings 0 tests/config/package.test.mjs`）0 错误 0 警告。

### 用例影响（按被改动入口反查全部调用方）

改动入口是 `exports["."]` / `src/index.ts`。全仓反查于 2026-12-18 在当前 dev（合并后工作区）重做：包名模块导入（`from` / `import()` / `require()` 三种形式）零命中；`idiom-defense` 字符串仅以 localStorage 存档键（`idiom-defense.save.v1/v2`）、bin 命令名 `spawn('idiom-defense', …)`、mock 安装前缀（`/mock/idiom-defense-install`）等形式出现，均不是包导入。`src/index.ts` 的引用只剩清单声明、根 README 文档描述与本单守护断言。即入口当前 dev 上没有任何消费者；`tests/export` 的 13 处旧导入已随 BUG-20261217-002 合回清零。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| 清单保留项目名称、私有入口和 lint 命令 → 修订为「清单保留项目名称与 lint 命令且不再声明包导出入口」 | tests/config/package.test.mjs · testPackageManifest | EXPECT-01：入口断言从「必须指向 src/index.ts」反转为「不得声明 exports」 | 删除 `manifest.exports['.'] === './src/index.ts'` 断言，改为 `manifest.exports === undefined`；名称与 lint 断言保留 | 修改（红灯）：入口唯一消费者 tests/export 已由 BUG-20261217-002 合回清零。修订已落在工作区分支，dev 合并把 dev 版「入口必须存在」断言替换为本单红灯版本；当前红灯原因：清单仍声明 `exports["."]` | 见上文执行命令 |
| （新增）无消费者的公开入口门面文件已删除 | tests/config/package.test.mjs · testPublicEntryFacadeRemoved | EXPECT-02：门面文件从「存在」变为「必须不存在」 | 先读真实清单确认 exports 已移除（前提），再断言 `src/index.ts` 不存在 | 新增（红灯）：验收条件 2 要求删除无消费者入口文件。当前红灯原因：清单仍声明入口（预期 1 先红） | 见上文执行命令 |
| （新增）仓库内不再有引用包名的模块导入 | tests/config/package.test.mjs · testNoPackageNameImportsRemain | EXPECT-02：包名导入从「tests/export 7 文件 13 处」变为「全仓为零」 | 先读真实清单确认 exports 已移除（前提），再全仓扫描 JS/TS 源码断言命中为空；bin 命令名调用不算包导入 | 新增（红灯）：消费者清查固化为可执行守护，防止未来无声明引用包名。当前红灯原因：清单仍声明入口（前提断言先红）；扫描本身在当前 dev 已零命中，实施清理后转绿 | 见上文执行命令 |
| export 分区只保留内核与数据守护入口 | tests/config/package.test.mjs · testExportPartitionRetainsOnlyKernelEntries | 其 exports 断言（预期 2）与本单直接冲突；7 文件清单前提属 BUG-20261217-002 的迁移对照 | 入口断言在两单落地后必然失效 | 已由 BUG-20261217-002 合回（098bd8e）收敛：该用例被 `testExportPartitionClearedAfterMigration` 取代，新用例不再断言入口归属（其注释明示「exports['.'] 门面是否保留由 BUG-20261217-003 按实际消费者决定」）；两单冲突已随本轮 dev 合并消解，工作区实测该用例为绿 | 不在本单登记执行 |
| npm test 发现配置覆盖全部测试文件且无失效通配 | tests/config/package.test.mjs · testTestScriptCoversAllTestFiles | EXPECT-03 相关：scripts.test 移除 export 通配后仍需成立 | 无输入/预期变化（按真实清单与磁盘推导，不绑定具体通配） | 保留不动（核查依据：通配清单动态推导；dev 合并后实测通过） | 不在本单登记执行 |
| tests/bin、tests/ui 全部既有用例 | tests/bin/serve-preview-help-tests.mjs、serve-preview-mime-tests.mjs、tests/ui/*.test.* | EXPECT-05 回归证据 | 无输入/预期变化（bin 与预览不经 exports 引用任何模块） | 保留不动（护栏用例不登记，实施后以全量 npm test 作回归证据） | npm test（实施后全量） |

## 具体用例

### EXPECT-01 清单不再声明包导出入口

对应 README 期望行为 EXPECT-01：BUG-20261217-002 迁移清零、确认无消费者后，`package.json` 移除 `exports` 声明；验收判定为清单守护用例断言 `manifest.exports` 为 undefined，`npm run lint` 通过。

#### 正常流程

##### SC-01 清单保留项目名称与 lint 命令且不再声明包导出入口

从真实清单读取（lite-fs 放行项目根），断言项目名称、lint 命令保留，`exports` 声明移除。当前红灯原因：清单仍声明 `exports["."]` 指向 `src/index.ts`。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testPackageManifest"
}
```

### EXPECT-02 无消费者的入口文件与包名导入清零

对应 README 期望行为 EXPECT-02：删除 `src/index.ts`，全仓代码不再有引用包名的模块导入（静态 from、动态 `import()`、`require()` 三种形式；bin 命令名调用不算）；若未来重新引入包名导入，必须先恢复 `exports` 声明并登记消费者证据。

#### 正常流程

##### SC-02 无消费者的公开入口门面文件已删除

先读真实清单确认 `exports` 声明已移除（指针消失），再断言指针指向的 `src/index.ts` 已删除。当前红灯原因：清单仍声明入口、文件仍存在（本例在预期 1 即失败）。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testPublicEntryFacadeRemoved"
}
```

##### SC-03 仓库内不再有引用包名的模块导入

先读真实清单确认 `exports` 声明已移除（前提），再全仓扫描 JS/TS 源码（跳过 node_modules、构建产物、看板数据），断言包名导入命中清单为空。当前红灯原因：清单仍声明 `exports["."]`（前提断言先红，2026-12-18 实测失败于该断言）；全仓扫描本身在当前 dev 已零命中——`tests/export` 7 文件 13 处包名导入已随 BUG-20261217-002 合回清零，剩余 `idiom-defense` 字符串命中均为存档键、bin 命令名与 mock 安装前缀，不属于模块导入，因此实施清理后本例即可转绿。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testNoPackageNameImportsRemain"
}
```

### EXPECT-03 守护断言与测试发现同步收敛

豁免专用用例：该预期的可执行载体就是 SC-01～SC-03 修订/新增的守护断言（登记在 EXPECT-01/02 名下）；`testExportPartitionRetainsOnlyKernelEntries` 与 scripts.test 的 export 通配由 BUG-20261217-002 按其验收条件 3 改写/移除（见影响表），本单无可单独执行的额外新行为。

### EXPECT-04 运行文档同步

豁免专用用例：根 README 的目录树、分区说明与「纯 TS 内核」节同步属文档变更，无可执行断言入口，按 README 验收说明以文档评审核对。

### EXPECT-05 回归行为不受影响

豁免专用用例：回归由既有绿灯护栏承载（`tests/bin/serve-preview-help-tests.mjs` 命令帮助、`tests/ui/home.test.ts` 首页、`testTestScriptCoversAllTestFiles` 测试发现），护栏用例不登记、不写进条目用例；实施后以全量 `npm test`、`npm run lint`、`npm run typecheck` 通过作为回归证据。
