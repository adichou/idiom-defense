# UI 预览与 Cocos 接入

本次补上选关、战斗、拼词、手牌、拖拽上阵与合成、暂停、退出确认、成语释义、结算回顾、设置、家长模式和本地体力/解锁存档。两种表现层共用 `GameController → GameSession`，没有另写一套战斗规则。

## 浏览器试玩

```bash
npm install
npm run dev
```

本机打开 <http://localhost:5173/>。同一局域网用终端打印的 Network 地址访问，支持手机触控、鼠标拖拽和点击选择后上阵。首关需要先完成拼词、上阵，再手动开始；后续关卡使用配置中的准备倒计时。倍速从第 5 关显示。

- 视觉：米黄纸底、朱红按钮、黛蓝/青绿点缀；山水插画为本地 SVG，武将无人物立绘，怪物为几何色块。
- 交互：0.15 秒飞字、自动判定、0.8 秒释义卡、可伸缩拼词槽、可合成目标高亮、攻击线和合成环。
- 后台：切换标签页会暂停，回到前台后点击继续；浏览器同一帧短暂隐藏再显示不会误触发。
- 音频：浏览器首次交互后启用本地合成的轻音乐/音效，可独立关闭。
- 存档：`idiom-defense.save.v1`，浏览器使用 localStorage，Cocos 优先使用 `wx`，未提供 `wx` 时降级为 `sys.localStorage`。存储不可用仍能游玩，并显示提示。
- 体力：预扣、主动退出返还、失败不返还、离线按整周期恢复，均读取 balance.json。
- 广告：`npm run dev` 显示明确标注的开发模拟弹窗；取消不发奖，模拟看完才发奖。`npm run build` 的发布预览不模拟广告，广告不可用时正常提示。家长模式隐藏广告操作。

```bash
npm run build       # dist/ 静态试玩产物
npm run preview     # 默认 http://localhost:4173/
```

预览层没有第三方 CDN、字体和图片请求。浏览器版需要本地 HTTP 服务提供静态文件；它不是微信发布包。

## Cocos Creator 3.8.x

已提供 `assets/scripts/cocos/IdiomGame.ts`，使用 Graphics / Label 生成界面并复用文字节点，独立绘制动态怪物和弹道，不把 `cc` 引入内核。程序化界面包括 Home、Battle 及所有弹层，手牌以四张一页切换，触摸可拖拽或点选上阵。

1. 在 Cocos Creator 3.8.x 创建 **2D 工程**，将本仓库 `assets/` 合入工程。
2. 新建一个 2D 场景，保留默认 Canvas 和 UI Camera。
3. 在 Canvas 下创建空节点 `GameRoot`，位置归零、缩放为 1，把 `IdiomGame` 组件挂到该节点；组件会创建 UITransform 并设置 750×1334。
4. 编辑器设置设计分辨率 750×1334，预览此场景。组件保留顶部 88、底部约 68 的设计安全区，使用 SHOW_ALL 保持比例。
5. 如要检查广告分支，仅在开发预览勾选组件 `mockAds`。发布时必须保持关闭。
6. 微信构建使用竖屏。真实激励视频、正式音频资源及平台安全区的设备联调仍需在 Cocos/微信侧完成，未配置广告时不会发放奖励。

本机没有 Cocos Creator 编辑器，**未验证场景运行、微信构建、帧率或真机安全区**。已使用官方 `@cocos/creator-types@3.8.8` 检查组件 API；类型检查不等于引擎运行验收。

API 参考：[Graphics](https://docs.cocos.com/creator/3.8/api/en/class/GraphicsComponent)、[Label](https://docs.cocos.com/creator/3.8/manual/en/ui-system/components/editor/label.html)。

## 文件分工

| 文件 | 作用 |
|---|---|
| `assets/scripts/ui/GameController.ts` | 场景、弹层、引导、计时、命令守卫、广告模拟、结算与存档路由 |
| `assets/scripts/platform/LocalSave.ts` | 注入存储、数据校验、体力恢复、预扣与返还 |
| `assets/resources/ui/rules.json` | 表现时长、固定步长、倍速入口、四阶段分组 |
| `preview/main.ts` / `style.css` / `art.ts` | 浏览器 UI、响应式布局、山水与图标 |
| `preview/field.ts` / `sound.ts` | Canvas 战场与本地预览音频 |
| `assets/scripts/cocos/IdiomGame.ts` | Cocos 运行时界面与触摸适配 |
| `tests/ui.test.ts` | 通过界面命令验证引导、上阵/合成、暂停、存档与完整胜负流程 |

## 验证

```bash
npm run typecheck
npm run typecheck:cocos
npm run validate
npm test
npm run build
```

测试额外覆盖了场上合成消耗武将后，旧阵位战斗实体被移除的回归问题。所有游戏数值继续使用原配置，未改烘焙关卡或武将属性。
