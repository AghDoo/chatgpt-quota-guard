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
  await context.route('**/*', route => route.fulfill({contentType:'text/html; charset=utf-8', body:fixture}));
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

test('composer picker, detached menu and generic header', async t => {
  const dir = path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except='+dir, '--load-extension='+dir]
  });
  t.after(() => context.close());
  const html = `
    <button hidden data-testid="model-switcher-dropdown-button">Instant</button>
    <button id="picker" class="__composer-pill" aria-haspopup="menu" aria-expanded="false">Thinking</button>
    <div hidden id="menu" role="menu" data-testid="composer-intelligence-picker-content">
      <div role="menuitemradio" aria-checked="false">Instant</div>
      <div role="menuitemradio" aria-checked="true">Thinking</div>
      <div role="menuitemradio">Pro</div>
    </div>
    <div role="menu"><button id="unrelated" role="menuitem">Pro</button></div>
    <script>
      picker.onclick = () => {
        menu.hidden = !menu.hidden;
        picker.setAttribute('aria-expanded', !menu.hidden);
      };
      menu.onclick = e => {
        for (const el of menu.children) el.setAttribute('aria-checked', el === e.target);
        picker.textContent = e.target.innerText;
        picker.click();
      };
      unrelated.onclick = () => unrelated.textContent = 'ok';
    </script>`;
  await context.route('**/*', route => route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  const page = await context.newPage();
  page.setDefaultTimeout(3000);
  await page.goto('https://chatgpt.com/');
  const picker = page.locator('#picker');
  await picker.filter({hasText:'Instant'}).waitFor();
  await page.locator('#unrelated').click();
  assert.equal(await page.locator('#unrelated').innerText(), 'ok');
  await picker.click();
  await page.getByRole('menuitemradio',{name:'Pro'}).click();
  await page.locator('dialog').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({state:'detached'});
  await page.evaluate(() => {
    picker.className = '';
    picker.dataset.testid = 'model-switcher-dropdown-button';
    picker.textContent = 'ChatGPT';
    menu.children[0].setAttribute('aria-checked','false');
    menu.children[1].setAttribute('aria-checked','true');
  });
  await picker.filter({hasText:'Instant'}).waitFor();
  await page.evaluate(() => {
    picker.removeAttribute('data-testid');
    menu.removeAttribute('data-testid');
    picker.click();
  });
  await page.getByRole('menuitemradio',{name:'Thinking'}).click();
  await page.locator('dialog').waitFor();
  assert.equal(await picker.innerText(), 'Instant');
});

test('Traditional Chinese home picker and return to new chat', async t => {
  const dir = path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except='+dir, '--load-extension='+dir]
  });
  t.after(() => context.close());
  const html = `
    <nav><button aria-haspopup="menu" onclick="this.remove()">Pro</button></nav>
    <main><form><div id="prompt-textarea" contenteditable></div>
    <div role="button" aria-haspopup="menu" aria-expanded="false" id="control">思考</div>
    </form></main>
    <div role="menu" id="choices" hidden>
      <div role="menuitem"><span>即時</span><div>快速回覆</div></div>
      <div role="menuitem"><span>思考</span></div>
    </div>
    <script>
      control.onclick = () => {
        choices.hidden = !choices.hidden;
        control.setAttribute('aria-expanded', !choices.hidden);
      };
      choices.onclick = e => {
        control.textContent = e.target.closest('[role=menuitem]').firstElementChild.textContent;
        control.click();
      };
    </script>`;
  await context.route('**/*', route => route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  const page = await context.newPage();
  page.setDefaultTimeout(2500);
  await page.goto('https://chatgpt.com/');
  const control = page.locator('#control');
  const instant = control.filter({hasText:'即時'});
  await instant.waitFor();
  await control.click();
  await page.locator('#choices span').last().click();
  await page.locator('dialog').waitFor();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await control.filter({hasText:'思考'}).waitFor();
  await page.evaluate(() => {
    history.pushState({}, '', '/c/example');
    control.textContent = '即時';
  });
  await page.evaluate(() => {
    history.pushState({}, '', '/');
    control.textContent = 'ChatGPT';
    control.setAttribute('aria-label', '模型選單');
  });
  await instant.waitFor();
  assert.equal(await page.locator('nav button').count(), 1);
});

