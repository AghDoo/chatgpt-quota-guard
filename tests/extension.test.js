const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');

const fixture = `
<button data-testid="model-switcher-dropdown-button" aria-expanded="false" aria-controls="models">Thinking</button>
<div id="models" role="menu" hidden>
  <button role="menuitem" data-testid="model-switcher-gpt-instant">Instant</button>
  <button role="menuitem" data-testid="model-switcher-gpt-thinking"><span>Thinking</span></button>
  <button role="menuitem">Pro</button>
</div>
<button data-testid="send-button">Send</button>
<button id="other">Pro</button>
<a href="/c/third" onclick="event.preventDefault();history.pushState({},'',this.href)">Third</a>
<script>
const trigger = document.querySelector('button');
function toggle() {
  models.hidden = !models.hidden;
  trigger.setAttribute('aria-expanded', !models.hidden);
}
trigger.onclick = toggle;
models.onclick = e => {
  trigger.textContent = e.target.innerText;
  toggle();
};
other.onclick = () => other.textContent = 'ok';
</script>`;

test('installed MV3 guard', async t => {
  const dir = path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except='+dir, '--load-extension='+dir]
  });
  t.after(() => context.close());
  await context.route('**/*', route => route.fulfill({contentType:'text/html', body:fixture}));
  const page = await context.newPage();
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://chatgpt.com/');
  const trigger = page.locator('button').first();
  const dialog = page.locator('dialog');
  const navigate = url => page.evaluate(url => history.pushState({}, '', url), url);
  const expectModel = name => page.waitForFunction(name => document.querySelector('button').textContent === name, name);
  const pick = async name => {
    if (await page.locator('#models').isHidden()) await trigger.click();
    await page.getByRole('menuitem', {name}).click();
  };
  await expectModel('Instant');
  await page.locator('#other').click();
  assert.equal(await page.locator('#other').innerText(),'ok');
  await pick('Thinking');
  await dialog.waitFor();
  assert.equal(await trigger.innerText(),'Instant');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await page.getByRole('menuitem',{name:'Pro'}).press('Enter');
  await dialog.waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expectModel('Pro');
  await page.getByText('Send').click();
  await navigate('/c/first');
  await pick('Thinking');
  await expectModel('Thinking');
  await navigate('/c/second');
  await expectModel('Instant');
  await pick('Pro');
  await dialog.waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await dialog.waitFor({state:'detached'});
  await pick('Thinking');
  assert.equal(await dialog.count(),0);
  assert.equal(await trigger.innerText(),'Instant');
  await navigate('/c/first');
  await pick('Pro');
  await expectModel('Pro');
  await navigate('/');
  await expectModel('Instant');
  await pick('Thinking');
  await dialog.waitFor();
  await page.evaluate(() => {
    toggle();
    models.innerHTML = models.innerHTML;
  });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expectModel('Thinking');
  await page.getByText('Send').click();
  await page.getByText('Third').click();
  await expectModel('Instant');
  await page.evaluate(() => {
    trigger.onclick = null;
    trigger.onkeydown = e => { if (e.key === 'ArrowDown') toggle(); };
    trigger.textContent = 'Pro';
  });
  await expectModel('Instant');
  assert.deepEqual(errors, []);
});
