// 与 clock.ts 同一虚拟时钟装配的 .mjs 形态：供 .mjs 分区用例使用（ui 分区 ESLint 入口链分析
// 不跨 .ts 依赖，两份保持同语义：加载页面前安装虚拟时钟，允许用例推进真实页面的计时器与动画帧）。
export async function i_installClock(page) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
}
