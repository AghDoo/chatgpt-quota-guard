// Browser-managed manifest metadata lives in _locales. The UI also supports
// an explicit override, which chrome.i18n.getMessage cannot select per call.
const quotaI18n = (() => {
  const languages = ['en', 'zh_TW', 'zh_CN'];
  const messages = {
    language: ['Language', '語言', '语言'],
    auto: ['Browser default', '跟隨瀏覽器', '跟随浏览器'],
    ask: ['Ask before switching', '切換前詢問', '切换前询问'],
    allow: ['Switching allowed', '此對話可自由切換', '此对话可自由切换'],
    block: ['Instant only', '此對話僅限即時', '此对话仅限即时'],
    codex: ['Codex mode', 'Codex 模式', 'Codex 模式'],
    notice: ['You’re in Codex. Quota Guard won’t change your settings or interrupt your work.', '已進入 Codex 工作區。Quota Guard 不會切換模型或干預你的操作。', '已进入 Codex 工作区。Quota Guard 不会切换模型或干预你的操作。'],
    noticeSetting: ['Show a tip on first entering Codex', '首次進入 Codex 時提醒我', '首次进入 Codex 时提醒我'],
    noticeSeen: ['Codex tip already shown', '已顯示過 Codex 提醒', '已显示过 Codex 提醒'],
    preferenceError: ['Could not save the setting.', '無法儲存設定。', '无法保存设置。'],
    paused: ['Protection will resume when you return to ChatGPT.', '已暫停防護。回到一般 ChatGPT 對話後會自動恢復。', '已暂停保护。返回普通 ChatGPT 对话后会自动恢复。'],
    offline: ['Not connected to ChatGPT', '未連上 ChatGPT', '未连接到 ChatGPT'],
    access: ['Allow access to chatgpt.com and reload the chat tab.', '請確認插件可存取 chatgpt.com，然後重新整理對話頁面。', '请确认扩展可访问 chatgpt.com，然后刷新对话页面。'],
    current: ['Current mode: {value}', '目前模式為{value}', '当前模式为{value}'],
    unknown: ['Open the model menu to check the current mode.', '請展開模型選單確認目前模式。', '请展开模型菜单确认当前模式。'],
    missing: ['Model button not found. Open the model menu or run diagnostics.', '找不到模型按鈕。請展開模型選單或執行診斷。', '找不到模型按钮。请展开模型菜单或运行诊断。'],
    retry: ['Retry switching to Instant', '重新偵測並切回即時', '重新检测并切回即时'],
    detect: ['Check again', '重新偵測', '重新检测'],
    reset: ['Reset this chat', '重設此對話的選擇', '重置此对话的选择'],
    retrying: ['Switching back to Instant…', '正在嘗試切回即時…', '正在尝试切回即时…'],
    diagnose: ['Diagnose model picker', '診斷模型選單', '诊断模型菜单'],
    instructions: ['Start diagnostics, then click the model button within 20 seconds. This may select Instant. Reopen this panel for results.', '啟動診斷後，請在 20 秒內點選網頁的模型按鈕。若找到「即時」會嘗試切換。重新開啟此面板查看結果。', '开始诊断后，请在 20 秒内点击网页的模型按钮。若找到“即时”会尝试切换。重新打开此面板查看结果。'],
    waiting: ['Waiting for model button', '等待點選模型按鈕', '等待点击模型按钮'],
    button: ['Button', '按鈕', '按钮'],
    slider: ['Performance slider', '效能滑桿', '性能滑块'],
    options: ['Options', '選項', '选项'],
    unrecognized: ['Unknown', '未辨識', '未识别'],
    Instant: ['Instant', '即時（Instant）', '即时（Instant）'],
    Fast: ['Fast', '快速', '快速'],
    Legacy: ['Legacy', '舊版模型', '旧版模型'],
    Thinking: ['Thinking', '思考', '思考'],
    Auto: ['Auto', '自動', '自动'],
    advanced: ['higher performance', '進階效能', '高级性能'],
    switchTo: ['Switch to {value}?', '切換至{value}？', '切换至{value}？'],
    warning: ['Other models may use more quota. Your choice applies only to this chat.', '其他模型可能使用更多額度。你的選擇只對這段對話生效。', '其他模型可能消耗更多额度。你的选择仅对此对话生效。'],
    effortWarning: ['Higher performance may use more quota. After allowing it, select your preferred level again.', '提高效能可能使用更多額度。允許後，請再選一次需要的等級。', '提高性能可能消耗更多额度。允许后，请再次选择需要的等级。'],
    stay: ['Stay on Instant', '維持即時', '保持即时'],
    unlock: ['Allow switching for this chat', '允許此對話切換模型', '允许此对话切换模型'],
    silence: ['Block for this chat without asking again', '此對話一律封鎖，不再詢問', '此对话一律阻止，不再询问'],
    saveError: ['Could not save language.', '無法儲存語言設定。', '无法保存语言设置。']
  };

  function resolve(preference, browser = chrome.i18n.getUILanguage()) {
    if (languages.includes(preference)) return preference;
    const tag = browser.replaceAll('_', '-');
    if (!/^zh(-|$)/i.test(tag)) return 'en';
    return /-Hans\b/i.test(tag) ? 'zh_CN' : /-(Hant|TW|HK|MO)\b/i.test(tag) ? 'zh_TW' : 'zh_CN';
  }
  let preference = 'auto';
  let locale = resolve(preference);
  const listeners = new Set();
  function apply(value) {
    preference = languages.includes(value) ? value : 'auto';
    locale = resolve(preference);
    for (const listener of listeners) listener();
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.language) apply(changes.language.newValue);
  });
  chrome.storage.local.get('language').then(({language}) => apply(language)).catch(() => apply('auto'));
  return {
    resolve,
    get preference() { return preference; },
    get lang() { return locale.replace('_', '-'); },
    t(key, value = '') {
      if (!Object.hasOwn(messages, key)) return key;
      return messages[key][languages.indexOf(locale)].replace('{value}', () => value);
    },
    subscribe(fn) { listeners.add(fn); fn(); return () => listeners.delete(fn); }
  };
})();
