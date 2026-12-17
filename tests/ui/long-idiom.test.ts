import assert from 'node:assert/strict';
import { test } from 'node:test';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview.mjs';

// 开局准备完整的六字成语，逐字操作保留前缀，完成后验证手牌等级。
test('逐字拼出过五关斩六将并直接召唤二阶关羽', async function testLongIdiomSummon(t) {
  const chars = [...'过五关斩六将'];
  const port = await i_startPreviewDev({
    openings: [{ level: 1, chars: [...chars, '甲', '乙', '丙', '丁'], idioms: ['GY07'] }],
  });
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole('button', { name: /开始守关/ }).click();
    for (const [index, char] of chars.entries()) {
      await page.locator('[data-tile]:not(.in-tray)').filter({ hasText: char }).click();
      await page.clock.runFor(20);
      if (index < chars.length - 1) {
        const prefix = chars.slice(0, index + 1).join('');
        assert.equal(await page.locator('#tray-row .pcell.fill').allTextContents().then(values => values.join('')), prefix, `应接受前缀「${prefix}」`);
      }
    }
    await page.getByRole('heading', { name: '过五关斩六将', exact: true }).waitFor();
    await page.clock.runFor(900);
    const card = page.getByRole('button', { name: /关羽 Lv2/ });
    assert.equal(await card.count(), 1, '难度三级的六字成语应直接召唤一张二阶关羽');
  } finally {
    await browser.t_close();
  }
});
