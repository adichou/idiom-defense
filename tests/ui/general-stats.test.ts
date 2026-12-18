import assert from 'node:assert/strict';
import { test } from 'node:test';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview.mjs';

// 预置解锁存档和相同开局字，逐关经真实拼词、上阵观察关羽实际属性。
test('关羽在指定关卡升星并使用对应攻击力和射程', async function testBrowserGuanYuStarCurve(t) {
  const cases = [
    { level: 1, stage: 0, star: 2, atk: 40 },
    { level: 5, stage: 1, star: 2, atk: 40 },
    { level: 6, stage: 1, star: 3, atk: 60 },
    { level: 16, stage: 2, star: 4, atk: 80 },
    { level: 23, stage: 2, star: 5, atk: 100 },
  ];
  const chars = [...'桃园结义'];
  const port = await i_startPreviewDev({
    openings: cases.map(({ level }) => ({ level, chars: [...chars, ...'甲乙丙丁戊己'], idioms: ['GY01'] })),
  });
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.addInitScript(() => {
      localStorage.setItem('idiom-defense.save.v2', JSON.stringify({ version: 1, maxUnlockedLevel: 23, stamina: 20 }));
    });
    for (const { level, stage, star, atk } of cases) {
      await page.goto(`http://127.0.0.1:${port}/`);
      await page.getByRole('tablist', { name: '关卡阶段' }).getByRole('tab').nth(stage).click();
      await page.getByRole('button', { name: new RegExp(`^第${level}关，`) }).click();
      await page.getByRole('button', { name: /开始守关/ }).click();
      assert.equal(await page.locator('.hud .lv').innerText(), `第${level}关`, '应进入目标关卡');
      for (const char of chars) {
        await page.locator('[data-tile]:not(.in-tray)').filter({ hasText: char }).click();
        await page.clock.runFor(20);
      }
      await page.getByRole('heading', { name: '桃园结义', exact: true }).waitFor();
      await page.clock.runFor(900);
      await page.getByRole('button', { name: /关羽 Lv1/ }).click();
      await page.locator('.grid-slot').first().click();
      await page.clock.runFor(20);
      const stats = await page.evaluate(() => {
        const observed = (globalThis as typeof globalThis & {
          t_idiomObservation?: { slot(index: number): { generalId: string; star: number; atk: number; range: number } | null };
        }).t_idiomObservation?.slot(0);
        return observed ?? null;
      });
      assert.ok(stats, `第 ${level} 关的首个格位应有武将`);
      assert.deepEqual({ generalId: stats.generalId, star: stats.star, atk: stats.atk }, { generalId: 'G_GUANYU', star, atk }, `第 ${level} 关实际星级和攻击力应符合成长曲线`);
      if (star === 5) assert.equal(stats.range, 280, '5 星关羽的实际射程应为 280');
    }
  } finally {
    await browser.t_close();
  }
});
