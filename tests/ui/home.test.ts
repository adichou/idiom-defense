import assert from 'node:assert/strict';
import { test } from 'node:test';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_startPreview } from './support/preview';

// 启动预览命令，在真实浏览器中等待关卡首页完成渲染。
test('首页展示首关和开始守关按钮', async function testGameHome(t) {
  const port = await i_startPreview(t);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    const response = await page.goto(`http://127.0.0.1:${port}/`);
    assert.equal(response?.status(), 200, '游戏首页应返回 HTTP 200');
    const startButton = page.getByRole('button', { name: /开始守关/ });
    await startButton.waitFor({ state: 'visible', timeout: 10_000 });
    assert.ok(await startButton.isEnabled(), '首页的开始守关按钮应可用');
    assert.ok(await page.getByText(/第 01 关 · Boss/).isVisible(), '首页应展示首关信息');
  } finally {
    await browser.t_close();
  }
});
