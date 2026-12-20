(() => {
  const { t } = quotaI18n;
  // ChatGPT can switch modes without a document load or even a URL change.
  // Only inspect active mode controls, never sidebar links or conversation text.
  const codexPath = () => /^\/(?:[a-z]{2}(?:-[a-z]+)?\/)?codex(?:\/|$)/i.test(location.pathname);
  function inCodex() {
    if (codexPath()) return true;
    // During a same-URL transition the composer can change before the mode
    // switcher. Codex shares ChatGPT's slider but zero means Low, not Instant.
    const permissions = document.querySelectorAll('button[data-composer-navigation-target="permissions"]');
    if ([...permissions].some(visible)) return true;
    const reasoning = document.querySelectorAll('button[data-composer-navigation-target="reasoning"][data-selected-reasoning-effort]');
    if ([...reasoning].some(el => visible(el) && !el.hasAttribute('aria-label') &&
        /^GPT-\d/i.test(el.innerText.trim()))) return true;
    const params = new URLSearchParams(location.search);
    if (/^codex$/i.test(params.get('mode')) || /(?:^|-)codex(?:-|$)/i.test(params.get('model'))) return true;
    const markers = document.querySelectorAll(
      'button[aria-label*="codex" i], [role="tab"][aria-selected="true"], [data-current-mode="codex" i], [data-composer-mode="codex" i]'
    );
    return [...markers].some(el => {
      if (el.closest('article,[contenteditable="true"]') || !visible(el)) return false;
      if (el.dataset.currentMode || el.dataset.composerMode) return true;
      const label = el.getAttribute('aria-label') || el.innerText;
      if (el.matches('button[aria-haspopup="menu"]') && el.innerText.trim().toLowerCase() === 'codex') return true;
      return /(?:目前模式|当前模式|current mode|selected mode)\s*[:：,，]?\s*codex\b/i.test(label) ||
        (el.matches('[aria-selected="true"],[aria-pressed="true"],[aria-current="page"]') && /^codex$/i.test(label.trim()));
    });
  }
  let paused = false;
  let generation = 0;
  let notice;
  let noticeTimer;
  let resumeTimer;
  function clearNotice() {
    clearTimeout(noticeTimer);
    document.removeEventListener('visibilitychange', showNotice);
    document.removeEventListener('DOMContentLoaded', showNotice);
    notice?.remove();
    notice = null;
  }
  async function showNotice() {
    if (!paused) return;
    if (document.hidden) {
      document.addEventListener('visibilitychange', showNotice, {once:true});
      return;
    }
    if (!document.body) {
      document.addEventListener('DOMContentLoaded', showNotice, {once:true});
      return;
    }
    const session = generation;
    try {
      if (!inCodex() || !await chrome.runtime.sendMessage('claimCodexNotice')) return;
    } catch {
      // A missing worker must never interfere with Codex.
      return;
    }
    if (!paused || session !== generation || !inCodex()) return;
    notice = document.createElement('div');
    notice.setAttribute('role', 'status');
    notice.dataset.quotaGuard = 'codex-notice';
    notice.lang = quotaI18n.lang;
    notice.style.cssText = 'position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:2147483647;pointer-events:none;user-select:none;box-sizing:border-box;width:min(380px,90vw);padding:14px 18px;border-radius:14px;background:#153e36;color:white;box-shadow:0 6px 24px #0002;font:14px/1.5 system-ui';
    notice.textContent = t('notice');
    document.body.append(notice);
    noticeTimer = setTimeout(clearNotice, 5000);
  }
  function syncMode(confirmExit = false) {
    const next = inCodex();
    // The workspace may briefly remove its mode controls during a re-render.
    if (paused && !next && !confirmExit) {
      resumeTimer ??= setTimeout(() => syncMode(true), 300);
      return true;
    }
    clearTimeout(resumeTimer);
    resumeTimer = undefined;
    if (paused === next) return paused;
    paused = next;
    generation++;
    clearNotice();
    listen(!paused);
    stopRetries();
    inspected = learnedButton = null;
    draftSent = captureUntil = 0;
    collecting = false;
    diagnostic = null;
    if (pending) {
      pending.close();
      pending.remove();
      pending = null;
    }
    if (paused) noticeTimer = setTimeout(showNotice, 250);
    else schedule();
    return paused;
  }
  const effortButton = 'button[data-composer-navigation-target="reasoning"],button[data-selected-reasoning-effort],button[data-testid="composer-reasoning-button"],button[aria-label="選取 ChatGPT 模型"],button[aria-label="选择 ChatGPT 模型"],button[aria-label="Select ChatGPT model" i]';
  const effortRow = '[data-reasoning-slider="true"]';
  function sliderFor(button) {
    if (!button) return null;
    const menu = document.getElementById(button.getAttribute('aria-controls') || '');
    if (!menu && !button.matches(effortButton)) return null;
    const slider = (menu || document).querySelector(effortRow + ' [role="slider"][aria-valuemin="0"][aria-valuenow]');
    return visible(slider) ? slider : null;
  }
  const triggerSelector = '[data-testid="model-switcher-dropdown-button"],[data-testid="model-picker-trigger"],[data-testid="model-switcher-button"]';
  const itemSelector = '[role="menuitem"],[role="menuitemradio"],[role="option"],[data-testid^="model-switcher-gpt-"],button';
  const composerMenu = '[data-testid="composer-intelligence-picker-content"]';
  const composerTrigger = '[data-testid="composer-intelligence-picker-trigger"],button.__composer-pill[aria-haspopup="menu"]';
  const options = '[role="menuitem"],[role="menuitemradio"],[role="option"],[data-testid^="model-switcher-gpt-"],[role="menu"] button,[role="listbox"] button,' + composerMenu + ' button';
  let learnedButton;
  let diagnostic = null;
  function report() {
    if (!diagnostic) return '';
    if (!diagnostic.button) return t('waiting');
    const { button, slider, rows } = diagnostic;
    const lines = [t('button') + ' ' + button];
    if (slider) lines.push(t('slider') + ' ' + slider);
    if (rows) lines.push(t('options') + ' ' + (rows.join(', ') || t('unrecognized')));
    return lines.join('\n');
  }
  let captureUntil = 0;
  let collecting = false;
  function describe(el) {
    const id = el.dataset.testid || '';
    const role = el.getAttribute('role') || '';
    const label = model(el)?.match(names)?.[0] || '?';
    return [el.tagName, /^(button|menuitem|menuitemradio|option|combobox)$/.test(role) && role,
      /^(model|composer|intelligence)[a-z-]{0,60}$/.test(id) && id,
      el.hasAttribute('aria-haspopup') && 'popup', el.hasAttribute('aria-controls') && 'controls',
      el.closest('form') && 'form', el.closest('header') && 'header', label].filter(Boolean).join('/');
  }

  function capturePicker(target) {
    captureUntil = 0;
    const button = target.closest('button,[role="button"],[aria-haspopup],[aria-expanded]') || target;
    if (button.closest('article,[contenteditable="true"],textarea,input')) return;
    diagnostic = { button: describe(button) };
    const pageKey = key;
    const session = generation;
    collecting = true;
    setTimeout(() => {
      if (syncMode() || generation !== session) return;
      collecting = false;
      if (pageKey !== route()) return;
      const rows = [...document.querySelectorAll(options)].filter(el => visible(el) && !el.closest('article,[contenteditable="true"]'));
      const slider = sliderFor(button);
      if (slider) {
        diagnostic.slider = slider.getAttribute('aria-valuenow') + ' / ' + slider.getAttribute('aria-valuemax');
        restore();
        return;
      }
      const instant = rows.find(el => option(el) === 'Instant');
      diagnostic.rows = rows.filter(el => model(el)).slice(0,8).map(describe);
      // Only reuse a control when it is still expanded and owns the picker.
      const linked = document.getElementById(button.getAttribute('aria-controls') || '');
      if (instant && linked?.contains(instant) && button.getAttribute('aria-expanded') === 'true' &&
          button.matches('button[type="button"],[role="button"]')) {
        learnedButton = button;
      }
      if (instant && decisions.get(key) !== 'allow' && !pending && !instant.matches('[aria-checked="true"],[aria-selected="true"]')) instant.click();
    }, 600);
  }

  function trigger() {
    const effort = [...document.querySelectorAll(effortButton)].find(visible);
    if (effort) return effort;
    if (visible(learnedButton)) return learnedButton;
    const candidates = [...document.querySelectorAll(composerTrigger + ',' + triggerSelector)].filter(visible);
    const known = candidates.find(el => el.getAttribute('aria-expanded') === 'true') ||
      candidates.find(el => model(el));
    if (known) return known;
    const controls = document.querySelectorAll('[aria-haspopup="menu"],[aria-haspopup="listbox"],button[aria-expanded],[role="button"][aria-expanded],header button,form button,[role="combobox"]');
    const fallback = [...controls].find(el => {
      if (!visible(el) || el.closest('nav,aside,article,[role="menu"],[role="listbox"],[contenteditable="true"]')) return false;
      if (el.matches(':disabled,[type="submit"],[data-testid="send-button"]')) return false;
      if (el instanceof HTMLButtonElement && el.form && el.type === 'submit') return false;
      if (el.closest('header') && el.hasAttribute('aria-haspopup') && /^ChatGPT(\s+[\d.]+)?$/.test(el.innerText.trim())) return true;
      const description = [el.getAttribute('aria-label'), el.title, el.dataset.testid].join(' ');
      if (/model[- ](?:selector|switcher|picker)|(?:select|switch|choose) (?:a |chatgpt )?model|(?:選取|选择)\s*ChatGPT\s*模型|模型菜单|模型選單|模型選擇|選擇模型|切換模型|选择模型|切换模型/i.test(description)) return true;
      return /^(?:ChatGPT\s*)?(?:即時|即时|思考(?:中)?|自動|自动|Instant|Thinking|Auto|Pro)$/i.test(el.innerText.trim()) &&
        (el.hasAttribute('aria-haspopup') || el.hasAttribute('aria-expanded') || !!el.closest('form:has(#prompt-textarea)'));
    });
    return fallback || candidates[0];
  }
  const visible = el => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const names = /\b(Instant|Thinking|Pro|Auto|Fast|Legacy)\b|即時|即时|思考|自動|自动/i;

  function model(el) {
    if (!el) return null;
    if (el.matches(effortButton)) {
      if (el.dataset.selectedReasoningEffort === 'none') return 'Instant';
      if (el.dataset.selectedReasoningEffort) return 'advanced';
    }
    const id = el.dataset.testid || '';
    const slug = id.startsWith('model-switcher-') && !el.matches(triggerSelector)
      ? id.slice('model-switcher-'.length) : '';
    // Prefer stable model IDs to localized labels and marketing copy.
    const stable = [el.dataset.modelSlug, el.dataset.modelId, slug]
      .map(id => id?.replaceAll('_', '-').match(names)).find(Boolean);
    const match = stable || el.innerText?.split('\n')[0].match(names) ||
      el.getAttribute('aria-label')?.match(names) || el.title?.match(names);
    if (match) {
      const token = match[0].toLowerCase();
      if (['instant','即時','即时'].includes(token)) return 'Instant';
      if (['thinking','思考'].includes(token)) return 'Thinking';
      if (['auto','自動','自动'].includes(token)) return 'Auto';
      return token[0].toUpperCase() + token.slice(1);
    }
    return /^(gpt-|o\d)/i.test(slug) ? slug : null;
  }

  function option(el) {
    if (!el || el.matches(triggerSelector) || el.matches('[aria-haspopup="menu"],[aria-disabled="true"],:disabled')) return null;
    if (el.dataset.testid?.startsWith('model-switcher-') || el.closest(composerMenu)) return model(el);
    const menu = el.closest('[role="menu"],[role="listbox"]');
    // Some layouts expose only a detached, unlabelled menu.
    if (menu) {
      const labels = [...menu.querySelectorAll(itemSelector)].map(model);
      if (labels.includes('Instant') && labels.some(label => /^(thinking|pro|思考)$/i.test(label))) return model(el);
    }
    const button = trigger();
    if (!button) return null;
    const linked = document.getElementById(button.getAttribute('aria-controls') || '');
    if (linked?.contains(el) || (menu && button.id && menu.getAttribute('aria-labelledby') === button.id)) return model(el);
    return null;
  }

  function currentModel(button) {
    const slider = sliderFor(button);
    if (slider) return slider.getAttribute('aria-valuenow') === '0' ? 'Instant' : 'advanced';
    if (button?.dataset.selectedReasoningEffort) return model(button);
    const selected = document.querySelectorAll('[aria-checked="true"],[aria-selected="true"],[data-state="checked"]');
    for (const row of selected) {
      if (!row.matches(itemSelector) || !visible(row)) continue;
      const name = option(row);
      if (name) return name;
    }
    return model(button);
  }

  const decisions = new Map();
  const route = () => location.pathname.match(/\/c\/([^/]+)/)?.[1] || location.pathname;
  let key = route();
  let draftSent = 0;
  let pending;
  let restoring = false;
  let attempted = false;
  let timer;
  let inspected;
  let openedForRestore;
  let unconfirmedZero;
  let lastStep;
  const retryDelays = [500, 1000, 2000, 4000, 8000];
  let retries = 0;

  function stopRetries() {
    clearTimeout(timer);
    timer = undefined;
    retries = 0;
    attempted = restoring = false;
    lastStep = openedForRestore = null;
    unconfirmedZero = null;
  }

  // Hydration may attach handlers without changing any observed attribute.
  function verifyLater() {
    if (timer !== undefined || retries >= retryDelays.length) return;
    timer = setTimeout(() => {
      timer = undefined;
      attempted = restoring = false;
      lastStep = null;
      schedule();
    }, retryDelays[retries++]);
  }

  function syncRoute() {
    const next = route();
    if (key === next) return;
    pending?.close();
    if (key.startsWith('/')) {
      if (!next.startsWith('/') && Date.now() < draftSent && decisions.has(key) && !decisions.has(next)) {
        decisions.set(next, decisions.get(key));
      }
      decisions.delete(key);
    }
    draftSent = 0;
    key = next;
    inspected = null;
    stopRetries();
  }

  function openMenu(button) {
    if (!visible(button) || button.getAttribute('aria-expanded') === 'true') return;
    const session = generation;
    button.click();
    // Some menu triggers only handle pointerdown or keyboard activation.
    requestAnimationFrame(() => {
      if (syncMode() || generation !== session) return;
      if (button.getAttribute('aria-expanded') === 'false' && button === trigger()) {
        button.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
      }
    });
  }

  function restore(force = false) {
    if (syncMode()) return;
    syncRoute();
    const button = trigger();
    if (decisions.get(key) === 'allow') return stopRetries();
    if (pending || collecting) return;
    const current = currentModel(button);
    const slider = sliderFor(button);
    // Do not reopen a picker whose lowest level still reports an active effort.
    if (unconfirmedZero && button && !slider &&
        button.dataset.selectedReasoningEffort === unconfirmedZero) return;
    if (button && !slider) unconfirmedZero = null;
    if (slider && current !== 'Instant') {
      const value = Number(slider.getAttribute('aria-valuenow'));
      if (!Number.isInteger(value) || value < 1 || value > 10 || value === lastStep) return;
      lastStep = value;
      verifyLater();
      // The menu row handles arrow keys. The thumb itself is aria-hidden.
      slider.closest(effortRow).dispatchEvent(new KeyboardEvent('keydown', {
        key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, cancelable: true
      }));
      return;
    }
    if (!slider || current === 'Instant') lastStep = null;
    if (slider && current === 'Instant' && openedForRestore === button) {
      openedForRestore = null;
      const effort = button.dataset.selectedReasoningEffort;
      slider.closest(effortRow).dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', code:'Escape', bubbles:true, cancelable:true}));
      if (effort && effort !== 'none') {
        stopRetries();
        unconfirmedZero = effort;
        return;
      }
    }
    const inspectHome = key === '/' && button && inspected !== button &&
      (button === learnedButton || button.matches(triggerSelector) || /模型|model/i.test(button.getAttribute('aria-label') || '') ||
        (button.closest('header') && /^ChatGPT/.test(button.innerText)));
    if (current === 'Instant') {
      if (!slider || !unconfirmedZero) stopRetries();
      return;
    }
    if (!current && !force && !restoring && !inspectHome) return;
    if (attempted && !restoring) return;
    const instant = !button?.dataset.selectedReasoningEffort && Array.from(document.querySelectorAll(options))
      .find(el => visible(el) && option(el) === 'Instant');
    if (instant) {
      attempted = true;
      restoring = false;
      verifyLater();
      instant.click();
      if (model(trigger()) === 'Instant') attempted = false;
    } else if (button && !attempted) {
      inspected = button;
      if (button.matches(effortButton) && button.getAttribute('aria-expanded') !== 'true') openedForRestore = button;
      attempted = restoring = true;
      verifyLater();
      openMenu(button);
    }
  }

  function confirmSwitch(item, name) {
    const conversation = key;
    const dialog = document.createElement('dialog');
    pending = dialog;
    const root = document.createElement('div');
    dialog.append(root);
    const shadow = root.attachShadow({ mode: 'closed' });
    dialog.style.cssText = 'pointer-events:auto;margin:auto;padding:0;border:none;border-radius:20px;width:min(390px,92vw);box-shadow:0 16px 64px #0003';
    shadow.innerHTML = `
      <style>
        section{padding:26px;background:#fff;color:#192b2b;font:15px/1.6 system-ui}
        small{color:#00745d;font-weight:700;letter-spacing:1px}
        h2{margin:12px 0 6px;font-size:21px}p{margin:0 0 18px;color:#506563}
        button{display:block;width:100%;padding:11px;border:0;border-radius:10px;background:#edf4f2;
          color:inherit;font:inherit;font-weight:600;cursor:pointer;margin-top:9px}
        button:first-of-type{background:#006b57;color:white}
        button:last-child{background:transparent;font-weight:400}
        button:hover{filter:brightness(.94);text-decoration:underline}
      </style>
      <section><small>QUOTA GUARD</small>
      <h2></h2><p></p>
      <button autofocus></button><button></button><button></button></section>`;
    const [cancel, allow, block] = shadow.querySelectorAll('button');
    const unsubscribe = quotaI18n.subscribe(() => {
      dialog.lang = quotaI18n.lang;
      const title = t('switchTo', t(name));
      dialog.setAttribute('aria-label', title);
      shadow.querySelector('h2').textContent = title;
      shadow.querySelector('p').textContent = t(item.matches(effortRow) ? 'effortWarning' : 'warning');
      cancel.textContent = t('stay');
      allow.textContent = t('unlock');
      block.textContent = t('silence');
    });
    cancel.onclick = () => dialog.close();
    block.onclick = () => dialog.close('block');
    allow.onclick = () => dialog.close('allow');
    dialog.onclose = () => {
      unsubscribe();
      dialog.remove();
      if (syncMode() || pending !== dialog) return;
      pending = null;
      if (route() !== conversation || key !== conversation) return;
      const choice = dialog.returnValue;
      if (choice) decisions.set(key, choice);
      if (choice !== 'allow') return restore();
      if (item.matches(effortRow)) return;
      if (visible(item) && option(item) === name) return item.click();
      // Moving focus to the dialog can unmount the original menu.
      openMenu(trigger());
      const deadline = performance.now() + 1000;
      const session = generation;
      function retry() {
        if (syncMode() || generation !== session) return;
        if (route() !== conversation || decisions.get(conversation) !== 'allow') return;
        const replacement = Array.from(document.querySelectorAll(itemSelector))
          .find(el => el.dataset.testid === item.dataset.testid && option(el) === name && visible(el));
        if (replacement) replacement.click();
        else if (performance.now() < deadline) requestAnimationFrame(retry);
      }
      requestAnimationFrame(retry);
    };
    document.body.append(dialog);
    dialog.showModal();
  }

  function intercept(event) {
    if (event.type === 'keydown' && !['Enter',' ','ArrowRight','ArrowUp','End','PageUp'].includes(event.key)) return;
    if (paused || syncMode()) return;
    syncRoute();
    const target = event.target;
    if (!(target instanceof Element)) return;
    const row = target.closest(effortRow);
    if (row && decisions.get(key) !== 'allow') {
      if (event.type === 'keydown' && !['ArrowRight','ArrowUp','End','PageUp'].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!pending && decisions.get(key) !== 'block' && ['pointerup','click','keydown'].includes(event.type)) {
        confirmSwitch(row, 'advanced');
      }
      return;
    }
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    if (event.isTrusted && event.type === 'pointerdown' && Date.now() < captureUntil) capturePicker(target);
    if (event.type === 'click' && key === '/' && target.closest('[data-testid="create-new-chat-button"],a[href="/"]')) {
      decisions.delete(key);
      inspected = null;
      stopRetries();
      schedule();
    }
    if (target.closest('a[href]')) draftSent = 0;
    if ((event.type === 'click' && target.closest('[data-testid="send-button"]')) ||
        (event.key === 'Enter' && !event.shiftKey && !event.isComposing && target.closest('#prompt-textarea'))) {
      draftSent = Date.now() + 30000;
    }
    if (decisions.get(key) === 'allow') return;
    const item = target.closest(itemSelector);
    const name = option(item);
    if (!name || name === 'Instant') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!pending && decisions.get(key) !== 'block' && ['click','keydown','pointerup'].includes(event.type)) {
      confirmSwitch(item, name);
    }
  }
  function listen(enabled) {
    for (const type of ['pointerdown','mousedown','pointerup','click','keydown']) {
      if (enabled) window.addEventListener(type, intercept, true);
      else window.removeEventListener(type, intercept, true);
    }
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      if (paused) syncMode();
      else restore();
    });
  }
  const observer = new MutationObserver(schedule);
  const watchOptions = {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['aria-label','aria-expanded','data-testid','aria-checked','aria-selected','hidden','data-state','disabled','aria-disabled',
      'data-model-slug','data-model-id','data-selected-reasoning-effort','aria-valuenow','aria-controls','data-composer-navigation-target',
      'aria-current','aria-pressed','data-current-mode','data-composer-mode']
  };
  function onNavigation() {
    // On dedicated Codex routes only navigation and toolbar messages are needed.
    if (codexPath() && window.navigation) observer.disconnect();
    else observer.observe(document, watchOptions);
    if (!syncMode()) { syncRoute(); schedule(); }
  }
  window.addEventListener('popstate', () => {
    draftSent = 0;
    onNavigation();
  });
  window.navigation?.addEventListener('navigatesuccess', onNavigation);
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    if (syncMode()) {
      reply({ mode: 'codex' });
      return;
    }
    syncRoute();
    if (message === 'capture') {
      captureUntil = Date.now() + 20000;
      diagnostic = {};
      reply({ ready: true });
      return;
    }
    if (message === 'reset') {
      decisions.delete(key);
      pending?.close();
      stopRetries();
      restore(true);
    }
    const respond = () => {
      if (syncMode()) return reply({ mode: 'codex' });
      const button = trigger();
      reply({ mode: decisions.get(key) || 'ask', model: currentModel(button), hasPicker: !!button,
        diagnostic: report(), retrying: timer !== undefined && decisions.get(key) !== 'allow' });
    };
    if (message !== 'status') {
      setTimeout(respond, 450);
      return true;
    }
    respond();
  });
  listen(true);
  onNavigation();
})();
