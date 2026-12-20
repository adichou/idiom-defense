## 概览

- 关联提交：3 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：5 个
- 变更行数：新增 21 行 · 修改 0 行 · 删除 0 行

## 配置变更

- 本轮无

## 测试用例变更

- 用例总数：2（test-cases.md 登记引用解析到的现存用例）
- aa97f15 test: 0.2.0 发布检查第 1 次 REQ-20261219-003
  - `tests/config/package.test.ts`（修改文件）：行 +59 −0
    - + 
    - + /**
    - +  * 场景：0.2.0 稳定版首次发布检查完成后，检查结论必须留痕在条目报告里，缺检查、缺结论时无法追溯。
    - +  * 输入：REQ-20261219-003 的 0.2.0 发布检查报告、当前清单版本与版本计划 BLD-20261219-001。
    - +  * 预期：报告存在，写明第 1 次、版本 0.2.0、版本计划、四个已合入依据条目和六份发布文档的处理结论。
    - +  * 单号：REQ-20261219-003
    - +  */
    - + test('0.2.0 发布检查报告具备完整的复核依据', function testStableReleaseReportEvidence() {
    - +   fs.t_mock({ exclude: [fileURLToPath(f_root)] });
    - +   try {
    - +     // 输入：读取当前清单，并定位 0.2.0 发布检查的真实交付报告。
    - +     const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    - +     const reportPath = new URL('agent-team-board/data/requirements/REQ-20261219-003/test-report.md', f_root);
    - +     // 预期 1：清单版本为本次发布检查对应的 0.2.0；0.2.0 的首次检查必须交付报告。
    - +     assert.equal(manifest.version, '0.2.0', '本次发布检查对应的清单版本应为 0.2.0');
    - +     assert.ok(fs.existsSync(reportPath), '条目应交付 0.2.0 发布检查 test-report.md，缺少报告时验收失败');
    - +     const report = fs.readFileSync(reportPath, 'utf8');
    - +     // 预期 2：报告定位检查轮次、发布版本和版本计划。
    - +     assert.match(report, /第\s*1\s*次/, '报告应写明第 1 次发布检查');
    - +     assert.ok(report.includes('0.2.0'), '报告应写明发布版本 0.2.0');
    - +     assert.ok(report.includes('BLD-20261219-001'), '报告应写明版本计划 BLD-20261219-001');
    - +     // 预期 3：每个已合入依据条目和每份发布文档的处理结论均可在报告中定位。
    - +     for (const id of ['BUG-20261218-003', 'BUG-20261218-004', 'REQ-20261218-001', 'REQ-20261218-002']) {
    - +       assert.ok(report.includes(id), `报告应记录合入依据 ${id}`);
    - +     }
    - +     for (const file of f_releaseDocuments) {
    - +       assert.ok(report.includes(file), `报告应记录 ${file} 的处理结论`);
    - +     }
    - +   } finally {
    - +     fs.t_unmock();
    - +   }
    - + });
    - + 
    - + /**
    - +  * 场景：包已公开发布到 npm（清单不再声明 private），仓库必须交付一份且仅一份许可证正文。
    - +  * 输入：项目根下的许可证候选文件（LICENSE、LICENSE.md、LICENSE.txt、COPYING）与清单的 license 字段。
    - +  * 预期：候选文件中恰好存在一份许可证正文，内容为 MIT 授权文本；清单声明 license 为 MIT
    - +  *       （项目清单未声明许可协议时按默认 MIT 准备），不因扩展名重复生成多份副本。
    - +  * 单号：REQ-20261219-003
    - +  */
    - + test('公开发布的仓库交付唯一一份 MIT 许可证', function testPublicReleaseHasSingleMitLicense() {
    - +   fs.t_mock({ exclude: [fileURLToPath(f_root)] });
    - +   try {
    - +     // 输入：读取实际清单和许可证候选文件。
    - +     const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    - +     const candidates = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];
    - +     const present = candidates.filter((file) => fs.existsSync(new URL(file, f_root)));
    - +     // 预期 1：根目录恰好保留一份许可证正文，无重复副本。
    - +     assert.equal(present.length, 1, `根目录应恰好保留一份许可证正文（候选：${candidates.join('、')}），当前发现 ${present.length} 份`);
    - +     // 预期 2：许可证正文为 MIT 授权文本（项目清单未声明许可协议时默认按 MIT 准备）。
    - +     const license = fs.readFileSync(new URL(present[0], f_root), 'utf8');
    - +     assert.match(license, /\bMIT\b/, '许可证正文应声明 MIT 许可协议');
    - +     assert.match(license, /Permission is hereby granted, free of charge/, '许可证正文应包含 MIT 授权条款原文');
    - +     // 预期 3：清单把许可协议声明为 MIT，与许可证正文一致。
    - +     assert.equal(manifest.license, 'MIT', '项目清单应声明 license 为 MIT，与许可证正文一致');
    - +   } finally {
    - +     fs.t_unmock();
    - +   }
    - + });

## 公开接口变更

- 本轮无

## 需求说明文档变更

