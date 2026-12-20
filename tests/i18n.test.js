const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { realpathSync } = require('node:fs');

test('language override persists and updates an open dialog on a different-language page', async t => {
  const dir = realpathSync(path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension'));
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except='+dir, '--load-extension='+dir]
  });
  t.after(() => context.close());
  context.setDefaultTimeout(4000);
  const page = await context.newPage();
  await page.route('https://chatgpt.com/**', route => route.fulfill({contentType:'text/html; charset=utf-8', body:`
    <html lang="ja"><button type="button" id="pick" data-testid="model-picker-trigger"
      aria-expanded="false" aria-controls="menu" data-model-slug="gpt-6-thinking">Instant</button>
    <div id="menu" role="menu" hidden>
      <button role="menuitemradio" data-model-id="gpt-6-instant">すぐに回答</button>
      <button role="menuitemradio" data-model-id="gpt_6_thinking" aria-label="Instant">推論</button>
    </div>
    <script>
      pick.onclick = () => {
        menu.hidden = !menu.hidden;
        pick.setAttribute('aria-expanded',!menu.hidden);
      };
      menu.onclick = e => {
        pick.dataset.modelSlug = e.target.dataset.modelId;
        pick.textContent = e.target.textContent;
        pick.click();
      };
    </script>`}));
  await page.goto('https://chatgpt.com/');
  const picker = page.locator('#pick');
  await picker.filter({hasText:'すぐに回答'}).waitFor();
  await picker.click();
  await page.getByRole('menuitemradio',{name:'Instant'}).click();
  await page.locator('dialog').waitFor();
  // Chromium assigns unpacked extensions an ID derived from their absolute path.
  const id = createHash('sha256').update(dir).digest('hex').slice(0,32)
    .replace(/./g, c => String.fromCharCode(97 + parseInt(c,16)));
  const popup = await context.newPage();
  await popup.goto('chrome-extension://' + id + '/popup.html');
  const select = popup.locator('#language');
  assert.equal(await select.inputValue(),'auto');
  const locales = await popup.evaluate(() =>
    ['zh-Hant','zh-HK','zh-MO','zh_TW','zh-CN','zh-Hans','zh-SG','fr','en-US']
      .map(lang => quotaI18n.resolve('auto', lang)));
  assert.deepEqual(locales,['zh_TW','zh_TW','zh_TW','zh_TW','zh_CN','zh_CN','zh_CN','en','en']);
  for (const [value,lang,label] of [
    ['zh_TW','zh-TW','切換至思考？'],['zh_CN','zh-CN','切换至思考？'],['en','en','Switch to Thinking?']
  ]) {
    await select.selectOption(value);
    await popup.locator('html[lang="'+lang+'"]').waitFor();
    await page.getByRole('dialog',{name:label}).waitFor();
    await popup.reload();
    await popup.waitForFunction(v => document.querySelector('select').value === v, value);
  }
  await select.selectOption('auto');
  await popup.waitForFunction(() => quotaI18n.preference === 'auto');
  const auto = await popup.evaluate(() => quotaI18n.lang);
  await page.locator('dialog[lang="'+auto+'"]').waitFor();
});

test('Codex notice is optional, noninteractive and shared across tabs and reloads', async t => {
  const dir = realpathSync(path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension'));
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except='+dir, '--load-extension='+dir]
  });
  t.after(() => context.close());
  context.setDefaultTimeout(4500);
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const popup = await context.newPage();
  await popup.goto(new URL('/popup.html',worker.url()).href);
  await popup.locator('#language').selectOption('zh_TW');
  const setting = popup.locator('#notice');
  await setting.uncheck();
  await popup.waitForFunction(async () => (await chrome.storage.local.get('codexNoticeEnabled')).codexNoticeEnabled === false);
  await context.route('https://chatgpt.com/**', route => route.fulfill({contentType:'text/html; charset=utf-8',body:`
    <button id="mode" aria-label="切換模式，目前模式：ChatGPT">ChatGPT</button>
    <input autofocus>
    <button data-reasoning-slider="true" id="slider" onclick="this.textContent='ok'">Low</button>`}));
  const page = await context.newPage();
  const tip = '[data-quota-guard="codex-notice"]';
  await page.goto('https://chatgpt.com/codex');
  await page.waitForTimeout(600);
  assert.equal(await page.locator(tip).count(),0);
  await setting.check();
  await popup.waitForFunction(async () => (await chrome.storage.local.get('codexNoticeEnabled')).codexNoticeEnabled);
  await page.goto('https://chatgpt.com/');
  await page.locator('input').focus();
  await page.evaluate(() => mode.setAttribute('aria-label','切換模式，目前模式：Codex'));
  await page.locator(tip).waitFor();
  assert.match(await page.locator(tip).innerText(), /已進入 Codex/);
  assert.equal(await page.locator(tip).evaluate(el => getComputedStyle(el).pointerEvents),'none');
  assert.equal(await page.evaluate(() => document.activeElement.tagName),'INPUT');
  await page.locator('#slider').click();
  assert.equal(await page.locator('#slider').innerText(),'ok');
  await page.evaluate(() => mode.setAttribute('aria-label','切換模式，目前模式：ChatGPT'));
  await page.waitForTimeout(100);
  await page.locator('#slider').click();
  assert.equal(await page.locator('dialog').count(),0);
  await page.evaluate(() => mode.setAttribute('aria-label','切換模式，目前模式：Codex'));
  await page.locator(tip).waitFor({state:'detached',timeout:6500});
  await page.evaluate(() => mode.setAttribute('aria-label','切換模式，目前模式：ChatGPT'));
  await page.waitForTimeout(450);
  await page.evaluate(() => mode.setAttribute('aria-label','切換模式，目前模式：Codex'));
  const other = await context.newPage();
  await other.goto('https://chatgpt.com/codex/tasks/123');
  await other.reload();
  await other.waitForTimeout(650);
  assert.equal(await page.locator(tip).count(),0);
  assert.equal(await other.locator(tip).count(),0);
  assert.equal(await setting.isDisabled(),true);
});
