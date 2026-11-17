# 成语合战（Idiom Defense）

合成塔防 + 成语拼词的微信小游戏。怪物沿路径进攻，击杀掉落汉字字块；拼出成语召唤武将卡上阵防守，相同武将同等级拖拽合成升级。目标用户：中小学生（教育向，无内购、纯本地存档）。

## 文档

- `成语塔防_需求文档_v1.0.md` —— 需求（最高优先级）
- `成语合战_详细设计_v1.0.md` —— 技术设计、架构裁决（§11）、实测校准记录（§11.1）
- [docs/调试与协作指南.md](docs/调试与协作指南.md) —— Git 协作、浏览器局域网预览、数值调参回路
- `tools/generation-report.md` / `tools/verification-report.md` —— 关卡烘焙与蒙特卡洛校验报告

## 目录

```
assets/
  scripts/          # 游戏代码（Cocos Creator 3.8.x，逻辑内核零引擎依赖）
    config/         #   types + ConfigService + 数据校验器
    core/           #   Rng（seeded PRNG）等
    battle/         #   BattleCore / PathTrack / GameSession
    puzzle/         #   PuzzleCore（三态拼词判定 + 掉落偏置）
    merge/          #   MergeCore（手牌/上阵/合成）
  resources/config/ # idioms / generals / balance / map-templates / levels（烘焙产物）
tools/              # 构建期工具（Node）
  validateConfigs.ts # 数据契约校验
  genLevels.ts       # 关卡生成器（需求 §6.2，固定 seed 可复现）
  verifyLevels.ts    # 蒙特卡洛可解性校验（需求 §6.3）
  reorderSlots.ts    # 模板槽位按火力覆盖重排（幂等维护工具）
tests/              # node:test 单测（内核 + UI 控制器）
preview/            # 可直接试玩的浏览器 UI（Vite）
```

## 常用命令

```bash
npm install          # 安装开发依赖（tsx / typescript）
npm run dev          # 浏览器试玩 http://localhost:5173/
npm run build        # 构建浏览器试玩到 dist/
npm run typecheck    # 纯 TS 内核与浏览器类型检查
npm run typecheck:cocos # Cocos 3.8 官方类型检查
npm run validate     # 配置契约校验（构建期必须通过）
npm run gen          # 烘焙 levels.json（30 关，seed=20261117）
npm run verify       # 蒙特卡洛校验（默认 1000 次/关 strict + 500 次/关 assisted）
npm test             # 单测
```

调参流程：改 `assets/resources/config/*.json` → `npm run validate` → `npm run gen` → `npm run verify` → 看 `tools/verification-report.md`。

## 纯 TS 内核

`assets/scripts/{battle,puzzle,merge}` 与 `config` 不 import 任何引擎/微信 API，同一份代码跑在：

- Cocos Creator 小游戏运行时（UI 桥接层调用 `GameSession` 的命令/事件接口）
- Node 工具链（genLevels / verifyLevels headless 模拟）
- node:test 单测

## UI 与引擎接入

已提供国风浏览器试玩界面、共享 UI 控制器，以及 Cocos 程序化 UI 组件 `assets/scripts/cocos/IdiomGame.ts`。选关、拼词召唤、拖拽上阵/合成、暂停、结算、体力与存档均接入现有内核。

详见 [UI 预览与接入](docs/UI预览与接入.md)。Cocos 场景创建、组件挂载和微信真机验证仍需在编辑器中完成；本机未安装 Cocos Creator，当前通过官方引擎类型检查。
