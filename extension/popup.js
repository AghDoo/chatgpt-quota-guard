const reset = document.querySelector('button');
const modes = { ask: '切換前詢問', allow: '此對話可自由切換', block: '此對話僅限 Instant' };

async function update(message) {
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    const { mode, model } = await chrome.tabs.sendMessage(tab.id, message);
    document.querySelector('h1').textContent = modes[mode];
    document.querySelector('p').textContent = model
      ? '目前辨識到的模型為 ' + model
      : '無法辨識目前模型，請手動確認是否選用 Instant。';
    reset.hidden = mode === 'ask' && model === 'Instant';
    reset.textContent = mode === 'ask' ? '重新嘗試切換至 Instant' : '重設此對話的選擇';
  } catch {
    reset.hidden = true;
  }
}
reset.onclick = () => update('reset');
update('status');
