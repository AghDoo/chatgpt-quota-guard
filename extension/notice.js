// Serialize the read and write across tabs in the extension's single worker.
let queue = Promise.resolve();
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message !== 'claimCodexNotice' || !sender.tab) return;
  queue = queue.then(async () => {
    const { codexNoticeSeen, codexNoticeEnabled } = await chrome.storage.local.get(
      ['codexNoticeSeen', 'codexNoticeEnabled']
    );
    if (codexNoticeSeen || codexNoticeEnabled === false) return false;
    await chrome.storage.local.set({ codexNoticeSeen: true });
    return true;
  }).then(reply, () => reply(false));
  return true;
});
