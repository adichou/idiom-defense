## q1
答复：d。不改工具、不用 --no-red-tests、不引用绿灯护栏，按 v2 口径重排 README 规格清单：编号规格只保留有专用红灯用例的两项——「0.2.0 检查结论留痕」（引用 testStableReleaseReportEvidence）与「公开发布仓库交付唯一一份 MIT 许可证」（引用 testPublicReleaseHasSingleMitLicense），顺延编号为 SPEC-01、SPEC-02。
补充说明：原版本字段、发布文档两项领取时已满足、无新增行为，移出编号清单，改写为清单之前的「前置条件与执行步骤」正文（不带 SPEC-编号），原文要求一字不减，并注明由既有护栏用例覆盖。同步修订 test-cases.md 规格条目、SC 块、用例统计及 README 场景登记与验收标准，编号前后一致。用原 RUN-ID 带 NODE_OPTIONS="--import tsx" 重新 refine done。
