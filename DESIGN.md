# 成语合战设计

浏览器入口位于 `preview/`，共享界面控制器位于 `assets/scripts/ui/`。控制器把页面操作转成游戏指令，`GameSession` 协调战斗、拼词与合成规则。内核使用 TypeScript，浏览器预览和关卡工具复用同一套规则。

游戏数据位于 `assets/resources/config/`。关卡生成由 `tools/genLevels.ts` 处理，配置校验与模拟核对分别由 `tools/validateConfigs.ts` 与 `tools/verifyLevels.ts` 执行。

界面、交互和数据口径见 [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md)。Cocos 接入路径与浏览器预览边界见[接入说明](docs/UI预览与接入.md)。
