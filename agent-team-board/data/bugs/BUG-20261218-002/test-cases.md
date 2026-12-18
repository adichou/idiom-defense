# BUG-20261218-002 用例清单

## 用例统计

- 总数：本轮新增 2 例（均为真实行为用例、均已登记红灯），豁免 1 项（lint 口径核验，理由见下）。
- 分组：EXPECT-01（serve-preview 的 Content-Type 由 mrmime 提供）1 例；EXPECT-02（清单与锁文件声明 mrmime 为运行时依赖）1 例；EXPECT-03（lint 两口径）豁免专用用例。
- 文件与方法：
  - tests/bin/serve-preview-mime-tests.mjs · testPreviewBinContentTypeComesFromMrmime（新增文件，npm test 经 `tests/bin/*.mjs` 发现）
  - tests/config/package.test.mjs · testManifestDeclaresMrmimeAsRuntimeDependency（新增用例，插在 shebang 用例之前）
- 当前红绿（2026-12-18 实测）：
  - dev（04267d4，无 mrmime）：两例均红，且红在决定性断言上——bin 用例红在 `.mp4 → application/octet-stream ≠ video/mp4`（bin 真实启动并响应请求），清单用例红在 `dependencies['mrmime'] undefined ≠ '2.0.1'`；无加载错误、无装配失败，属有效红灯。
  - 恢复 mrmime 的目标态（临时副本：清单 dependencies 含 mrmime 2.0.1、serve-preview 恢复 import、mrmime 2.0.1 装入 node_modules、锁文件同步）：两例均绿，同批既有 bin/config 用例（9 例）全绿。
- 用例影响（既有用例反查结论）：本单改动面为 package.json / package-lock.json / scripts/serve-preview.ts。反查全部调用与断言点后，既有用例均不受影响，保留不动：
  - tests/config/package.test.mjs 其余 4 例：断言 name、exports、lint 命令、test 发现覆盖、export 分区——均不涉及 mrmime 字段；testTestScriptCoversAllTestFiles 自动覆盖新增的 bin 用例文件（发现项 `tests/bin/*.mjs` 已命中），已实测仍绿。
  - tests/bin/serve-preview-help-tests.mjs：--help 帮助输出路径不受 Content-Type 实现影响，dev 与目标态均实测绿。
  - tests/ui/*.test.ts 经 tests/ui/support/preview.mjs 启动同一 bin：其请求的资源扩展名（html/js/css/json/图片等）在 mrmime 与静态表下映射一致，行为不变；全量 ui 回归由开发阶段与合回复验执行，本轮未重复跑（已在目标态临时副本跑通 bin/config 面）。

## 具体用例

### EXPECT-01 serve-preview 的 Content-Type 映射恢复由 mrmime 提供

#### 正常流程

##### SC-01 mrmime 独有类型不得回落二进制流、常规类型不回退

- 对应预期行为：EXPECT-01（README）。
- 前置数据：临时夹具目录含 clip.mp4 与 page.html 两个真实文件；虚拟全局安装项目 bin。
- 入口操作：以 serve 模式真实启动 scripts/serve-preview.ts（`idiom-defense serve <夹具目录>`），经内存 HTTP 各请求一次。
- 预期：`/clip.mp4` 返回 200 且 Content-Type 为 video/mp4——mrmime 提供的映射，静态表实现会回落 application/octet-stream（撤销静态表前本断言红）；`/page.html` 返回 200 且 Content-Type 为 text/html。
- 独立观测：HTTP 响应头（服务端真实 setHeader 结果），不读 bin 内部状态。

```code-ref-js
{
  "path": "tests/bin/serve-preview-mime-tests.mjs",
  "method": "testPreviewBinContentTypeComesFromMrmime"
}
```

### EXPECT-02 清单与锁文件把 mrmime 声明为运行时依赖

#### 正常流程

##### SC-02 dependencies 精确声明 mrmime 且锁文件同步、不回 devDependencies

- 对应预期行为：EXPECT-02（README，属主决定）。
- 前置数据：真实 package.json 与 package-lock.json（无夹具）。
- 入口操作：按 config 分区守护口径读取清单与锁文件（litenvi lite-fs，排除项目根走真实文件）。
- 预期：`dependencies['mrmime'] === '2.0.1'`（恢复被 04267d4 移除的原依赖、精确版本）；`devDependencies` 不含 mrmime（原样放回会被依赖作用域 lint 拒绝）；锁文件存在 `node_modules/mrmime` 条目且不标记 dev。
- 独立观测：清单与锁文件的真实磁盘内容。

```code-ref-js
{
  "path": "tests/config/package.test.mjs",
  "method": "testManifestDeclaresMrmimeAsRuntimeDependency"
}
```

### EXPECT-03 全仓 lint 两种口径

豁免专用用例：lint 结果不是项目源码的可单测行为，由 refine done 的 lint 核验与条目 README「lint 两口径实测结果」的真实运行记录承担（主仓口径 0 错 0 警已实测，为本单验收口径；registry 口径 1 error 已实测，属主已确认接受存续，不影响本单），不设重复的可执行用例。

## 未覆盖范围

- 插件版本矩阵的自动化用例（如「升级 atb-eslint-plugin 后 registry 口径自愈」）：依赖插件仓发版时点，不属于本仓可测行为；待插件发布升级后由合回复验的 lint 实测覆盖。
- serve 模式对未知扩展名的回落（application/octet-stream）：两种实现行为一致，非本单行为变化，不设专项用例。
