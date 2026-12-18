# 分析确认答复 · BUG-20261218-002（第 1 轮）

## q1

答复：维持，mrmime 放在 dependencies。接受 registry 口径（atb-eslint-plugin 1.2.0 发布版）lint 的 1 处「无用运行时依赖」error 存续，等插件发布含 .ts 扫描修复的新版本并升级后消除。

补充说明：属主原话——当前用的是 atb-eslint-plugin 的本地目录做调试，应该是已经支持了 ts 的。本项目以依赖本地调试（atb-eslint-plugin、litenvi-node 链接到本地开发目录）为验收与合回口径，registry 口径的该处 error 不影响本单。

## q2

答复：不适用。q1 已选择维持 mrmime 进 dependencies，不采用「暂不恢复 mrmime」或其他处置。
