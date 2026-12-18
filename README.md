# 成语合战（Idiom Defense）

合成塔防 + 成语拼词的微信小游戏（V2.0：固定 20 波 + 30 名历史 Boss）。怪物沿 S 形道路分 20 波进攻，每打完 4 波获得 10 个新字块；玩家拼出成语召唤武将，拖到路旁随机生成的格位上布阵，同将同级拖动合成升阶（落位二选一）；扛过 20 波后击退本关 Boss（历史昏君/奸臣）即可通关。目标用户：中小学生（教育向，无内购、纯本地存档）。

## 通过 npm 安装与启动

包发布到 npm 后，可用以下命令安装或升级到最新版本并启动浏览器试玩。请使用 Node.js 22.6 或更高版本。

```bash
npm install -g idiom-defense@latest --registry https://registry.npmjs.org/
idiom-defense serve
```

启动后打开终端显示的地址，默认是 `http://127.0.0.1:4173/`。按 `Ctrl+C` 停止服务。

## 文档

- [V2.4.2 需求梳理](docs/需求梳理-V2.4.2.md) —— 当前玩法与验收口径
- [试玩指南](GUIDE.md) · [功能清单](FEATURES.md) · [架构设计](DESIGN.md) · [变更记录](CHANGELOG.md)
- `UI_AI编程规格_v2.1.md` + `assets/resources/config/ui-tokens.json`（v2.2.0）—— UI 编程规格与机器可读 Token
- `UI设计评审与优化方案_v2.1.md` —— UI 评审记录
- `成语塔防_V2.1_UI可视化.html` —— 五屏视觉参考（数值以 Token 为准）
- `成语塔防_需求文档_v1.0.md` / `成语合战_详细设计_v1.0.md` —— V1.0 留档（名册/词库/拼词/合成规则沿用）
- [docs/调试与协作指南.md](docs/调试与协作指南.md) —— Git 协作、浏览器局域网预览、数值调参回路
- `tools/generation-report.md` / `tools/verification-report.md` —— 关卡烘焙与蒙特卡洛校验报告（含 V2.0 数值校准记录）

## 目录

```
assets/
  scripts/            # 游戏代码（Cocos Creator 3.8.x，逻辑内核零引擎依赖）
    config/         #   types + ConfigService + 数据校验器（C1–C8）
    core/           #   Rng（seeded PRNG）
    battle/         #   BattleCore（20波/发字暂停/Boss技能状态机）/ PathTrack / GameSession
    puzzle/         #   PuzzleCore（三态拼词 + 18格两代滚存字块经济 + combo）
    merge/          #   MergeCore（上阵锁定 + 合成落位二选一 + 手牌合成）
    ui/             #   GameController（共享 UI 控制器）+ Tokens.ts（构建期生成）
    cocos/          #   IdiomGame.ts（Cocos 参考组件，完整 UI 见 preview）
  resources/config/ # idioms / generals / balance / map-templates(S_MAIN) / levels(烘焙) / bosses / gridAnchors / ui-tokens
tools/              # 构建期工具（Node）
  validateConfigs.ts # 数据契约校验
  genLevels.ts       # 关卡生成器（§6.2 + 终点覆盖硬校验）
  buildAnchors.ts    # 格位锚点求解（§4.2.2）
  genTokens.ts       # ui-tokens.json → Tokens.ts
  verifyLevels.ts    # 蒙特卡洛可解性校验（§6.4，含校准记录）
tests/
  ui/                # 真实浏览器用例（home / campaign / stamina-revive / battle / puzzle / merge / general-stats / kernel-battle / puzzle-economy / diagnostics，经 idiom-defense serve 启动预览）
  config/            # 配置守护用例（package.json / eslint.config.mjs）
  bin/               # 命令入口测试（idiom-defense serve --help）
preview/            # 可直接试玩的浏览器 UI（Vite，750×1334 五分区布局；测试构建另有 /diagnostics.html 内核契约诊断页）
```

## 常用命令

```bash
npm install            # 安装开发依赖（tsx / typescript / vite）
npm run dev            # 浏览器试玩 http://localhost:5173/
npm run build          # 构建浏览器试玩到 dist/
npm run typecheck      # 纯 TS 内核与浏览器类型检查
npm run typecheck:cocos # Cocos 3.8 官方类型检查
npm run validate       # 配置契约校验（构建期必须通过）
npm run gen            # 烘焙 levels.json（30 关，格位 seed=n×7919 可复现）
npm run verify         # 蒙特卡洛校验（默认 200 次/关 strict + 100 次/关 assisted）
npm exec --prefix node_modules/litenvi-node -- playwright install --only-shell chromium  # 首次运行浏览器测试前安装无头 Chromium
npm test               # 三分区测试：浏览器 UI（tests/ui）+ 配置守护（tests/config）+ 命令测试（tests/bin）
```

> 测试构建（npm run dev 及 tests/ui 预览）额外提供 `/diagnostics.html` 内核契约诊断页：选择
> config-validate / rng-sample / slot-contract 场景、填写 JSON 参数并运行，页面调用生产内核
> （validateConfigs / Rng / GameSession / PathTrack）展示真实结果或诊断错误。正式构建
> （npm run build）不打包该入口，serve 产物访问诊断页返回 404。

调参流程：改 `assets/resources/config/*.json` → `npm run validate` → `npm run gen` → `npm run verify` → 看 `tools/verification-report.md`。

## 纯 TS 内核

`assets/scripts/{battle,puzzle,merge}` 与 `config` 不 import 任何引擎/微信 API，同一份代码跑在：

- 浏览器试玩运行时（UI 桥接层调用 `GameSession` 的命令/事件接口）
- Node 工具链（genLevels / verifyLevels headless 模拟）

## 数值校准（V2.0 重要）

文档推导值（怪血 300×1.045^n / Boss 18–22 倍 / 基地 8）经 `verifyLevels` 实测**不可通关**：
V2.0 沿用 V1.0 武将数值而怪物血量三倍于 V1.0 校准值。最终校准（§6.4 允许调系数不改结构）：
`monsterCurve = { baseHp: 215, growth: 1.011, bossGrowth: 1.022 }`、基地生命 10（§12-Q3 的 8/10 两档取 10）、
Boss `hpMul = 档次+13`（14–18）。配套实现修正：格位抽样增加"至少 1 个格位覆盖路径终点（≤260px）"硬校验，
否则 Boss 驻留后无解（需求 R4 的对策强化）。完整过程见 `tools/verification-report.md` 校准记录。

## UI 与引擎接入

浏览器预览按 `ui-tokens.json` v2.2.0 实现五屏（主战斗/发字/Boss 登场/警世录图鉴/结算）与五分区布局
（HUD 84 / 战场 642 / 手牌 104 / 拼词 64 / 字块 320）；颜色经 `tools/genTokens.ts` 注入 CSS 变量，单一真源。
Cocos 程序化参考组件 `assets/scripts/cocos/IdiomGame.ts` 保持官方类型检查通过；完整 UI 以浏览器预览为验收载体。
Cocos 场景创建、组件挂载和微信真机验证仍需在编辑器中完成。
