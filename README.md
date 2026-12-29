# Agent2TaskPlugins

**English** · [简体中文](./README.zh-CN.md) · [Writing a Task Plugin](./docs/writing-task-plugin.en.md)

> [!NOTE]
> Issues are disabled in this repository — please submit all bug reports, plugin issues, and feature discussions in the main repository: [aimod-cc/Agent2API Issues](https://github.com/aimod-cc/Agent2API/issues). Pull requests are welcome; before opening a PR, please read the [PR Guide](./.agents/skills/pr-guide/SKILL.md) (target `main`).

Open-source **Scheduled Task Plugins** for [Agent2API](https://github.com/aimod-cc/Agent2API).

Every plugin in this repository is a sandboxed single-file JavaScript plugin (`/* @agent2api-task-plugin ... */`). Agent2API automatically renders the declared form inputs, encrypted password fields, custom action buttons, and status summaries natively across desktop, web, and mobile clients.

## Plugins

| Plugin | ID | Description | Entry |
| --- | --- | --- | --- |
| New API Login Keep-Alive & Check-In | `agent2api-task-newapi-login-checkin` | Configurable URL, account, and encrypted password for New API / One API compatible sites; maintains login sessions, queries remaining quota, and supports scheduled keep-alive or check-in. | [`plugins/newapi-login-checkin/script.js`](./plugins/newapi-login-checkin/script.js) |
| AI Provider Status Watch | `agent2api-task-ai-status-watch` | Monitors 16 official public status pages (OpenAI, Anthropic/Claude, DeepSeek, Google Cloud/Gemini, OpenRouter, GitHub, Moonshot/Kimi, Cursor/xAI, Mistral AI, Groq, Perplexity, Windsurf, Cohere, Fireworks AI, ElevenLabs, Cloudflare) and notifies on outages, escalations, or recoveries. | [`plugins/ai-status-watch/script.js`](./plugins/ai-status-watch/script.js) |
| Supabase Free Project Keep-Alive | `agent2api-task-supabase-keepalive` | Keeps Supabase free-tier projects active before the 7-day inactivity pause via table read (`GET`/`HEAD`), RPC invocation, or REST/Auth health checks; supports both new `sb_publishable_`/`sb_secret_` and legacy JWT keys with pause detection and run stats. | [`plugins/supabase-keepalive/script.js`](./plugins/supabase-keepalive/script.js) |

## Quick Import

1. Open Agent2API → **Scheduled Tasks** → **Task Plugins** (or manage from **Plugins → Other plugins → Scheduled tasks**) → **Import script / ZIP**, then select a plugin's `script.js` or packaged `.zip` archive (`.zip` archives can also be dropped directly into **Plugins → More actions → Install from file**).
2. Click **New task** on the plugin card, enter your site URL, account, and password (stored encrypted), and click **Verify login**.

## Packaging & Validation

Validate plugin manifests and build distributable `{id}-{version}-task-script.zip` archives (requires Node.js 20+):

```bash
# Validate metadata and syntax only (without writing dist/)
node scripts/pack.mjs --check-only

# Package all or specified plugin directories
node scripts/pack.mjs [plugin]
```

To attach the official Ed25519 signature (used automatically when pushing a `task-<plugin>-v<version>` release tag):

```bash
node scripts/pack.mjs --key /path/to/plugin-signing-key.json --require-signature
```

## License

[AGPL-3.0-only](./LICENSE)
