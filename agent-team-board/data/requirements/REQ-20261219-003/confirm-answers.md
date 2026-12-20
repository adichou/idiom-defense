## q1
答复：a、b、c 都不选——问题前提不成立，不需要升级，也不需要豁免通道。前两次 done 失败是因为 PATH 上的 atb 是 12-15 的旧构建，早于 12-16 的 TypeScript 支持（REQ-20261216-009），对 .ts 引用一律报「扩展名与语言不符」。现行构建（源码仓库 d3d64ea09，即 7777 看板所用）对 tests/config/package.test.ts 的两个引用实测可解析。请保留 test-cases.md 中 testStableReleaseReportEvidence、testPublicReleaseHasSingleMitLicense 两个 code-ref-js 引用块，去掉「按 --no-red-tests 交回」的文字标注，用现行构建的命令入口执行 refine done，不带 --no-red-tests，走常规核验。
补充说明：--no-red-tests 与引用块互斥是设计如此（有引用走常规核验），不是核验矛盾。若常规核验仍被拒，按拒绝信息原文修正后重试，不要再用 --no-red-tests 或去掉引用块。