- b2df834 doc: 0.2.0 发布检查第 1 次 REQ-20261219-003
  - `agent-team-board/data/requirements/REQ-20261219-003/README.md`（修改文件）：行 +45 −1
    - + <!-- atb:root-docs GUIDE.md -->
    - + 
    - + ## 背景
    - + 
    - + - 版本计划 BLD-20261219-001 把版本从 0.1.0 推进到 0.2.0；本次包已公开发布到 npm（清单不再声明 private，见 CHANGELOG.md 的 0.2.0 段），因此这是首个公开发布版本的发布检查。
    - + - 依据当前已合入条目（4 个）：BUG-20261218-003、BUG-20261218-004、REQ-20261218-001、REQ-20261218-002（详见上文「发布检查」节）。
    - + 
    - + ## 痛点
    - + 
    - + - 版本号、变更记录、发布文档、许可证等发布要素分散多处，缺少发布时点的逐项核对留痕，出问题无法追溯当时依据了哪些条目、每份文档改了什么。
    - + - 0.1.0 检查（REQ-20261218-002）时项目还是私有内部发布，跳过了许可证；本版已公开发布到 npm，仓库却没有任何许可证正文，npm 包元数据也无 license 声明，法律状态不明确。
    - + - 检查结论此前只留在报告文字里，没有可执行守护：后续版本回退、报告或文档被误删不会被测试发现。
    - + 
    - + ## 前置条件与执行步骤
    - + 
    - + 本节两项在领取本单时即已满足、没有本单新增行为，不列入下方编号规格清单；要求原文一字不减，由领取时已存在的护栏用例覆盖：`tests/config/package.test.ts` 的 testPackageVersionMatchesLockfile、testReleaseChangelogMatchesManifest（版本字段与变更记录）与 testInternalReleaseDocumentsExist（六份发布文档）。本轮不引用这些护栏用例（护栏全绿，不登记）。
    - + 
    - + ### 前置一 版本字段与变更记录随 0.2.0 交付
    - + 
    - + package.json 的 version、package-lock.json 的顶层与根包 version 均为 0.2.0，工作区如存在插件清单等其余带版本字段的位置一并同步，依赖版本保持原值；写回失败（清单读不到、没有可写回的 version 字段等）即停在当前步骤如实说明，不得跳过或伪造，后续发布动作不再执行。中文 CHANGELOG.md 含 0.2.0 独立版本段落，记录本版变更。版本字段与变更记录随交付提交到 dev。
    - + 
    - + ### 前置二 逐份核对发布文档并留结论
    - + 
    - + 逐份核对中文 README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md：缺失则创建，已有且随本版内容准确则保留，需要优化的随本单开发完成修改。清单不再声明 private（已公开发布到 npm），六份文档均须存在且含中文正文。语言变体与翻译是否随本版交付：待确认（0.1.0 检查时人工确认仅中文；本版已公开发布，是否补充英文版由人工验收时确认，报告可标「待确认」）。
    - + 
    - + ## 规格
    - + 
    - + - SPEC-01 0.2.0 检查结论留痕。开发完成后在本条目 test-report.md 写明：第 1 次、发布版本 0.2.0、版本计划 BLD-20261219-001、四个依据条目（BUG-20261218-003、BUG-20261218-004、REQ-20261218-001、REQ-20261218-002）的编号，以及上述六份发布文档逐份的处理结论。报告缺失或漏项时本次检查未通过，补齐并复核后方可记录通过。
    - + 
    - + - SPEC-02 公开发布仓库交付唯一一份 MIT 许可证。根目录只保留一份许可证正文：先检查 LICENSE、LICENSE.md、LICENSE.txt、COPYING 等候选文件。当前工作区没有任何许可证候选文件，项目清单也未声明许可协议，按默认 MIT 协议准备一份正文（含 MIT 标识与授权条款原文），清单同步声明 license 为 MIT，与正文一致。已有合法许可证时沿用其原许可与版权信息，不因扩展名再生成一份；出现许可条款有实质差异的多份候选时，先由人工确认有效许可再清理（本轮无候选文件，无此情形）。
    - + 
    - + ## 界面展示
    - + 
    - + 本次为发布核对与文档、许可证交付，不涉及界面改动。
    - + 
    - + ## 场景登记
    - + 
    - + - SCEN-01 检查报告留痕缺失（对应：SPEC-01 SC-01）
    - + - SCEN-02 无许可证的公开发布仓库（对应：SPEC-02 SC-02）
    - + 
    - + - [ ] 前置一 版本字段与 0.2.0 变更段落一致（领取时已满足，护栏 testPackageVersionMatchesLockfile、testReleaseChangelogMatchesManifest 覆盖）
    - + - [ ] 前置二 六份中文发布文档齐全，逐份核对结论入报告（存在与中文正文由护栏 testInternalReleaseDocumentsExist 覆盖，内容准确性人工复核）
    - + - [ ] SPEC-01 本条目 test-report.md 具备第 1 次、0.2.0、BLD-20261219-001、四个依据条目与六份文档处理结论
    - + - [ ] SPEC-02 根目录恰有一份 MIT 许可证正文，清单 license 声明为 MIT
    - + 
    - − - [ ] （待补充）
## 产品文档变更

- b2df834 doc: 0.2.0 发布检查第 1 次 REQ-20261219-003
  - `GUIDE.md`（修改文件）：行 +3 −1
    - + 已通过 npm 全局安装时，在任意目录执行 `idiom-defense serve` 启动浏览器试玩，安装步骤见 [README](README.md)。
    - + 
    - + 本版已公开发布到 npm，采用 MIT 许可证，正文见 [LICENSE](LICENSE)。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。
    - − 本版为内部检查。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。

## 本次合回的文件

