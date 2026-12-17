# BUG-20261217-003 UI 用例迁移后清理仅供旧测试使用的包导出入口

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T02:29:36.399Z

## 现象

当前 package.json 的 exports["."] 指向 src/index.ts，供 tests/export 使用 idiom-defense 包名导入。浏览器游戏从 preview/index.html 启动，idiom-defense serve 通过 bin 启动。待 BUG-20261217-002 完成、tests/export 清零后，核对包入口是否还有消费者。

### 验收条件

1. 核查仓库内的包名引用及已知调用方，确认 exports["."] 和 src/index.ts 是否仍有用途。
2. 若仅服务已迁移的测试，移除 exports 声明与无消费者的入口文件，并同步清单守护断言及运行文档。有实际消费者时保留入口并在条目中记录证据。
3. 验证 idiom-defense serve、浏览器首页及测试发现正常，运行 lint、类型检查和相关测试。

依赖 [BUG-20261217-002](../BUG-20261217-002/README.md)。

## 复现步骤

1.

## 期望行为
