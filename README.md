# ChatGPT Quota Guard

**Protect Your AI Quota.**

Keep Instant as default. Save advanced models for what matters.

ChatGPT Quota Guard is a browser extension designed to help you manage how you use ChatGPT models. It keeps everyday conversations on **Instant** by default and adds an intentional checkpoint before switching to a higher-usage model.

The goal is simple: keep routine conversations lightweight, and reserve your higher-capability model usage for tasks where it makes a meaningful difference.

## Why Quota Guard?

Not every conversation needs the same level of model capability.

Quick questions, casual conversations, and simple explanations can often stay on Instant. More demanding work may justify choosing a higher-capability model.

Without an intentional checkpoint, it can be easy to use a higher-usage model out of habit or by accident. Quota Guard is intended to make that choice deliberate—so you can keep your usage budget available for the work that matters most, including coding workflows.

## Core experience

### 1. Keep Instant as the default

Instant is the preferred model for everyday ChatGPT conversations.

When ChatGPT is using a model other than Instant, Quota Guard is designed to intercept the switch and bring the conversation back to the default usage policy.

### 2. Ask before unlocking

When you intentionally need a higher-capability model, you can choose to unlock it through an explicit confirmation.

The confirmation is a deliberate decision point—not a permanent change to your default preference.

### 3. Two ways to handle a blocked switch

Choose one of these policies, or keep Instant and ask again next time by pressing Escape:

- **Allow for this conversation:** explicitly permit the higher-capability model for the current conversation.
- **Block silently for this conversation:** keep the conversation on Instant and silently block further attempts to switch away during that conversation.

The second option is designed to avoid repeated interruptions after you have already made your decision.

## Design principles

- **Instant first:** everyday conversations should default to Instant.
- **Intentional unlock:** higher-capability models should require an explicit choice.
- **Conversation-scoped decisions:** an unlock or block decision applies to the current conversation, rather than silently changing the user's global preference.
- **No repeated nagging:** once a user chooses silent blocking for a conversation, further blocked attempts should not trigger repeated prompts.
- **User agency:** users can still choose a more capable model when the task genuinely calls for it.

## What this project is—and isn't

Quota Guard is a **usage-management aid**, not a quota bypass or an account-limit workaround.

It does not provide additional model usage, change ChatGPT subscription limits, or guarantee that a particular model consumes a specific amount of quota. Actual availability and usage accounting are determined by ChatGPT and its applicable plan and product policies.

The extension's purpose is to help users make model-selection decisions more deliberately.

## Install from a release or source

From [GitHub Releases](https://github.com/AghDoo/chatgpt-quota-guard/releases), download the attached `chatgpt-quota-guard-vX.Y.Z.zip` when available. Extract it before installation. GitHub's **Source code** archives use the repository layout instead.

1. Open `edge://extensions` in Microsoft Edge or `chrome://extensions` in Chrome and enable **Developer mode**.
2. Choose **Load unpacked** and select the repository's `extension/` folder or the extracted ZIP folder containing `manifest.json`.
3. Reload any open tabs at https://chatgpt.com/. The interface follows your browser language by default.
4. Open the toolbar popup to check the detected model and reset the current conversation. If detection fails, select Instant manually.

### Language · 語言 · 语言

Choose **Language** in the toolbar popup to override the browser default. English, Traditional Chinese and Simplified Chinese are available. Chinese script tags take priority over region. Taiwan, Hong Kong and Macao use Traditional Chinese by default. Other Chinese locales use Simplified Chinese. Unsupported languages fall back to English.

- 繁體中文：在工具列面板底部的「語言」選擇「繁體中文」或「跟隨瀏覽器」。
- 简体中文：在工具栏面板底部的“语言”选择“简体中文”或“跟随浏览器”。

Changes apply to the popup and confirmation dialogs across open ChatGPT tabs. Browser-managed extension metadata follows the browser locale. This setting does not change ChatGPT’s language. Model detection uses slider values, reasoning attributes and model identifiers before falling back to labels. Layouts without recognizable signals may require manual selection.

### Testing in Microsoft Edge

Disable older copies before loading the extracted folder. Refresh the ChatGPT tab after each extension update. The toolbar popup shows the installed version and connection status. Closing the popup leaves the guard active. Open ChatGPT’s model menu and try raising the performance slider or selecting Thinking without sending a message. A confirmation should appear. After allowing a slider change, choose the desired level again. If the button only says ChatGPT, open its menu so the extension can check the selected row, or use the toolbar retry button.

For the five-level performance picker, the guard reads the reasoning control and attempts to return the slider to zero with left-arrow events. If the picker is not detected, choose **Diagnose model picker**, then click the ChatGPT model button within 20 seconds. Reopen the toolbar popup to see the local report. This may select Instant. No diagnostic data is uploaded.

## Scope and limitations

- A nonblocking tip appears for five seconds on first entering the Codex workspace, once per browser profile across tabs and restarts. Disable it in the toolbar before first use. It never needs confirmation.
- Quota Guard pauses on `/codex` and its subpages, and when the page identifies Codex as the active mode. It cancels pending retries and confirmation dialogs, leaves the performance slider alone and resumes on return to ChatGPT. A Codex link in the sidebar or a mention in a chat does not activate this exclusion.

- Decisions live in memory in one tab. Returning to a conversation via in-page navigation preserves its decision. Reloading clears all decisions. An unlock allows all models in that conversation.
- For a new chat, the extension associates the draft decision with the next conversation URL within 30 seconds of a detected send. Following a link or using browser history cancels this transfer. Unusual navigation or failed sends can affect this heuristic.
- The extension relies on the model switcher's DOM attributes and recognizable labels. It attempts to restore Instant when the selector shows a known alternative. Unknown controls, unavailable models, site updates and automatic routing may escape detection. It does not block message submission. Check the model before sending.
- Local extension storage holds the language, the Codex tip preference and whether the tip has appeared. No backend, analytics or conversation text collection. The content script runs only on chatgpt.com.

## Development and verification

The extension runs directly from source. For the browser test, install Node.js 20+ and run:

```sh
npm ci
npx playwright install chromium
npm test
```

The test loads the unpacked MV3 extension into a temporary Chromium profile and intercepts requests with a local fixture. It covers automatic restoration, keyboard and pointer selection, cancellation, unlock, silent blocking, menu replacement and conversation navigation. Live signed-in ChatGPT compatibility still needs verification.

To check manually, start with Instant, select Thinking and cancel. Try again and allow the switch. Reset in the toolbar and verify Instant returns. Choose silent blocking and retry the switch, then check that a different chat prompts again.

## Releases

Use Bash, Node.js, zip and unzip. Run `npm run package` for a local build. The ZIP includes the extension files, the three `_locales` folders, README and LICENSE.

1. Set the version in `extension/manifest.json` and write English and Traditional Chinese notes in `releases/vX.Y.Z.md`.
2. Commit and push the intended revision. With Playwright installed and GitHub CLI authenticated, run `npm run release:draft`. This runs the browser test and attaches a fresh ZIP to a draft targeting the current commit in `AghDoo/chatgpt-quota-guard`.
3. Check the target, notes and extracted extension before publishing the draft on GitHub. Publishing creates the corresponding `vX.Y.Z` tag if it does not exist.

## License

This project is licensed under the [MIT License](LICENSE).
