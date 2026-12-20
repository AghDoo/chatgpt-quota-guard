const { t } = quotaI18n;
const $ = selector => document.querySelector(selector);
$('header').textContent += ' · v' + chrome.runtime.getManifest().version;
const language = $('#language');
const reset = $('#reset');
let refresh;
let request = 0;

function render({ mode = 'offline', model, hasPicker, diagnostic, retrying }) {
  const inactive = mode === 'codex' || mode === 'offline';
  $('h1').textContent = t(mode);
  $('section').hidden = inactive;
  reset.hidden = inactive || (mode === 'ask' && model === 'Instant');
  if (inactive) {
    $('p').textContent = t(mode === 'codex' ? 'paused' : 'access');
    return;
  }
  $('pre').textContent = diagnostic || '';
  $('p').textContent = model ? t('current', t(model)) : t(hasPicker ? 'unknown' : 'missing');
  reset.textContent = t(mode !== 'ask' ? 'reset' : hasPicker ? 'retry' : 'detect');
  if (retrying && model !== 'Instant') $('p').textContent = t('retrying');
  if (model !== 'Instant' && mode !== 'allow') refresh = setTimeout(() => update('status'), 750);
}

async function update(message) {
  clearTimeout(refresh);
  const id = ++request;
  try {
    const [tab] = await chrome.tabs.query({active:true, currentWindow:true});
    const state = await chrome.tabs.sendMessage(tab.id, message);
    if (id !== request) return;
    if (state.ready) return window.close();
    render(state);
  } catch {
    if (id === request) render({});
  }
}

language.onchange = async () => {
  $('[role="alert"]').textContent = '';
  try {
    await chrome.storage.local.set({language: language.value});
  } catch {
    language.value = quotaI18n.preference;
    $('[role="alert"]').textContent = t('saveError');
  }
};
reset.onclick = () => update('reset');
$('#capture').onclick = () => update('capture');
const notice = $('#notice');
async function renderNotice() {
  const {codexNoticeEnabled, codexNoticeSeen} = await chrome.storage.local.get(['codexNoticeEnabled','codexNoticeSeen']);
  notice.disabled = !!codexNoticeSeen;
  notice.checked = !codexNoticeSeen && codexNoticeEnabled !== false;
  $('#noticeText').textContent = t(codexNoticeSeen ? 'noticeSeen' : 'noticeSetting');
}
notice.onchange = async () => {
  try {
    await chrome.storage.local.set({codexNoticeEnabled: notice.checked});
  } catch {
    $('[role="alert"]').textContent = t('preferenceError');
    renderNotice();
  }
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.codexNoticeSeen || changes.codexNoticeEnabled)) renderNotice();
});

quotaI18n.subscribe(() => {
  document.documentElement.lang = quotaI18n.lang;
  language.value = quotaI18n.preference;
  renderNotice();
  $('label span').textContent = t('language');
  $('option[value="auto"]').textContent = t('auto');
  $('#capture').textContent = t('diagnose');
  $('small').textContent = t('instructions');
  update('status');
});
