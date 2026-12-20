# 测试用例 — REQ-20261219-003 0.2.0 发布检查第 1 次

## 用例统计

共 2 个本单新登记红灯用例，均在 `tests/config/package.test.ts`（配置守护分区）。规格清单只有 SPEC-01、SPEC-02，各有 1 个专用用例（SC-01、SC-02）。原「版本字段」「六份发布文档」两项领取时已满足、无新增行为，已移出编号规格清单，改写为 README「前置条件与执行步骤」正文，由既有护栏用例 testPackageVersionMatchesLockfile、testReleaseChangelogMatchesManifest、testInternalReleaseDocumentsExist 覆盖，不登记、不引用。已落盘并实测红灯，按 code-ref-js 引用登记，走 refine done 常规核验。

- 影响说明：本单只新增用例与条目文档，不改既有用例；反查 tests/config 分区无其他文件引用本单登记入口（两个新用例为本单新增具名方法，无既有调用方）。
- lint：`npm run lint` 通过（0 错误 0 警告）。
- 定向：`node --import tsx --test --test-name-pattern '0\.2\.0 发布检查报告|唯一一份 MIT' tests/config/package.test.ts`
- 当前红绿结果：2 个新登记用例均红灯（断言失败：条目 test-report.md 缺失；许可证候选文件 0 份、清单未声明 license），红灯来自本单尚未交付的行为，属有效红灯。
- 关联命令（开发跑绿用）：`node --import tsx --test tests/config/package.test.ts`、`npm run lint`
- 工具核验说明（2026-12-20）：前两轮 refine done 被拒（对 tests/config/package.test.ts 的引用报「扩展名与语言不符」）是因为命令入口用了 PATH 上的 atb 旧构建（12-15，早于 12-16 的 TypeScript 支持），不是用例或引用的问题。本轮改用源码仓库现行构建（d3d64ea09，即 7777 看板所用）的命令入口，保留两个 code-ref-js 引用，不带 --no-red-tests，走常规核验。
- 第三轮结果（2026-12-20）：现行构建已能解析两个 .ts 引用（不再报「扩展名与语言不符」），但被拒于「用例未唯一执行或名称未匹配」。原因：现行构建的 refine 红灯核验对 .ts 文件用裸 `node --test` 执行（未带项目声明的 `--import tsx` 加载器），本机 Node v22.12.0 报 ERR_UNKNOWN_FILE_EXTENSION，整个文件加载失败。同一文件用 `node --import tsx --test` 实测 18 例中仅本单 2 例红灯、均为 ERR_ASSERTION 有效断言红灯。已挂起待人工裁决。
- 第四轮（2026-12-20，人工已裁决选 b）：按裁决以 `NODE_OPTIONS="--import tsx"` 非默认环境、同一命令入口（源码仓库现行构建）重试 refine done，未带 --no-red-tests。原因：现行构建对 .ts 文件用裸 `node --test`，未带项目声明的 tsx 加载器，Node 22.12 无法加载。带上该环境变量后与项目 `npm test`（`node --import tsx --test`）同口径，实测 2 测 2 红，均为 ERR_ASSERTION 有效断言红灯。修复 atb（对 .ts 改用项目声明的运行器）不在本单处理，另行登记。
- 第四轮结果（2026-12-20）：红灯核验尚未执行到，先被规格映射核验拦下：SPEC-01、SPEC-02 各写了「豁免专用用例」行但没有用例引用。经核对现行构建源码（refine-spec-mapping.mjs、refine-verification.mjs）：豁免行只豁免「没有专用用例说明块」，不豁免「没有用例引用」；而本单领取时登记清单为空，新补的任何引用都算本轮新登记，必须是有效断言红灯。SPEC-01、SPEC-02 由领取时已存在的护栏用例覆盖且当前全绿，补引用必被红灯核验以「绿灯」拒绝，也无法在不编造行为的前提下写出真实红灯。已再次挂起待人工裁决。后续若获批，红灯核验同样需在 `NODE_OPTIONS="--import tsx"` 下执行。
- 第五轮（2026-12-20，人工已裁决选 d）：不改工具、不用 --no-red-tests、不引用绿灯护栏。按 v2 口径重排 README 规格清单：编号规格只保留有专用红灯用例的两项，原 SPEC-03「0.2.0 检查结论留痕」顺延为 SPEC-01（引用 testStableReleaseReportEvidence，说明块 SC-03 改号 SC-01），原 SPEC-04「公开发布仓库交付唯一一份 MIT 许可证」顺延为 SPEC-02（引用 testPublicReleaseHasSingleMitLicense，说明块 SC-04 改号 SC-02）；引用 JSON 与用例本体未改。原 SPEC-01、SPEC-02 移为 README「前置条件与执行步骤」，场景登记与验收标准同步调整。以 `NODE_OPTIONS="--import tsx"` 重试 refine done。

## 场景登记

- SCEN-01 检查报告留痕缺失（对应：SPEC-01 SC-01）
- SCEN-02 无许可证的公开发布仓库（对应：SPEC-02 SC-02）

## 规格用例

### SPEC-01 0.2.0 检查结论留痕。

开发完成后在本条目 test-report.md 写明：第 1 次、发布版本 0.2.0、版本计划 BLD-20261219-001、四个依据条目（BUG-20261218-003、BUG-20261218-004、REQ-20261218-001、REQ-20261218-002）的编号，以及上述六份发布文档逐份的处理结论。报告缺失或漏项时本次检查未通过，补齐并复核后方可记录通过。

##### SC-01

```code-ref-js
{"path":"tests/config/package.test.ts","method":"testStableReleaseReportEvidence"}
```

输入：真实清单版本与本条目报告路径；预期清单版本为 0.2.0、报告存在且含轮次、版本、版本计划、四个依据条目与六份文档处理结论。报告缺失或漏任一项时断言失败（当前红灯：报告尚未交付）。


### SPEC-02 公开发布仓库交付唯一一份 MIT 许可证。

根目录只保留一份许可证正文：先检查 LICENSE、LICENSE.md、LICENSE.txt、COPYING 等候选文件。当前工作区没有任何许可证候选文件，项目清单也未声明许可协议，按默认 MIT 协议准备一份正文（含 MIT 标识与授权条款原文），清单同步声明 license 为 MIT，与正文一致。已有合法许可证时沿用其原许可与版权信息，不因扩展名再生成一份；出现许可条款有实质差异的多份候选时，先由人工确认有效许可再清理（本轮无候选文件，无此情形）。

##### SC-02

```code-ref-js
{"path":"tests/config/package.test.ts","method":"testPublicReleaseHasSingleMitLicense"}
```

输入：项目根下许可证候选文件与清单 license 字段；预期候选中恰有一份、内容为 MIT 授权文本、清单 license 为 MIT。当前红灯：根目录无任何许可证文件、清单未声明 license；出现重复副本或非 MIT 声明时同样断言失败。

