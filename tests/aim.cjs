const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test } = require('node:test');
const { chromium } = require('playwright');

const site = pathToFileURL(path.resolve(__dirname, '../index.html')).href + '#aim';

test('Тренажёр работает без сервера', async t => {
  const browser = await chromium.launch({ channel: 'chrome' });
  t.after(() => browser.close());
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(site);

  const target = page.locator('#aimTarget');
  const field = page.locator('#arena');
  const history = page.locator('#aimHistory li');
  const label = id => page.locator('#' + id).innerText();

  async function play(misses) {
    const area = await field.boundingBox();
    const before = Date.now();
    const start = await page.locator('#aimStart').isVisible() ? '#aimStart' : '#aimAgain';
    await page.locator(start).click();
    assert.equal(await label('aimHits'), '00');

    for (let hit = 0; hit < 30; hit++) {
      const box = await target.boundingBox();
      assert.ok(box.x >= area.x && box.y >= area.y);
      assert.ok(box.x + box.width <= area.x + area.width);
      assert.ok(box.y + box.height <= area.y + area.height);
      if (hit < misses) {
        await page.mouse.click(area.x + 3, area.y + 3);
        assert.deepEqual(await target.boundingBox(), box);
      }
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    }
    const duration = Date.now() - before;
    assert.equal(await label('aimHits'), '30');
    // Rounding the mean to whole milliseconds costs at most 15 ms per round.
    assert.ok(Number(await label('aimScore')) * 30 <= duration + 16);
    assert.ok(await page.locator('#aimResult').isVisible());
  }

  await t.test('30 из 40, затем 30 из 30. Ожидание старта не входит во время', async () => {
    await new Promise(resolve => setTimeout(resolve, 750));
    await play(10);
    assert.equal(await label('aimRate'), '75');
    await play(0);
    assert.equal(await label('aimRate'), '100');
  });

  await t.test('Отмена и перезагрузка сохраняют два завершённых раунда', async () => {
    await page.locator('#aimAgain').click();
    await target.click();
    await page.keyboard.press('Escape');
    assert.equal(await label('aimState'), 'Раунд прерван');
    await page.reload();
    assert.equal(await history.count(), 2);
    assert.match(await history.first().textContent(), /100%/);
    assert.match(await history.last().textContent(), /75%/);
  });

  await t.test('На экране шириной 390 пикселей мишени остаются в поле', async () => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(site);
    await field.scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
    await play(3);
    assert.equal(await label('aimRate'), '91');
  });

  await t.test('В истории остаётся десять последних записей', async () => {
    for (let count = 0; count < 8; count++) await play(1);
    assert.equal(await history.count(), 10);
    assert.match(await history.first().textContent(), /97%/);
    assert.match(await history.last().textContent(), /100%/);
  });

  assert.deepEqual(errors, []);
});
