# 测试用例 — REQ-20261218-002

## 用例统计

共 5 个关联用例。分析阶段新增 3 个交付验收用例，另有 1 个版本一致性用例。开发阶段沿用四个用例；公开发布到 npm 后追加 1 个 prepack 钩子守护用例。

- 定向：`node --import tsx --test tests/config/package.test.ts`
- lint：`npm run lint` 通过。
- 定向结果：5 个关联用例全部通过。
- 人工复核：对照实际 dev 提交核对插件清单（工作区未发现）、变更内容、八项合入依据、文档准确性和逐份处理结论。

## 场景登记

- SCEN-01 版本清单与变更记录（对应：SPEC-01 SC-01）
- SCEN-02 中文发布文档与结论（对应：SPEC-02 SC-02）
- SCEN-03 缺件或信息不一致（对应：SPEC-03 SC-03）

## 规格用例

### SPEC-01 版本清单与变更记录。

版本计划 BLD-20261218-001 达到稳定且检查获准后，在 dev 上核对并同步项目自有版本字段。package.json 的 version、package-lock.json 的 version 和根包 version 均为 0.1.0，存在的项目插件清单也同步，依赖版本保持原值。中文 CHANGELOG.md 含 0.1.0 独立版本段落，记录本版变更，交付由开发阶段提交到 dev。

##### SC-01

```code-ref-js
{"path":"tests/config/package.test.ts","method":"testPackageVersionMatchesLockfile"}
```

读取实际清单的 0.1.0 版本和 CHANGELOG.md，核对该版本有独立标题及中文变更内容。另通过版本一致性用例检查锁文件两处字段，交付人核对 dev 提交及适用插件清单。

```code-ref-js
{"path":"tests/config/package.test.ts","method":"testReleaseChangelogMatchesManifest"}
```

### SPEC-02 中文发布文档与结论。

首次内部发布检查执行时，逐份核对中文 README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md 和 DESIGN.md，缺失则创建，已有且准确则保留。交付时条目 test-report.md 写明第 1 次、发布版本 0.1.0、版本计划、8 个依据条目的编号和每份文档的处理结论。根据人工答复，本次范围仅含中文，项目不对外发布，跳过 LICENSE.md 和翻译。

##### SC-02

核对实际清单的 private 为 true，从项目根读取六份中文文档并确认存在且有中文内容；报告的交付证据由 SC-03 核对。

```code-ref-js
{"path":"tests/config/package.test.ts","method":"testInternalReleaseDocumentsExist"}
```

### SPEC-03 缺件或信息不一致。

发布核对发现版本不一致、中文文档缺失或处理结论缺项时，检查未通过。补齐并复核后方可记录通过；未经确认的项目事实在报告标为「待确认」，记录受影响项。

##### SC-03

从实际清单和条目报告核对版本、轮次、版本计划、八个合入依据和六份文档。报告缺失或漏项时断言失败。人工复核结论及待确认事项。

```code-ref-js
{"path":"tests/config/package.test.ts","method":"testInternalReleaseReportEvidence"}
```

### SPEC-04 打包钩子不污染 npm pack 的 JSON 输出。

公开发布到 npm 后清单带 prepack 钩子（打包前构建 dist）。看板本地打包用 `npm pack --json` 的 stdout 核对包名、版本与文件名；钩子里的 vite build 默认把构建日志打到 stdout，会使整段输出不是合法 JSON，打包成功也被判为「产物校验失败 ?@?（无文件名）」（ATB 侧解析缺陷另见其仓库 BUG-20261219-012）。钩子链路调用 vite build 时必须显式压掉 stdout 日志。

##### SC-04

从真实清单顺着 `npm run` 把 prepack 解析到最终命令；命令调用 vite build 而未带 `--logLevel warn|error`、`-l warn|error` 或 `--silent` 时断言失败。把钩子改回 `npm run build`（build 为 `vite build`）时本例红灯。

```code-ref-js
{"path":"tests/config/package.test.ts","method":"testPrepackKeepsNpmPackJsonOutputClean"}
```
