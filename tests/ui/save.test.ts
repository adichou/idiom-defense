import assert from 'node:assert/strict';
import { test } from 'node:test';
import browser from 'litenvi-node/lite-browser.mjs';
import { i_installClock } from './support/clock';
import { i_startPreviewDev, i_stopPreviewDev } from './support/preview.mjs';

const SAVE_KEY = 'idiom-defense.save.v2';
type Page = ReturnType<typeof browser.t_page>;

async function f_readSave(page: Page) {
  return await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? 'null'), SAVE_KEY);
}

// 从真实页面启动旧存档，进入关卡触发保存，再核对迁移后的持久化结果。
test('旧存档启动后保留解锁、体力与设置，并写入 v2 存档', async function testBrowserSaveMigration(t) {
  const port = await i_startPreviewDev();
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    await page.addInitScript(key => {
      localStorage.setItem(key, JSON.stringify({
        version: 1,
        maxUnlockedLevel: 5,
        stamina: 7,
        settings: { bgm: false, sfx: true, parentMode: false },
        stats: { totalGames: 9, totalWins: 3 },
      }));
    }, SAVE_KEY);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole('button', { name: '第5关，可挑战' }).waitFor();
    assert.match(await page.locator('.stamina').innerText(), /7\s*\/\s*20/, '旧档应保留 7 点体力');
    await page.getByRole('button', { name: /开始守关/ }).click();
    await page.getByLabel('战场', { exact: true }).waitFor();
    const save = await f_readSave(page);
    assert.equal(save.version, 2, '进关后应写入 v2 存档');
    assert.equal(save.maxUnlockedLevel, 5, '应保留第 5 关解锁进度');
    assert.equal(save.stamina, 5, '应在原有 7 点体力基础上扣除 2 点');
    assert.equal(save.settings.bgm, false, '应保留关闭背景音乐的设置');
    assert.deepEqual(save.codex, { idioms: [], bosses: [], generals: [] }, '迁移后应初始化空图鉴');
  } finally {
    await browser.t_close();
  }
});

// 通过真实浏览器存储接口准备损坏存档，验证首页仍可加载并进入战场。
test('损坏存档按新档启动并可进入首关', async function testBrowserCorruptSave(t) {
  const port = await i_startPreviewDev();
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await page.addInitScript(key => { localStorage.setItem(key, '{bad'); }, SAVE_KEY);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.getByRole('button', { name: '第1关，可挑战' }).waitFor();
    await page.getByRole('button', { name: /开始守关/ }).click();
    await page.getByLabel('战场', { exact: true }).waitFor();
    assert.equal(await page.locator('.hud .lv').innerText(), '第1关', '损坏档应按新档进入第 1 关');
  } finally {
    await browser.t_close();
  }
});

// 从同一份存档跨时间启动，验证整周期恢复、体力封顶和时钟回拨。
test('首页按整周期恢复体力，并在系统时间回拨后重置基准', async function testBrowserStaminaRecovery(t) {
  const port = await i_startPreviewDev();
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await i_installClock(page);
    const base = Date.parse('2026-01-01T00:00:00Z');
    const period = 480_000;
    await page.addInitScript(({ key, lastRecoverTs }) => {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, JSON.stringify({
        version: 2, maxUnlockedLevel: 1, stamina: 18, lastRecoverTs,
        settings: { bgm: false, sfx: false, parentMode: false },
        stats: { totalGames: 0, totalWins: 0 },
        codex: { idioms: [], bosses: [], generals: [] }, bestRecord: {},
      }));
    }, { key: SAVE_KEY, lastRecoverTs: base });
    await page.clock.setFixedTime(base + period + 60_000);
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.locator('.stamina').waitFor();
    assert.match(await page.locator('.stamina').innerText(), /19\s*\/\s*20/, '离线一个整周期应恢复 1 点');
    assert.equal((await f_readSave(page)).lastRecoverTs, base + period, '不足一个周期的时间应保留');

    const rolledBack = base - 1000;
    await page.clock.setFixedTime(rolledBack);
    await page.reload();
    await page.locator('.stamina').waitFor();
    const recovered = await f_readSave(page);
    assert.equal(recovered.stamina, 19, '回拨和重载应保留体力');
    assert.equal(recovered.lastRecoverTs, rolledBack, '时间回拨应重置恢复基准');

    await page.clock.setFixedTime(base + 10 * period);
    await page.reload();
    await page.locator('.stamina').waitFor();
    assert.match(await page.locator('.stamina').innerText(), /20\s*\/\s*20/, '长时间离线应恢复到上限');
    assert.equal((await f_readSave(page)).stamina, 20, '满体力应按上限写入存档');
  } finally {
    await browser.t_close();
  }
});

// 禁用浏览器存储后，设置显示保存失败提示，游戏仍可操作。
test('浏览器禁用存储时提示无法保存且仍可进关', async function testBrowserStorageDenied(t) {
  const port = await i_startPreviewDev();
  t.after(i_stopPreviewDev);
  await browser.t_open({ headless: true });
  try {
    const page = browser.t_page();
    await page.addInitScript(() => {
      Object.defineProperty(globalThis, 'localStorage', {
        get() { throw new DOMException('浏览器禁止访问存储', 'SecurityError'); },
      });
    });
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.locator('button[data-action="settings"]').click();
    const warning = page.getByText('当前浏览器无法保存，关闭页面后进度会丢失。');
    await warning.waitFor();
    assert.ok(await warning.isVisible(), '设置应提示浏览器无法保存');
    await page.getByRole('button', { name: '收起设置' }).click();
    await page.getByRole('button', { name: /开始守关/ }).click();
    await page.getByLabel('战场', { exact: true }).waitFor();
    assert.equal(await page.locator('.hud .lv').innerText(), '第1关', '读写存储失败仍应进入首关');
  } finally {
    await browser.t_close();
  }
});
