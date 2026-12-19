(() => {
  const triggerSelector = '[data-testid="model-switcher-dropdown-button"]';
  const itemSelector = '[role="menuitem"],[role="menuitemradio"],[role="option"],button';
  const trigger = () => document.querySelector(triggerSelector);
  const visible = el => el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const names = /\b(Instant|Thinking|Pro|Auto|Fast|Legacy)\b|即時|即时|思考|自動|自动/i;

  function model(el) {
    if (!el) return null;
    const id = el.dataset.testid || '';
    const slug = id.startsWith('model-switcher-') && !el.matches(triggerSelector)
      ? id.slice('model-switcher-'.length) : '';
    const match = el.innerText?.match(names) || slug.match(names) || el.getAttribute('aria-label')?.match(names);
    if (match) return /^(instant|即時|即时)$/i.test(match[0]) ? 'Instant' : match[0];
    return /^(gpt-|o\d)/i.test(slug) ? slug : null;
  }

  function option(el) {
    if (!el || el.matches(triggerSelector) || el.matches('[aria-haspopup="menu"],[aria-disabled="true"],:disabled')) return null;
    const button = trigger();
    if (!button) return null;
    const linked = document.getElementById(button.getAttribute('aria-controls') || '');
    if (!el.dataset.testid?.startsWith('model-switcher-') && !linked?.contains(el)) return null;
    return model(el);
  }

  const decisions = new Map();
  const route = () => location.pathname.match(/\/c\/([^/]+)/)?.[1] || location.pathname;
  let key = route();
  let draftSent = 0;
  let pending;
  let restoring = false;
  let attempted = false;
  let timer;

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
    attempted = false;
    restoring = false;
    clearTimeout(timer);
  }

  function openMenu(button) {
    if (!visible(button) || button.getAttribute('aria-expanded') === 'true') return;
    button.click();
    // Some menu triggers only handle pointerdown or keyboard activation.
    requestAnimationFrame(() => {
      if (button.getAttribute('aria-expanded') === 'false' && button === trigger()) {
        button.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowDown', bubbles: true}));
      }
    });
  }

  function restore() {
    syncRoute();
    const button = trigger();
    if (!visible(button) || pending || decisions.get(key) === 'allow') return;
    const current = model(button);
    if (!current || current === 'Instant') {
      attempted = false;
      restoring = false;
      clearTimeout(timer);
      return;
    }
    if (attempted && !restoring) return;
    const instant = Array.from(document.querySelectorAll('[data-testid^="model-switcher-"],[role="menu"] button,[role="menuitem"],[role="menuitemradio"],[role="option"]'))
      .find(el => visible(el) && option(el) === 'Instant');
    if (instant) {
      attempted = true;
      restoring = false;
      clearTimeout(timer);
      instant.click();
      if (model(trigger()) === 'Instant') attempted = false;
    } else if (!attempted) {
      attempted = restoring = true;
      timer = setTimeout(() => { restoring = false; }, 1500);
      openMenu(button);
    }
  }

  function confirmSwitch(item, name) {
    const conversation = key;
    const dialog = document.createElement('dialog');
    pending = dialog;
    dialog.setAttribute('aria-label', '確認切換模型');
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
      <section lang="zh-Hant"><small>QUOTA GUARD</small>
      <h2></h2><p>其他模型可能使用更多額度。你的選擇只對這段對話生效。</p>
      <button autofocus>維持 Instant</button>
      <button>允許此對話切換模型</button>
      <button>此對話一律封鎖，不再詢問</button></section>`;
    shadow.querySelector('h2').textContent = '切換至 ' + name + '？';
    const [cancel, allow, block] = shadow.querySelectorAll('button');
    cancel.onclick = () => dialog.close();
    block.onclick = () => dialog.close('block');
    allow.onclick = () => dialog.close('allow');
    dialog.onclose = () => {
      dialog.remove();
      if (pending !== dialog) return;
      pending = null;
      if (route() !== conversation || key !== conversation) return;
      const choice = dialog.returnValue;
      if (choice) decisions.set(key, choice);
      if (choice !== 'allow') return restore();
      if (visible(item) && option(item) === name) return item.click();
      // Moving focus to the dialog can unmount the original menu.
      openMenu(trigger());
      const deadline = performance.now() + 1000;
      function retry() {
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
    syncRoute();
    if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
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
  for (const type of ['pointerdown','mousedown','pointerup','click','keydown']) {
    window.addEventListener(type, intercept, true);
  }

  let scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      restore();
    });
  }
  new MutationObserver(schedule).observe(document, {
    subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ['aria-label','aria-expanded','data-testid']
  });
  window.addEventListener('popstate', () => {
    draftSent = 0;
    schedule();
  });
  window.navigation?.addEventListener('navigatesuccess', schedule);
  chrome.runtime.onMessage.addListener((message, sender, reply) => {
    syncRoute();
    if (message === 'reset') {
      decisions.delete(key);
      pending?.close();
      attempted = false;
      restore();
    }
    reply({ mode: decisions.get(key) || 'ask', model: model(trigger()) });
  });
  schedule();
})();