test('manual picker diagnostic excludes unrelated content and remembers a linked control', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(3000);
  await page.route('**/*', route => route.fulfill({contentType:'text/html; charset=utf-8', body:`
    <article>PRIVATE CHAT</article>
    <button type="button" aria-controls="rows" aria-expanded="false" id="unknown">PRIVATE LABEL</button>
    <div id="rows" hidden role="menu">
      <button role="menuitem">即時</button><button role="menuitem">思考</button>
    </div>
    <script>
      unknown.onclick = () => {
        rows.hidden = !rows.hidden;
        unknown.setAttribute('aria-expanded',!rows.hidden);
      };
      rows.onclick = e => { unknown.innerText = e.target.innerText; unknown.click(); };
      window.chrome ??= {}; window.chrome.runtime = {onMessage:{addListener(fn){window.send = msg => new Promise(resolve => fn(msg,{},resolve))}}};
    </script>`}));
  await page.goto('https://chatgpt.com/');
  await page.evaluate(() => {
    window.chrome.i18n = { getUILanguage: () => 'en' };
    window.chrome.storage = { local: { get: async () => ({}) }, onChanged: { addListener() {} } };
  });
  for (const file of ['i18n.js','guard.js']) {
    await page.addScriptTag({path:path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension',file)});
  }
  assert.equal((await page.evaluate(() => send('status'))).hasPicker, false);
  await page.evaluate(() => send('capture'));
  await page.locator('#unknown').click();
  await page.locator('#unknown').filter({hasText:'即時'}).waitFor();
  const state = await page.evaluate(() => send('status'));
  assert.equal(state.hasPicker, true);
  assert.match(state.diagnostic,/Instant/);
  assert.doesNotMatch(state.diagnostic,/PRIVATE/);
});

test('signed-in layout: reasoning slider resets and protects keyboard and pointer changes', t => testSlider(t, false));
test('first load: retry an unresponsive picker and slider without opening the popup', t => testSlider(t, true));

async function testSlider(t, slowStart) {
  const dir = path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except='+dir, '--load-extension='+dir]
  });
  t.after(() => context.close());
  const page = await context.newPage();
  page.setDefaultTimeout(3500);
  await context.route('**/*', route => route.fulfill({contentType:'text/html; charset=utf-8',body:`
    <button type="button" aria-label="選取 ChatGPT 模型" aria-expanded="false" aria-haspopup="menu"
      data-composer-navigation-target="reasoning" data-selected-reasoning-effort="high" id="picker">高</button>
    <div role="menu" id="levels" hidden>
      <div role="menuitem" aria-label="選取模型">6.2 Sol</div>
      <div role="menuitem" aria-label="效能" data-reasoning-slider="true" tabindex="0" id="power">
        <span role="slider" aria-hidden="true" aria-valuemin="0" aria-valuemax="4" aria-valuenow="4" id="thumb">●</span>
      </div>
      <div role="menuitemradio" aria-checked="true">預設</div>
    </div>
    <script>
      let value = 4;
      let ready = ${!slowStart};
      let sliderReady = ${!slowStart};
      window.openAttempts = 0;
      function change(n) {
        value = Math.max(0,Math.min(4,n));
        thumb.setAttribute('aria-valuenow',value);
        picker.dataset.selectedReasoningEffort = value ? 'high' : 'none';
        picker.innerText = levels.hidden ? (value ? '高' : '即時') : '選擇模型';
      }
      picker.onclick = () => {
        if (levels.hidden) window.openAttempts++;
        // Installing event handlers later does not cause a DOM mutation.
        if (!ready) {
          setTimeout(() => { ready = true; }, 200);
          return;
        }
        levels.hidden = !levels.hidden;
        picker.setAttribute('aria-expanded',!levels.hidden);
        picker.setAttribute('aria-controls','levels');
        change(value);
        if (!levels.hidden) power.focus();
      };
      power.onkeydown = e => {
        if (!sliderReady) {
          setTimeout(() => { sliderReady = true; }, 200);
          return;
        }
        if (e.key === 'ArrowLeft') change(value-1);
        if (e.key === 'ArrowRight') change(value+1);
        if (e.key === 'Escape') picker.click();
      };
      power.onpointerdown = () => change(3);
    </script>`}));
  await page.goto('https://chatgpt.com/');
  const picker = page.locator('#picker');
  const dialog = page.locator('dialog');
  const thumb = page.locator('#thumb');
  await picker.filter({hasText:'即時'}).waitFor({timeout: 5000});
  assert.equal(await page.evaluate(() => window.openAttempts), slowStart ? 2 : 1);
  await picker.click();
  await page.keyboard.press('ArrowRight');
  await dialog.waitFor();
  assert.equal(await thumb.getAttribute('aria-valuenow'),'0');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await thumb.click();
  await dialog.waitFor();
  assert.equal(await thumb.getAttribute('aria-valuenow'),'0');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await dialog.waitFor({state:'detached'});
  await thumb.click();
  assert.equal(await thumb.getAttribute('aria-valuenow'),'3');
  await picker.click();
  await page.evaluate(() => history.pushState({}, '', '/c/new'));
  await picker.filter({hasText:'即時'}).waitFor();
}

