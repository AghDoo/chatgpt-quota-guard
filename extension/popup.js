document.querySelector('header').textContent += ' · v' + chrome.runtime.getManifest().version;
const reset = document.querySelector('button');
const modes = { ask: '切換前詢問', allow: '此對話可自由切換', block: '此對話僅限 Instant' };

let refresh;
let request = 0;
async function update(message) {
  clearTimeout(refresh);
  const id = ++request;
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    const { mode, model, hasPicker, diagnostic, ready, retrying } = await chrome.tabs.sendMessage(tab.id, message);
    if (id !== request) return;
    if (mode === 'codex') {
      document.querySelector('h1').textContent = 'Codex 模式';
      document.querySelector('p').textContent = '已暫停防護。回到一般 ChatGPT 對話後會自動恢復。';
      reset.hidden = true;
      document.querySelector('section').hidden = true;
      return;
    }
    if (ready) return window.close();
    document.querySelector('section').hidden = false;
    document.querySelector('pre').textContent = diagnostic || '';
    document.querySelector('h1').textContent = modes[mode];
    document.querySelector('p').textContent = model
      ? model === 'Instant' ? '目前為即時（Instant）' : '目前模式為 ' + model
      : hasPicker
        ? '已找到選單，但按鈕未顯示可辨識的模型。可嘗試切回 Instant，並在頁面確認。'
        : '已連上頁面，找不到模型按鈕。請展開 ChatGPT 的模型選單，檢查是否有 Instant。';
    reset.hidden = mode === 'ask' && model === 'Instant';
    reset.textContent = mode === 'ask' ? hasPicker ? '重新偵測並切回 Instant' : '重新偵測' : '重設此對話的選擇';
    if (retrying && model !== 'Instant') {
      document.querySelector('p').textContent = '正在嘗試切回即時，請稍候。';
    }
    if (model !== 'Instant' && mode !== 'allow') refresh = setTimeout(() => update('status'), 750);
  } catch {
    if (id !== request) return;
    document.querySelector('section').hidden = true;
    document.querySelector('h1').textContent = '未連上 ChatGPT';
    document.querySelector('p').textContent = '請確認此擴充功能可存取 chatgpt.com，然後重新整理對話頁面。';
    reset.hidden = true;
  }
}
reset.onclick = () => update('reset');
document.querySelector('#capture').onclick = () => update('capture');
update('status');