- `LICENSE`
- `package.json`
- `tests/config/package.test.ts`
- `GUIDE.md`
- `agent-team-board/data/requirements/REQ-20261219-003/README.md`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261219-003","commits":3,"excluded":0,"unreadable":[],"lineStats":{"added":21,"modified":0,"deleted":0},"timeline":[{"short":"b2df834","subject":"doc: 0.2.0 发布检查第 1 次 REQ-20261219-003","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261219-003/README.md","status":"M","lines":{"added":["<!-- atb:root-docs GUIDE.md -->","","## 背景","","- 版本计划 BLD-20261219-001 把版本从 0.1.0 推进到 0.2.0；本次包已公开发布到 npm（清单不再声明 private，见 CHANGELOG.md 的 0.2.0 段），因此这是首个公开发布版本的发布检查。","- 依据当前已合入条目（4 个）：BUG-20261218-003、BUG-20261218-004、REQ-20261218-001、REQ-20261218-002（详见上文「发布检查」节）。","","## 痛点","","- 版本号、变更记录、发布文档、许可证等发布要素分散多处，缺少发布时点的逐项核对留痕，出问题无法追溯当时依据了哪些条目、每份文档改了什么。","- 0.1.0 检查（REQ-20261218-002）时项目还是私有内部发布，跳过了许可证；本版已公开发布到 npm，仓库却没有任何许可证正文，npm 包元数据也无 license 声明，法律状态不明确。","- 检查结论此前只留在报告文字里，没有可执行守护：后续版本回退、报告或文档被误删不会被测试发现。","","## 前置条件与执行步骤","","本节两项在领取本单时即已满足、没有本单新增行为，不列入下方编号规格清单；要求原文一字不减，由领取时已存在的护栏用例覆盖：\u0060tests/config/package.test.ts\u0060 的 testPackageVersionMatchesLockfile、testReleaseChangelogMatchesManifest（版本字段与变更记录）与 testInternalReleaseDocumentsExist（六份发布文档）。本轮不引用这些护栏用例（护栏全绿，不登记）。","","### 前置一 版本字段与变更记录随 0.2.0 交付","","package.json 的 version、package-lock.json 的顶层与根包 version 均为 0.2.0，工作区如存在插件清单等其余带版本字段的位置一并同步，依赖版本保持原值；写回失败（清单读不到、没有可写回的 version 字段等）即停在当前步骤如实说明，不得跳过或伪造，后续发布动作不再执行。中文 CHANGELOG.md 含 0.2.0 独立版本段落，记录本版变更。版本字段与变更记录随交付提交到 dev。","","### 前置二 逐份核对发布文档并留结论","","逐份核对中文 README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md：缺失则创建，已有且随本版内容准确则保留，需要优化的随本单开发完成修改。清单不再声明 private（已公开发布到 npm），六份文档均须存在且含中文正文。语言变体与翻译是否随本版交付：待确认（0.1.0 检查时人工确认仅中文；本版已公开发布，是否补充英文版由人工验收时确认，报告可标「待确认」）。","","## 规格","","- SPEC-01 0.2.0 检查结论留痕。开发完成后在本条目 test-report.md 写明：第 1 次、发布版本 0.2.0、版本计划 BLD-20261219-001、四个依据条目（BUG-20261218-003、BUG-20261218-004、REQ-20261218-001、REQ-20261218-002）的编号，以及上述六份发布文档逐份的处理结论。报告缺失或漏项时本次检查未通过，补齐并复核后方可记录通过。","","- SPEC-02 公开发布仓库交付唯一一份 MIT 许可证。根目录只保留一份许可证正文：先检查 LICENSE、LICENSE.md、LICENSE.txt、COPYING 等候选文件。当前工作区没有任何许可证候选文件，项目清单也未声明许可协议，按默认 MIT 协议准备一份正文（含 MIT 标识与授权条款原文），清单同步声明 license 为 MIT，与正文一致。已有合法许可证时沿用其原许可与版权信息，不因扩展名再生成一份；出现许可条款有实质差异的多份候选时，先由人工确认有效许可再清理（本轮无候选文件，无此情形）。","","## 界面展示","","本次为发布核对与文档、许可证交付，不涉及界面改动。","","## 场景登记","","- SCEN-01 检查报告留痕缺失（对应：SPEC-01 SC-01）","- SCEN-02 无许可证的公开发布仓库（对应：SPEC-02 SC-02）","","- [ ] 前置一 版本字段与 0.2.0 变更段落一致（领取时已满足，护栏 testPackageVersionMatchesLockfile、testReleaseChangelogMatchesManifest 覆盖）","- [ ] 前置二 六份中文发布文档齐全，逐份核对结论入报告（存在与中文正文由护栏 testInternalReleaseDocumentsExist 覆盖，内容准确性人工复核）","- [ ] SPEC-01 本条目 test-report.md 具备第 1 次、0.2.0、BLD-20261219-001、四个依据条目与六份文档处理结论","- [ ] SPEC-02 根目录恰有一份 MIT 许可证正文，清单 license 声明为 MIT",""],"removed":["- [ ] （待补充）"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"ctx","t":"# REQ-20261219-003 0.2.0 发布检查第 1 次"},{"k":"ctx","t":""},{"k":"add","t":"<!-- atb:root-docs GUIDE.md -->"},{"k":"add","t":""},{"k":"ctx","t":"- 状态：submitted（待人工接受）"},{"k":"ctx","t":"- 创建：2026-12-19T04:51:10.606Z"},{"k":"ctx","t":""}]},{"start":30,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"- 开发完成后在本需求 test-report.md 写明：本次是第几次、依据了哪些条目或 Bug、每份文档的处理结论。"},{"k":"ctx","t":""},{"k":"add","t":"## 背景"},{"k":"add","t":""},{"k":"add","t":"- 版本计划 BLD-20261219-001 把版本从 0.1.0 推进到 0.2.0；本次包已公开发布到 npm（清单不再声明 private，见 CHANGELOG.md 的 0.2.0 段），因此这是首个公开发布版本的发布检查。"},{"k":"add","t":"- 依据当前已合入条目（4 个）：BUG-20261218-003、BUG-20261218-004、REQ-20261218-001、REQ-20261218-002（详见上文「发布检查」节）。"},{"k":"add","t":""},{"k":"add","t":"## 痛点"},{"k":"add","t":""},{"k":"add","t":"- 版本号、变更记录、发布文档、许可证等发布要素分散多处，缺少发布时点的逐项核对留痕，出问题无法追溯当时依据了哪些条目、每份文档改了什么。"},{"k":"add","t":"- 0.1.0 检查（REQ-20261218-002）时项目还是私有内部发布，跳过了许可证；本版已公开发布到 npm，仓库却没有任何许可证正文，npm 包元数据也无 license 声明，法律状态不明确。"},{"k":"add","t":"- 检查结论此前只留在报告文字里，没有可执行守护：后续版本回退、报告或文档被误删不会被测试发现。"},{"k":"add","t":""},{"k":"add","t":"## 前置条件与执行步骤"},{"k":"add","t":""},{"k":"add","t":"本节两项在领取本单时即已满足、没有本单新增行为，不列入下方编号规格清单；要求原文一字不减，由领取时已存在的护栏用例覆盖：\u0060tests/config/package.test.ts\u0060 的 testPackageVersionMatchesLockfile、testReleaseChangelogMatchesManifest（版本字段与变更记录）与 testInternalReleaseDocumentsExist（六份发布文档）。本轮不引用这些护栏用例（护栏全绿，不登记）。"},{"k":"add","t":""},{"k":"add","t":"### 前置一 版本字段与变更记录随 0.2.0 交付"},{"k":"add","t":""},{"k":"add","t":"package.json 的 version、package-lock.json 的顶层与根包 version 均为 0.2.0，工作区如存在插件清单等其余带版本字段的位置一并同步，依赖版本保持原值；写回失败（清单读不到、没有可写回的 version 字段等）即停在当前步骤如实说明，不得跳过或伪造，后续发布动作不再执行。中文 CHANGELOG.md 含 0.2.0 独立版本段落，记录本版变更。版本字段与变更记录随交付提交到 dev。"},{"k":"add","t":""},{"k":"add","t":"### 前置二 逐份核对发布文档并留结论"},{"k":"add","t":""},{"k":"add","t":"逐份核对中文 README.md、GUIDE.md、CHANGELOG.md、FEATURES.md、AGENTS.md、DESIGN.md：缺失则创建，已有且随本版内容准确则保留，需要优化的随本单开发完成修改。清单不再声明 private（已公开发布到 npm），六份文档均须存在且含中文正文。语言变体与翻译是否随本版交付：待确认（0.1.0 检查时人工确认仅中文；本版已公开发布，是否补充英文版由人工验收时确认，报告可标「待确认」）。"},{"k":"add","t":""},{"k":"add","t":"## 规格"},{"k":"add","t":""},{"k":"add","t":"- SPEC-01 0.2.0 检查结论留痕。开发完成后在本条目 test-report.md 写明：第 1 次、发布版本 0.2.0、版本计划 BLD-20261219-001、四个依据条目（BUG-20261218-003、BUG-20261218-004、REQ-20261218-001、REQ-20261218-002）的编号，以及上述六份发布文档逐份的处理结论。报告缺失或漏项时本次检查未通过，补齐并复核后方可记录通过。"},{"k":"add","t":""},{"k":"add","t":"- SPEC-02 公开发布仓库交付唯一一份 MIT 许可证。根目录只保留一份许可证正文：先检查 LICENSE、LICENSE.md、LICENSE.txt、COPYING 等候选文件。当前工作区没有任何许可证候选文件，项目清单也未声明许可协议，按默认 MIT 协议准备一份正文（含 MIT 标识与授权条款原文），清单同步声明 license 为 MIT，与正文一致。已有合法许可证时沿用其原许可与版权信息，不因扩展名再生成一份；出现许可条款有实质差异的多份候选时，先由人工确认有效许可再清理（本轮无候选文件，无此情形）。"},{"k":"add","t":""},{"k":"add","t":"## 界面展示"},{"k":"add","t":""},{"k":"add","t":"本次为发布核对与文档、许可证交付，不涉及界面改动。"},{"k":"add","t":""},{"k":"add","t":"## 场景登记"},{"k":"add","t":""},{"k":"add","t":"- SCEN-01 检查报告留痕缺失（对应：SPEC-01 SC-01）"},{"k":"add","t":"- SCEN-02 无许可证的公开发布仓库（对应：SPEC-02 SC-02）"},{"k":"add","t":""},{"k":"ctx","t":"## 验收标准"},{"k":"ctx","t":""},{"k":"del","t":"- [ ] （待补充）"},{"k":"add","t":"- [ ] 前置一 版本字段与 0.2.0 变更段落一致（领取时已满足，护栏 testPackageVersionMatchesLockfile、testReleaseChangelogMatchesManifest 覆盖）"},{"k":"add","t":"- [ ] 前置二 六份中文发布文档齐全，逐份核对结论入报告（存在与中文正文由护栏 testInternalReleaseDocumentsExist 覆盖，内容准确性人工复核）"},{"k":"add","t":"- [ ] SPEC-01 本条目 test-report.md 具备第 1 次、0.2.0、BLD-20261219-001、四个依据条目与六份文档处理结论"},{"k":"add","t":"- [ ] SPEC-02 根目录恰有一份 MIT 许可证正文，清单 license 声明为 MIT"},{"k":"add","t":""}]}]}}],"productDocs":[{"path":"GUIDE.md","status":"M","lines":{"added":["已通过 npm 全局安装时，在任意目录执行 \u0060idiom-defense serve\u0060 启动浏览器试玩，安装步骤见 [README](README.md)。","","本版已公开发布到 npm，采用 MIT 许可证，正文见 [LICENSE](LICENSE)。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。"],"removed":["本版为内部检查。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"执行 \u0060npm run build\u0060 生成浏览器试玩产物。局域网预览和调参步骤见[调试与协作指南](docs/调试与协作指南.md)。测试构建可在 \u0060/diagnostics.html\u0060 检查配置和内核契约。"},{"k":"ctx","t":""},{"k":"del","t":"本版为内部检查。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。"},{"k":"add","t":"已通过 npm 全局安装时，在任意目录执行 \u0060idiom-defense serve\u0060 启动浏览器试玩，安装步骤见 [README](README.md)。"},{"k":"add","t":""},{"k":"add","t":"本版已公开发布到 npm，采用 MIT 许可证，正文见 [LICENSE](LICENSE)。微信小游戏的场景接入和真机指标按[接入说明](docs/UI预览与接入.md)另行核对。"}]}]}}],"entryFields":[]},{"short":"aa97f15","subject":"test: 0.2.0 发布检查第 1 次 REQ-20261219-003","config":[],"tests":[{"path":"tests/config/package.test.ts","status":"M","added":[],"removed":[],"lines":{"added":["","/**"," * 场景：0.2.0 稳定版首次发布检查完成后，检查结论必须留痕在条目报告里，缺检查、缺结论时无法追溯。"," * 输入：REQ-20261219-003 的 0.2.0 发布检查报告、当前清单版本与版本计划 BLD-20261219-001。"," * 预期：报告存在，写明第 1 次、版本 0.2.0、版本计划、四个已合入依据条目和六份发布文档的处理结论。"," * 单号：REQ-20261219-003"," */","test('0.2.0 发布检查报告具备完整的复核依据', function testStableReleaseReportEvidence() {","  fs.t_mock({ exclude: [fileURLToPath(f_root)] });","  try {","    // 输入：读取当前清单，并定位 0.2.0 发布检查的真实交付报告。","    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));","    const reportPath = new URL('agent-team-board/data/requirements/REQ-20261219-003/test-report.md', f_root);","    // 预期 1：清单版本为本次发布检查对应的 0.2.0；0.2.0 的首次检查必须交付报告。","    assert.equal(manifest.version, '0.2.0', '本次发布检查对应的清单版本应为 0.2.0');","    assert.ok(fs.existsSync(reportPath), '条目应交付 0.2.0 发布检查 test-report.md，缺少报告时验收失败');","    const report = fs.readFileSync(reportPath, 'utf8');","    // 预期 2：报告定位检查轮次、发布版本和版本计划。","    assert.match(report, /第\\s*1\\s*次/, '报告应写明第 1 次发布检查');","    assert.ok(report.includes('0.2.0'), '报告应写明发布版本 0.2.0');","    assert.ok(report.includes('BLD-20261219-001'), '报告应写明版本计划 BLD-20261219-001');","    // 预期 3：每个已合入依据条目和每份发布文档的处理结论均可在报告中定位。","    for (const id of ['BUG-20261218-003', 'BUG-20261218-004', 'REQ-20261218-001', 'REQ-20261218-002']) {","      assert.ok(report.includes(id), \u0060报告应记录合入依据 ${id}\u0060);","    }","    for (const file of f_releaseDocuments) {","      assert.ok(report.includes(file), \u0060报告应记录 ${file} 的处理结论\u0060);","    }","  } finally {","    fs.t_unmock();","  }","});","","/**"," * 场景：包已公开发布到 npm（清单不再声明 private），仓库必须交付一份且仅一份许可证正文。"," * 输入：项目根下的许可证候选文件（LICENSE、LICENSE.md、LICENSE.txt、COPYING）与清单的 license 字段。"," * 预期：候选文件中恰好存在一份许可证正文，内容为 MIT 授权文本；清单声明 license 为 MIT"," *       （项目清单未声明许可协议时按默认 MIT 准备），不因扩展名重复生成多份副本。"," * 单号：REQ-20261219-003"," */","test('公开发布的仓库交付唯一一份 MIT 许可证', function testPublicReleaseHasSingleMitLicense() {","  fs.t_mock({ exclude: [fileURLToPath(f_root)] });","  try {","    // 输入：读取实际清单和许可证候选文件。","    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));","    const candidates = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];","    const present = candidates.filter((file) => fs.existsSync(new URL(file, f_root)));","    // 预期 1：根目录恰好保留一份许可证正文，无重复副本。","    assert.equal(present.length, 1, \u0060根目录应恰好保留一份许可证正文（候选：${candidates.join('、')}），当前发现 ${present.length} 份\u0060);","    // 预期 2：许可证正文为 MIT 授权文本（项目清单未声明许可协议时默认按 MIT 准备）。","    const license = fs.readFileSync(new URL(present[0], f_root), 'utf8');","    assert.match(license, /\\bMIT\\b/, '许可证正文应声明 MIT 许可协议');","    assert.match(license, /Permission is hereby granted, free of charge/, '许可证正文应包含 MIT 授权条款原文');","    // 预期 3：清单把许可协议声明为 MIT，与许可证正文一致。","    assert.equal(manifest.license, 'MIT', '项目清单应声明 license 为 MIT，与许可证正文一致');","  } finally {","    fs.t_unmock();","  }","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":688,"rows":[{"k":"ctx","t":"    fs.t_unmock();"},{"k":"ctx","t":"  }"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：0.2.0 稳定版首次发布检查完成后，检查结论必须留痕在条目报告里，缺检查、缺结论时无法追溯。"},{"k":"add","t":" * 输入：REQ-20261219-003 的 0.2.0 发布检查报告、当前清单版本与版本计划 BLD-20261219-001。"},{"k":"add","t":" * 预期：报告存在，写明第 1 次、版本 0.2.0、版本计划、四个已合入依据条目和六份发布文档的处理结论。"},{"k":"add","t":" * 单号：REQ-20261219-003"},{"k":"add","t":" */"},{"k":"add","t":"test('0.2.0 发布检查报告具备完整的复核依据', function testStableReleaseReportEvidence() {"},{"k":"add","t":"  fs.t_mock({ exclude: [fileURLToPath(f_root)] });"},{"k":"add","t":"  try {"},{"k":"add","t":"    // 输入：读取当前清单，并定位 0.2.0 发布检查的真实交付报告。"},{"k":"add","t":"    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));"},{"k":"add","t":"    const reportPath = new URL('agent-team-board/data/requirements/REQ-20261219-003/test-report.md', f_root);"},{"k":"add","t":"    // 预期 1：清单版本为本次发布检查对应的 0.2.0；0.2.0 的首次检查必须交付报告。"},{"k":"add","t":"    assert.equal(manifest.version, '0.2.0', '本次发布检查对应的清单版本应为 0.2.0');"},{"k":"add","t":"    assert.ok(fs.existsSync(reportPath), '条目应交付 0.2.0 发布检查 test-report.md，缺少报告时验收失败');"},{"k":"add","t":"    const report = fs.readFileSync(reportPath, 'utf8');"},{"k":"add","t":"    // 预期 2：报告定位检查轮次、发布版本和版本计划。"},{"k":"add","t":"    assert.match(report, /第\\s*1\\s*次/, '报告应写明第 1 次发布检查');"},{"k":"add","t":"    assert.ok(report.includes('0.2.0'), '报告应写明发布版本 0.2.0');"},{"k":"add","t":"    assert.ok(report.includes('BLD-20261219-001'), '报告应写明版本计划 BLD-20261219-001');"},{"k":"add","t":"    // 预期 3：每个已合入依据条目和每份发布文档的处理结论均可在报告中定位。"},{"k":"add","t":"    for (const id of ['BUG-20261218-003', 'BUG-20261218-004', 'REQ-20261218-001', 'REQ-20261218-002']) {"},{"k":"add","t":"      assert.ok(report.includes(id), \u0060报告应记录合入依据 ${id}\u0060);"},{"k":"add","t":"    }"},{"k":"add","t":"    for (const file of f_releaseDocuments) {"},{"k":"add","t":"      assert.ok(report.includes(file), \u0060报告应记录 ${file} 的处理结论\u0060);"},{"k":"add","t":"    }"},{"k":"add","t":"  } finally {"},{"k":"add","t":"    fs.t_unmock();"},{"k":"add","t":"  }"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：包已公开发布到 npm（清单不再声明 private），仓库必须交付一份且仅一份许可证正文。"},{"k":"add","t":" * 输入：项目根下的许可证候选文件（LICENSE、LICENSE.md、LICENSE.txt、COPYING）与清单的 license 字段。"},{"k":"add","t":" * 预期：候选文件中恰好存在一份许可证正文，内容为 MIT 授权文本；清单声明 license 为 MIT"},{"k":"add","t":" *       （项目清单未声明许可协议时按默认 MIT 准备），不因扩展名重复生成多份副本。"},{"k":"add","t":" * 单号：REQ-20261219-003"},{"k":"add","t":" */"},{"k":"add","t":"test('公开发布的仓库交付唯一一份 MIT 许可证', function testPublicReleaseHasSingleMitLicense() {"},{"k":"add","t":"  fs.t_mock({ exclude: [fileURLToPath(f_root)] });"},{"k":"add","t":"  try {"},{"k":"add","t":"    // 输入：读取实际清单和许可证候选文件。"},{"k":"add","t":"    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));"},{"k":"add","t":"    const candidates = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];"},{"k":"add","t":"    const present = candidates.filter((file) => fs.existsSync(new URL(file, f_root)));"},{"k":"add","t":"    // 预期 1：根目录恰好保留一份许可证正文，无重复副本。"},{"k":"add","t":"    assert.equal(present.length, 1, \u0060根目录应恰好保留一份许可证正文（候选：${candidates.join('、')}），当前发现 ${present.length} 份\u0060);"},{"k":"add","t":"    // 预期 2：许可证正文为 MIT 授权文本（项目清单未声明许可协议时默认按 MIT 准备）。"},{"k":"add","t":"    const license = fs.readFileSync(new URL(present[0], f_root), 'utf8');"},{"k":"add","t":"    assert.match(license, /\\bMIT\\b/, '许可证正文应声明 MIT 许可协议');"},{"k":"add","t":"    assert.match(license, /Permission is hereby granted, free of charge/, '许可证正文应包含 MIT 授权条款原文');"},{"k":"add","t":"    // 预期 3：清单把许可协议声明为 MIT，与许可证正文一致。"},{"k":"add","t":"    assert.equal(manifest.license, 'MIT', '项目清单应声明 license 为 MIT，与许可证正文一致');"},{"k":"add","t":"  } finally {"},{"k":"add","t":"    fs.t_unmock();"},{"k":"add","t":"  }"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[],"productDocs":[],"entryFields":[]},{"short":"7192aca","subject":"feat: 0.2.0 发布检查第 1 次 REQ-20261219-003","config":[{"path":"package.json","status":"M","lines":{"added":["  \"license\": \"MIT\","],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":5,"rows":[{"k":"ctx","t":"    \"registry\": \"https://registry.npmjs.org/\""},{"k":"ctx","t":"  },"},{"k":"ctx","t":"  \"type\": \"module\","},{"k":"add","t":"  \"license\": \"MIT\","},{"k":"ctx","t":"  \"description\": \"成语合战 · 合成塔防 + 成语拼词（微信小游戏，Cocos Creator 3.8.x）\","},{"k":"ctx","t":"  \"scripts\": {"},{"k":"ctx","t":"    \"typecheck\": \"tsc --noEmit\","}]}]},"deps":{"added":[],"changed":[],"removed":[]}}],"tests":[],"api":[],"docs":[],"productDocs":[],"entryFields":[]}],"config":[],"deps":{"files":["package.json"],"added":[],"changed":[],"removed":[]},"tests":[{"path":"tests/config/package.test.ts","status":"M","added":[],"removed":[],"lines":{"added":["","/**"," * 场景：0.2.0 稳定版首次发布检查完成后，检查结论必须留痕在条目报告里，缺检查、缺结论时无法追溯。"," * 输入：REQ-20261219-003 的 0.2.0 发布检查报告、当前清单版本与版本计划 BLD-20261219-001。"," * 预期：报告存在，写明第 1 次、版本 0.2.0、版本计划、四个已合入依据条目和六份发布文档的处理结论。"," * 单号：REQ-20261219-003"," */","test('0.2.0 发布检查报告具备完整的复核依据', function testStableReleaseReportEvidence() {","  fs.t_mock({ exclude: [fileURLToPath(f_root)] });","  try {","    // 输入：读取当前清单，并定位 0.2.0 发布检查的真实交付报告。","    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));","    const reportPath = new URL('agent-team-board/data/requirements/REQ-20261219-003/test-report.md', f_root);","    // 预期 1：清单版本为本次发布检查对应的 0.2.0；0.2.0 的首次检查必须交付报告。","    assert.equal(manifest.version, '0.2.0', '本次发布检查对应的清单版本应为 0.2.0');","    assert.ok(fs.existsSync(reportPath), '条目应交付 0.2.0 发布检查 test-report.md，缺少报告时验收失败');","    const report = fs.readFileSync(reportPath, 'utf8');","    // 预期 2：报告定位检查轮次、发布版本和版本计划。","    assert.match(report, /第\\s*1\\s*次/, '报告应写明第 1 次发布检查');","    assert.ok(report.includes('0.2.0'), '报告应写明发布版本 0.2.0');","    assert.ok(report.includes('BLD-20261219-001'), '报告应写明版本计划 BLD-20261219-001');","    // 预期 3：每个已合入依据条目和每份发布文档的处理结论均可在报告中定位。","    for (const id of ['BUG-20261218-003', 'BUG-20261218-004', 'REQ-20261218-001', 'REQ-20261218-002']) {","      assert.ok(report.includes(id), \u0060报告应记录合入依据 ${id}\u0060);","    }","    for (const file of f_releaseDocuments) {","      assert.ok(report.includes(file), \u0060报告应记录 ${file} 的处理结论\u0060);","    }","  } finally {","    fs.t_unmock();","  }","});","","/**"," * 场景：包已公开发布到 npm（清单不再声明 private），仓库必须交付一份且仅一份许可证正文。"," * 输入：项目根下的许可证候选文件（LICENSE、LICENSE.md、LICENSE.txt、COPYING）与清单的 license 字段。"," * 预期：候选文件中恰好存在一份许可证正文，内容为 MIT 授权文本；清单声明 license 为 MIT"," *       （项目清单未声明许可协议时按默认 MIT 准备），不因扩展名重复生成多份副本。"," * 单号：REQ-20261219-003"," */","test('公开发布的仓库交付唯一一份 MIT 许可证', function testPublicReleaseHasSingleMitLicense() {","  fs.t_mock({ exclude: [fileURLToPath(f_root)] });","  try {","    // 输入：读取实际清单和许可证候选文件。","    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));","    const candidates = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];","    const present = candidates.filter((file) => fs.existsSync(new URL(file, f_root)));","    // 预期 1：根目录恰好保留一份许可证正文，无重复副本。","    assert.equal(present.length, 1, \u0060根目录应恰好保留一份许可证正文（候选：${candidates.join('、')}），当前发现 ${present.length} 份\u0060);","    // 预期 2：许可证正文为 MIT 授权文本（项目清单未声明许可协议时默认按 MIT 准备）。","    const license = fs.readFileSync(new URL(present[0], f_root), 'utf8');","    assert.match(license, /\\bMIT\\b/, '许可证正文应声明 MIT 许可协议');","    assert.match(license, /Permission is hereby granted, free of charge/, '许可证正文应包含 MIT 授权条款原文');","    // 预期 3：清单把许可协议声明为 MIT，与许可证正文一致。","    assert.equal(manifest.license, 'MIT', '项目清单应声明 license 为 MIT，与许可证正文一致');","  } finally {","    fs.t_unmock();","  }","});"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":688,"rows":[{"k":"ctx","t":"    fs.t_unmock();"},{"k":"ctx","t":"  }"},{"k":"ctx","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：0.2.0 稳定版首次发布检查完成后，检查结论必须留痕在条目报告里，缺检查、缺结论时无法追溯。"},{"k":"add","t":" * 输入：REQ-20261219-003 的 0.2.0 发布检查报告、当前清单版本与版本计划 BLD-20261219-001。"},{"k":"add","t":" * 预期：报告存在，写明第 1 次、版本 0.2.0、版本计划、四个已合入依据条目和六份发布文档的处理结论。"},{"k":"add","t":" * 单号：REQ-20261219-003"},{"k":"add","t":" */"},{"k":"add","t":"test('0.2.0 发布检查报告具备完整的复核依据', function testStableReleaseReportEvidence() {"},{"k":"add","t":"  fs.t_mock({ exclude: [fileURLToPath(f_root)] });"},{"k":"add","t":"  try {"},{"k":"add","t":"    // 输入：读取当前清单，并定位 0.2.0 发布检查的真实交付报告。"},{"k":"add","t":"    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));"},{"k":"add","t":"    const reportPath = new URL('agent-team-board/data/requirements/REQ-20261219-003/test-report.md', f_root);"},{"k":"add","t":"    // 预期 1：清单版本为本次发布检查对应的 0.2.0；0.2.0 的首次检查必须交付报告。"},{"k":"add","t":"    assert.equal(manifest.version, '0.2.0', '本次发布检查对应的清单版本应为 0.2.0');"},{"k":"add","t":"    assert.ok(fs.existsSync(reportPath), '条目应交付 0.2.0 发布检查 test-report.md，缺少报告时验收失败');"},{"k":"add","t":"    const report = fs.readFileSync(reportPath, 'utf8');"},{"k":"add","t":"    // 预期 2：报告定位检查轮次、发布版本和版本计划。"},{"k":"add","t":"    assert.match(report, /第\\s*1\\s*次/, '报告应写明第 1 次发布检查');"},{"k":"add","t":"    assert.ok(report.includes('0.2.0'), '报告应写明发布版本 0.2.0');"},{"k":"add","t":"    assert.ok(report.includes('BLD-20261219-001'), '报告应写明版本计划 BLD-20261219-001');"},{"k":"add","t":"    // 预期 3：每个已合入依据条目和每份发布文档的处理结论均可在报告中定位。"},{"k":"add","t":"    for (const id of ['BUG-20261218-003', 'BUG-20261218-004', 'REQ-20261218-001', 'REQ-20261218-002']) {"},{"k":"add","t":"      assert.ok(report.includes(id), \u0060报告应记录合入依据 ${id}\u0060);"},{"k":"add","t":"    }"},{"k":"add","t":"    for (const file of f_releaseDocuments) {"},{"k":"add","t":"      assert.ok(report.includes(file), \u0060报告应记录 ${file} 的处理结论\u0060);"},{"k":"add","t":"    }"},{"k":"add","t":"  } finally {"},{"k":"add","t":"    fs.t_unmock();"},{"k":"add","t":"  }"},{"k":"add","t":"});"},{"k":"add","t":""},{"k":"add","t":"/**"},{"k":"add","t":" * 场景：包已公开发布到 npm（清单不再声明 private），仓库必须交付一份且仅一份许可证正文。"},{"k":"add","t":" * 输入：项目根下的许可证候选文件（LICENSE、LICENSE.md、LICENSE.txt、COPYING）与清单的 license 字段。"},{"k":"add","t":" * 预期：候选文件中恰好存在一份许可证正文，内容为 MIT 授权文本；清单声明 license 为 MIT"},{"k":"add","t":" *       （项目清单未声明许可协议时按默认 MIT 准备），不因扩展名重复生成多份副本。"},{"k":"add","t":" * 单号：REQ-20261219-003"},{"k":"add","t":" */"},{"k":"add","t":"test('公开发布的仓库交付唯一一份 MIT 许可证', function testPublicReleaseHasSingleMitLicense() {"},{"k":"add","t":"  fs.t_mock({ exclude: [fileURLToPath(f_root)] });"},{"k":"add","t":"  try {"},{"k":"add","t":"    // 输入：读取实际清单和许可证候选文件。"},{"k":"add","t":"    const manifest = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));"},{"k":"add","t":"    const candidates = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'COPYING'];"},{"k":"add","t":"    const present = candidates.filter((file) => fs.existsSync(new URL(file, f_root)));"},{"k":"add","t":"    // 预期 1：根目录恰好保留一份许可证正文，无重复副本。"},{"k":"add","t":"    assert.equal(present.length, 1, \u0060根目录应恰好保留一份许可证正文（候选：${candidates.join('、')}），当前发现 ${present.length} 份\u0060);"},{"k":"add","t":"    // 预期 2：许可证正文为 MIT 授权文本（项目清单未声明许可协议时默认按 MIT 准备）。"},{"k":"add","t":"    const license = fs.readFileSync(new URL(present[0], f_root), 'utf8');"},{"k":"add","t":"    assert.match(license, /\\bMIT\\b/, '许可证正文应声明 MIT 许可协议');"},{"k":"add","t":"    assert.match(license, /Permission is hereby granted, free of charge/, '许可证正文应包含 MIT 授权条款原文');"},{"k":"add","t":"    // 预期 3：清单把许可协议声明为 MIT，与许可证正文一致。"},{"k":"add","t":"    assert.equal(manifest.license, 'MIT', '项目清单应声明 license 为 MIT，与许可证正文一致');"},{"k":"add","t":"  } finally {"},{"k":"add","t":"    fs.t_unmock();"},{"k":"add","t":"  }"},{"k":"add","t":"});"}]}]}}],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261219-003/README.md","status":"M"}],"productDocs":[{"path":"GUIDE.md","status":"M"}],"entryFields":[],"testCases":{"total":2,"invalidRefs":[]}}
```
