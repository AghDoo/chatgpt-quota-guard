# ChatGPT Quota Guard

**Protect Your AI Quota.**

Keep Instant as default. Save advanced models for what matters.

ChatGPT Quota Guard is a browser extension concept designed to help you manage how you use ChatGPT models. It keeps everyday conversations on **Instant** by default and adds an intentional checkpoint before switching to a higher-usage model.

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

If you decline to unlock a higher-capability model, the selected behavior is:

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

## Project status

This repository is the home of the ChatGPT Quota Guard browser extension.

**Status: Early development.** Implementation details, supported browsers, installation instructions, and release availability will be documented here as they are verified.

## License

This project is licensed under the [MIT License](LICENSE).
