import browser from 'litenvi-node/lite-browser.mjs';type Page = ReturnType<typeof browser.t_page>;

// 在加载页面前安装虚拟时钟，允许用例推进真实页面的计时器和动画帧。
export async function i_installClock(page: Page): Promise<void> {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
}
