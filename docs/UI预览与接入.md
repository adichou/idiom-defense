# UI 预览与 Cocos 接入（V2.0）

V2.0 浏览器预览按 `config/ui-tokens.json`（v2.2.0）实现五屏五分区：主战斗 / 发字面板 / Boss 登场 / 警世录图鉴 / 结算。
选关、战斗、拼词、两代滚存字块、拖拽上阵与合成（落位二选一）、发字暂停、Boss 技能、暂停、退出确认、成语释义、
结算回顾、图鉴、设置、家长模式和本地体力/解锁存档全部接入。两种表现层共用 `GameController → GameSession`，没有另写一套战斗规则。

## 浏览器试玩

```bash
npm install
npm run dev
```

本机打开 <http://localhost:5173/>。舞台恒为 750×1334 设计分辨率：布局盒按视口中心定位（`left/top = 50% − 半宽/半高`），
再绕中心整体缩放（比例取"宽比 / 高比"较小者），所以任何窗口尺寸下都完整、居中。发字面板、弹窗、提示条、弃置气泡
全部放在舞台坐标系内，随舞台一起缩放。五分区高度按 Token：HUD 84 / 战场 642 / 手牌 104 / 拼词 64 / 字块 320。
支持手机触控、鼠标拖拽（手牌→格位、手牌→手牌、场上→场上合成）；也可点选手牌后再点格位。

- 视觉：颜色全部来自启动时注入的 CSS 变量（`tools/genTokens.ts` 生成 `Tokens.ts`，单一真源，零硬编码色值）；
  战场 Canvas 绘 S 形道路三层描边、远山/草地/溪流/花草/军帐装饰（z=5、不参与交互）、路径终点统帅军营基地
  （帅帐+帅旗+❤血徽章，与 HUD 同源、受击闪红震动、归零倒旗）。
- 交互：0.15 秒飞字、逐字自动判定、0.8 秒释义卡、3–8 格自适应拼词槽、可上阵/可合成格位金色高亮、
  合成落位二选一（两个原位各一圈金色呼吸光环，字母徽标 A/B 可直接点，或点气泡里的"留 A 位 / 留 B 位"）、
  0.08s 攻击线、0.4s 合成金环、长按 0.6s 弃置气泡。
- 字块：3×6=18 格，本批实线 / 上批虚线+"旧"角标 / 废字灰显"废"；溢出随机删上批 2 字（seed 可复现）。
- 发字：第 4/8/12/16/20 波清空后全场暂停 8 秒，面板显示 10 个新字 + 继续 + 换一批（每关 2 次，仅暂停期内可用）。
- Boss：第 20 波清空 → 登场过场（剪影/档次/姓名/史实/成语，可点击跳过）→ 入场；四技能（贪腐偷字/蛊惑停攻/召唤亲兵/护盾）。
- 后台：切换标签页会暂停，回到前台后点击继续。
- 音频：浏览器首次交互后启用本地合成的轻音乐/音效，可独立关闭。
- 存档：`idiom-defense.save.v2`（含图鉴 codex 与 bestRecord；v1 存档自动迁移，保留进度与体力）。浏览器使用 localStorage，
  Cocos 优先使用 `wx`，未提供 `wx` 时降级为 `sys.localStorage`。存储不可用仍能游玩，并显示提示。
- 广告：`npm run dev` 显示明确标注的开发模拟弹窗；取消不发奖，模拟看完才发奖。`npm run build` 的发布预览不模拟广告。
  家长模式隐藏广告操作。
- 倍速：第 1 关即解锁（V2.0 §4.6）。

```bash
npm run build       # dist/ 静态试玩产物
npm run preview     # 默认 http://localhost:4173/
```

预览层没有第三方 CDN、字体和图片请求。浏览器版需要本地 HTTP 服务提供静态文件；它不是微信发布包。

### 自动化测试句柄（仅 DEV 构建）

`window.__game`（GameController）、`window.__advance(秒)`（按 0.1s 步长推进对局并渲染一次）、`window.__render()`。
供 rAF 被节流的 webview 中做自动化验收：界面状态不依赖 `requestAnimationFrame`（渲染走定时器，心跳另有定时器兜底）。
交互逻辑（点击路由、拖放落点、长按）请用真实或脚本派发的指针/点击事件验证，不要只靠这些句柄改状态——
只查状态会漏掉事件接线类问题。

## Cocos Creator 3.8.x

已提供 `assets/scripts/cocos/IdiomGame.ts`（编译参考组件，已同步 V2 API 通过官方类型检查；完整五屏 UI 以浏览器预览为验收载体，
`npm run typecheck:cocos` 保证可编译）。组件使用 Graphics / Label 程序化绘制，不把 `cc` 引入内核；场上武将按 V2.2 锁定不可拖动换位，
场上→场上合成以"拖到目标位 + 默认落位"方式触发（完整落位二选一 UI 见 preview）。

1. 在 Cocos Creator 3.8.x 创建 **2D 工程**，将本仓库 `assets/` 合入工程。
2. 新建一个 2D 场景，保留默认 Canvas 和 UI Camera。
3. 在 Canvas 下创建空节点 `GameRoot`，位置归零、缩放为 1，把 `IdiomGame` 组件挂到该节点；组件会创建 UITransform 并设置 750×1334。
4. 编辑器设置设计分辨率 750×1334，预览此场景。
5. 如要检查广告分支，仅在开发预览勾选组件 `mockAds`。发布时必须保持关闭。
6. 微信构建使用竖屏。真实激励视频、正式音频资源及平台安全区的设备联调仍需在 Cocos/微信侧完成，未配置广告时不会发放奖励。

本机没有 Cocos Creator 编辑器，**未验证场景运行、微信构建、帧率或真机安全区**。已使用官方 `@cocos/creator-types@3.8.8`
检查组件 API；类型检查不等于引擎运行验收。

API 参考：[Graphics](https://docs.cocos.com/creator/3.8/api/en/class/GraphicsComponent)、[Label](https://docs.cocos.com/creator/3.8/manual/en/ui-system/components/editor/label.html)。

## 文件分工

| 文件 | 作用 |
|---|---|
| `assets/scripts/ui/GameController.ts` | 场景、弹层、发字暂停、Boss 过场、引导、计时、命令守卫、广告模拟、结算与存档路由 |
| `assets/scripts/ui/Tokens.ts` | 构建期由 ui-tokens.json 生成（`tools/genTokens.ts`），禁止手改 |
| `assets/scripts/platform/LocalSave.ts` | 注入存储、v2 数据校验、体力恢复、预扣与返还、图鉴收录、最佳记录 |
| `assets/resources/ui/rules.json` | 表现时长、固定步长、倍速入口、四阶段分组、弃置长按阈值 |
| `preview/main.ts` / `style.css` / `art.ts` | 浏览器五屏 UI、750×1334 舞台缩放、山水与图标 |
| `preview/field.ts` / `sound.ts` | Canvas 战场（路径/装饰/军营/怪物/Boss）与本地预览音频 |
| `assets/scripts/cocos/IdiomGame.ts` | Cocos 运行时界面与触摸适配（编译参考） |
| `tests/ui/battle·puzzle·merge.test.ts` | 真实浏览器用例验证引导、拼词、上阵/合成落位、发字暂停、复活、图鉴、存档与完整胜负流程（home / campaign 用例不变） |

## 验证

```bash
npm run typecheck
npm run typecheck:cocos
npm run validate
npm run gen
npm test
npm run verify
npm run build
```