test('Codex pages bypass guard, cancel prompts and resume on chat navigation', async t => {
  const dir = path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension');
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium', headless: true,
    args: ['--disable-extensions-except='+dir, '--load-extension='+dir]
  });
  t.after(() => context.close());
  const html = fixture + `
    <button id="mode" aria-label="切換模式，目前模式：ChatGPT">ChatGPT</button>
    <nav><button aria-label="Codex">Codex</button></nav>
    <article>Codex</article>
    <div tabindex="0" data-reasoning-slider="true" id="effort">0</div>
    <script>
      effort.onpointerdown = () => effort.innerText = '1';
      effort.onkeydown = e => { if (e.key === 'ArrowRight') effort.innerText = '2'; };
    </script>`;
  await context.route('**/*', route => route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
  const page = await context.newPage();
  page.setDefaultTimeout(3000);
  const nav = url => page.evaluate(url => history.pushState({}, '', url), url);
  const picker = page.getByTestId('model-switcher-dropdown-button');
  const instant = picker.filter({hasText:'Instant'});
  const dialog = page.locator('dialog');
  const effort = page.locator('#effort');
  await page.goto('https://chatgpt.com/codex/tasks/123');
  await effort.click();
  assert.equal(await effort.innerText(),'1');
  await effort.press('ArrowRight');
  assert.equal(await effort.innerText(),'2');
  assert.equal(await picker.innerText(),'Thinking');
  await nav('/');
  await instant.waitFor();
  await picker.click();
  await page.getByRole('menuitem',{name:'Thinking'}).click();
  await dialog.waitFor();
  await nav('/codex');
  await dialog.waitFor({state:'detached'});
  await page.getByRole('menuitem',{name:'Pro'}).click();
  assert.equal(await picker.innerText(),'Pro');
  await nav('/?mode=codex');
  await effort.click();
  assert.equal(await dialog.count(),0);
  await nav('/c/normal');
  await instant.waitFor();
  await page.evaluate(() => {
    mode.setAttribute('aria-label','切換模式，目前模式：Codex');
    trigger.textContent = 'Thinking';
  });
  await effort.press('ArrowRight');
  assert.equal(await dialog.count(),0);
  assert.equal(await picker.innerText(),'Thinking');
  await page.evaluate(() => mode.setAttribute('aria-label','切換模式，目前模式：ChatGPT'));
  await instant.waitFor();
  await effort.press('ArrowRight');
  await dialog.waitFor();
});

