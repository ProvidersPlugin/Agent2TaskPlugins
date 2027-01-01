# Writing a Scheduled Task Plugin

**English** · [简体中文](./writing-task-plugin.md)

This guide explains how to author and package **Scheduled Task Plugins** for **Agent2API** (single-file sandboxed `.js` scripts or `.zip` packages).

For complete field references and advanced patterns, also see [Agent2API Scheduled Task Plugin Guide](https://github.com/aimod-cc/Agent2API/blob/main/docs/task-plugins.md).

---

## 1. Runtime & Sandbox Boundaries

- **Embedded QuickJS-NG sandbox**: Runs natively across platforms with no external Node.js or Python runtime required.
- **Strict isolation**: Zero filesystem, process, environment variable, or raw socket access. Limits: **32 MB** memory, **512 KB** stack, **1–300 s** execution timeout.
- **Permissions**: Network requests are limited to `permissions.domains` (use `["*"]` if users configure arbitrary URLs). Notifications require `permissions.notify: true`. Interactive CAPTCHA prompts require declaring `permissions.captcha: true` (disabled unless declared; users can toggle it off anytime on the plugin card).
- **Zero UI boilerplate**: Declare fields, action buttons, and status badges in the header JSON block; Agent2API renders native UI across desktop, web, and mobile. Fields with `"secret": true` are encrypted with AES-256-GCM.
- **Size limits**: `script.js` ≤ **256 KB**, optional icon ≤ **512 KB**, packaged `.zip` ≤ **2 MB**.

---

## 2. Directory Layout

Inside this repository, create `plugins/<slug>/`:

```text
plugins/<slug>/
├─ script.js       # Required: header manifest + onAction / onSchedule exports
├─ icon.svg        # Optional: icon.svg, icon.png, or icon.webp
└─ pack.json       # Optional: auto-generated from script.js header when omitted
```

Reference implementation: [`plugins/newapi-login-checkin/script.js`](../plugins/newapi-login-checkin/script.js).

---

## 3. Header Manifest

Add a `/* @agent2api-task-plugin { ... } */` JSON block at the top of `script.js`:

```js
/* @agent2api-task-plugin
{
  "id": "agent2api-task-my-checkin",
  "name": "Example Site Check-In",
  "version": "1.0.0",
  "description": "Sign in on a schedule and record balance and check-in status.",
  "author": "your-name",
  "category": "checkin",
  "defaultCron": "15 8 * * *",
  "timeoutSecs": 60,
  "permissions": {
    "domains": ["*"],
    "notify": true
  },
  "fields": [
    { "key": "baseUrl", "label": "Site URL", "type": "text", "required": true },
    { "key": "username", "label": "Account", "type": "text", "required": true },
    { "key": "password", "label": "Password", "type": "password", "secret": true, "required": true },
    { "key": "notifyOnSuccess", "label": "Notify on success", "type": "switch", "default": false }
  ],
  "actions": [
    { "id": "verify", "label": "Verify Login", "variant": "primary" }
  ],
  "statusFields": [
    { "key": "balance", "label": "Balance" },
    { "key": "lastCheckin", "label": "Last Check-In" }
  ]
}
*/
```

Supported field types: `text`, `password` (pair with `"secret": true`), `textarea`, `number`, `switch`, `select`, `segmented`, and `multiselect`. Any field can specify conditional visibility via `"when": { "key": "...", "equals": "..." }`.

---

## 4. Entrypoints & Sandbox API

Export `onAction(action, ctx)` (for button clicks) and `onSchedule(ctx)` (for scheduled or manual runs):

```js
export async function onAction(action, ctx) {
  if (action !== 'verify') return { level: 'warning', message: `Unknown action: ${action}` }
  const baseUrl = String(ctx.form.baseUrl || '').replace(/\/+$/, '')
  const res = await ctx.http.request({
    method: 'POST',
    url: `${baseUrl}/api/user/login`,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: ctx.form.username, password: ctx.form.password }),
  })
  if (res.status < 200 || res.status >= 300) throw new Error(`Login failed (HTTP ${res.status})`)
  const cookie = (res.setCookies || []).map(c => c.split(';')[0]).join('; ')
  await ctx.storage.set('session_cookie', cookie)
  return { level: 'success', message: 'Login verified', status: { balance: 'Ready' } }
}

export async function onSchedule(ctx) {
  const baseUrl = String(ctx.form.baseUrl || '').replace(/\/+$/, '')
  const cookie = await ctx.storage.get('session_cookie')
  if (!cookie) throw new Error('Please run "Verify Login" first')
  const res = await ctx.http.request({
    method: 'POST',
    url: `${baseUrl}/api/user/checkin`,
    headers: { Cookie: cookie },
  })
  const data = JSON.parse(res.body || '{}')
  return {
    level: 'success',
    message: data.message || 'Check-in completed',
    status: { balance: String(data.balance ?? '-'), lastCheckin: new Date().toISOString().slice(0, 10) },
  }
}
```

Available on `ctx`: `form`, `task`, `http.request(...)`, `storage.{get,set,delete,keys}`, `notify(...)`, `captcha.solve(options)` (supports `engine: "aliyun"` V2/V3, `"geetest"`, and `"alicom4"` when `permissions.captcha: true` is declared and allowed), `crypto.{sha256,hmacSha256,md5,randomBytes,base64Encode,base64Decode}`, `sleep(ms)`, and `log(msg)`.

Return object fields: `message`, `level` (`info` | `success` | `warning` | `error`), `status`, `qrText`, `imageDataUrl`, and `patchForm`.

---

## 5. Validate, Package & Import

```bash
# Validate header JSON, syntax, and size limits
node scripts/pack.mjs --check-only

# Build dist/{id}-{version}-task-script.zip + .sha256
node scripts/pack.mjs <plugin-dir>
```

Test locally by importing either `script.js` or the built `.zip` via **Scheduled Tasks → Task Plugins → Import script / ZIP** (or drag the `.zip` into **Plugins → More actions → Install from file**).

---

## 6. Third-Party Publishing & Community Auto-Discovery

You can also distribute scheduled task plugins independently without submitting a PR:

1. **GitHub Topic Auto-Discovery (Recommended)**: Keep `pack.json` (`"category": "scheduled_task"`, `"target": "task-script"`) and `script.js` (or `plugin.js`) at the repository root with matching `id` and `version`, publish a formal GitHub Release (not Draft/Prerelease) attaching `*-task-script.zip` (≤ 2 MB, ≤ 128 entries), and add the GitHub topic **`agent2api-plugin`**. Standalone loose `.js` repositories without a release `.zip` remain local-import only.
2. **Direct GitHub Install**: Users can paste `owner/repo` or the repo URL directly in Agent2API, inspect declared domains and notify permission, and confirm installation.
3. **Custom Plugin Source (`schemaVersion: 2`)**: List `"category": "scheduled_task"` entries with asset `target: "task-script"` in your HTTPS catalog JSON (see [Plugin Development Overview](https://github.com/aimod-cc/Agent2API/blob/main/docs/plugin-development.md)).

---

## 7. Protocol & Distribution Changelog

### `3.8.0` — Optional Allowlisted Creator `funding` Links

- **What changed**: `pack.json` and `@agent2api-task-plugin` headers accept optional `funding` links (string, `{ "url", "label"? }`, or up to 3 allowlisted sponsorship URLs across GitHub Sponsors, Afdian, Ko-fi, Buy Me a Coffee, Open Collective, Patreon, Liberapay, Polar; with `.github/FUNDING.yml` fallback during community discovery). Rendered inside the plugin details dialog only, respecting admin-side hide overrides.
- **Effective from**: Agent2API `3.8.0` (built-in Skill `1.0.18`).
- **Compatibility & migration**: **100% backward-compatible** with existing scripts and `.zip` packages; older hosts safely ignore `funding`.

### After `3.7.7` — 7 New Interactive CAPTCHA Engines in `ctx.captcha.solve`

- **What changed**: Expanded `await ctx.captcha.solve(options)` from 3 engines to 10 engines across desktop, web, and mobile by adding `tcaptcha` (Tencent TCaptcha CN/Global), `geetest4` (GeeTest v4), `yidun` (NetEase YiDun), `dingxiang` (DingXiang), `turnstile` (Cloudflare Turnstile), `recaptcha` (Google reCAPTCHA v2), and `hcaptcha` (hCaptcha), backed by host-served isolated pages (`/api/plugin-captcha/frame/{engine}`) for origin-sensitive widgets.
- **Effective from**: First Agent2API host release after `3.7.7` (built-in Skill `1.0.16`).
- **Compatibility & migration**: 100% backward-compatible with all existing task scripts and `.zip` packages. Scripts invoking any of the 7 new engines require upgrading the Agent2API host past `3.7.7` (declare `minAppVersion` accordingly).

### `3.7.7` / Later Releases — Optional `min_app_version` / `minAppVersion` & Release-Level Compatibility Metadata

- **What changed**: Added optional `min_app_version` / `minAppVersion` (valid semver string) to `pack.json` and the `/* @agent2api-task-plugin ... */` script header metadata. Admin feeds, website `/api/plugins/catalog`, and `community-plugins.json` expose release-level `abi`, `requires`, and `minAppVersion` (including automatic `3.6.7` minimum derivation when `permissions.captcha: true`) for client pre-download gating and auto-update skipping. When maintaining companion WASM packages, **never add unsupported top-level fields to `wasm.json`** (older hosts fail strict manifest validation).
- **Effective from**: Client pre-download gating and auto-update skipping take effect in Agent2API `3.7.7` and later releases (admin catalog feeds support it immediately).
- **Compatibility & migration**: 100% backward-compatible with existing task scripts (all new fields are optional; existing scripts need no changes and older clients ignore new catalog fields).

### After `3.6.6` — Interactive CAPTCHA Channel (`permissions.captcha` & `ctx.captcha.solve`)

- **What changed**: Added optional `"captcha": true` under header `permissions` (default `false`) and `await ctx.captcha.solve(options)` in the QuickJS-NG sandbox, allowing scripts to prompt users on desktop, web, or mobile to solve Aliyun (V2/V3), Geetest, or Alicom4 CAPTCHAs. Disabled unless declared; users can toggle the permission on/off per plugin at any time.
- **Effective from**: First Agent2API host release after `3.6.6`.
- **Compatibility & migration**: 100% backward-compatible for existing task scripts without `permissions.captcha`. Scripts invoking `ctx.captcha.solve` require upgrading the Agent2API host beyond `3.6.6`.

### After `3.6.2-beta.2`: Unified Third-Party Distribution Support

- **What changed**: `#agent2api-plugin` community discovery, direct GitHub `owner/repo` installation, and `schemaVersion: 2` custom plugin sources now support `scheduled_task` plugins via `*-task-script.zip` release packages with two-step permission previews and source isolation.
- **Effective from**: First Agent2API release after `3.6.2-beta.2` and the updated community catalog indexer (`community-plugins.json`).
- **Compatibility & migration**: Fully backward-compatible with local `.js` / `.zip` imports. Existing single-file task authors joining community auto-discovery only need to keep root `pack.json` + matching script headers, release `*-task-script.zip`, and add topic `agent2api-plugin`.