test('Codex cancels pending startup retries and ignores toolbar commands', async t => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/*', route => route.fulfill({contentType:'text/html',body:fixture + `
    <script>
      window.opens = 0;
      trigger.onclick = () => window.opens++;
      window.chrome ??= {};
      window.chrome.runtime = {onMessage:{addListener(fn){window.send = msg => new Promise(resolve => fn(msg,{},resolve))}}};
    </script>`}));
  await page.goto('https://chatgpt.com/');
  await page.evaluate(() => {
    window.chrome.i18n = { getUILanguage: () => 'en' };
    window.chrome.storage = { local: { get: async () => ({}) }, onChanged: { addListener() {} } };
  });
  for (const file of ['i18n.js','guard.js']) {
    await page.addScriptTag({path:path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension',file)});
  }
  await page.waitForFunction(() => window.opens === 1);
  await page.evaluate(() => history.pushState({}, '', '/codex/settings'));
  for (const cmd of ['status','reset','capture']) {
    assert.deepEqual(await page.evaluate(cmd => send(cmd), cmd), {mode:'codex'});
  }
  await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => window.opens),1);
});

test('Codex low at zero never cycles the picker during mode changes', async t => {
  const dir = path.resolve(process.env.QUOTA_GUARD_EXTENSION_DIR || 'extension');
  const context = await chromium.launchPersistentContext('', {
    channel:'chromium', headless:true,
    args:['--disable-extensions-except='+dir, '--load-extension='+dir]
  });
  t.after(() => context.close());
  const page = await context.newPage();
  await page.route('**/*', route => route.fulfill({contentType:'text/html; charset=utf-8',body:`
    <button id="mode" aria-label="切換模式，目前模式：ChatGPT">ChatGPT</button>
    <button id="picker" type="button" aria-haspopup="menu" aria-expanded="false"
      data-composer-navigation-target="reasoning" data-selected-reasoning-effort="low">GPT-6.3 Astra 輕度</button>
    <div role="menu" id="levels" hidden>
      <div id="power" role="menuitem" data-reasoning-slider="true" tabindex="0">
        <span role="slider" aria-hidden="true" aria-valuemin="0" aria-valuemax="4" aria-valuenow="0">●</span>
      </div>
    </div>
    <script>
      window.opens = 0;
      picker.onclick = () => {
        levels.hidden = !levels.hidden;
        if (!levels.hidden) window.opens++;
        picker.setAttribute('aria-expanded', !levels.hidden);
      };
      power.onkeydown = e => { if (e.key === 'Escape') picker.click(); };
    </script>`}));
  await page.goto('https://chatgpt.com/');
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(() => window.opens), 0);
  await page.evaluate(() => {
    mode.setAttribute('aria-label','モードを切り替え：Codex');
    mode.textContent = 'Codex';
    picker.insertAdjacentHTML('beforebegin','<button data-composer-navigation-target="permissions">要求核准</button>');
  });
  await page.locator('#picker').click();
  await page.locator('#power').press('ArrowRight');
  assert.equal(await page.locator('dialog').count(),0);
  await page.locator('#picker').click();
  await page.waitForTimeout(600);
  assert.equal(await page.evaluate(() => window.opens), 1);
  // Even with no Codex markers, a conflicting zero must not trigger a loop.
  await page.evaluate(() => {
    mode.remove();
    document.querySelector('[data-composer-navigation-target="permissions"]').remove();
    picker.textContent = 'Low';
  });
  await page.waitForTimeout(850);
  assert.equal(await page.evaluate(() => window.opens), 2);
  await page.evaluate(() => {
    picker.dataset.selectedReasoningEffort = 'none';
    picker.setAttribute('aria-label', '選取 ChatGPT 模型');
    picker.textContent = '即時';
  });
  await page.locator('#picker').click();
  await page.locator('#power').press('ArrowRight');
  await page.locator('dialog').waitFor({timeout:2000});
});
