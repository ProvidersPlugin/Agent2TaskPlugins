# Writing a Scheduled Task Plugin

**English** · [简体中文](./writing-task-plugin.md)

This guide explains how to author and package **Scheduled Task Plugins** for **Agent2API** (single-file sandboxed `.js` scripts or `.zip` packages).

For complete field references and advanced patterns, also see [Agent2API Scheduled Task Plugin Guide](https://github.com/aimod-cc/Agent2API/blob/main/docs/task-plugins.md).

---

## 1. Runtime & Sandbox Boundaries

- **Embedded QuickJS-NG sandbox**: Runs natively across platforms with no external Node.js or Python runtime required.
- **Strict isolation**: Zero filesystem, process, environment variable, or raw socket access. Limits: **32 MB** memory, **512 KB** stack, **1–300 s** execution timeout.
- **Permissions**: Network requests are limited to `permissions.domains` (use `["*"]` if users configure arbitrary URLs). Notifications require `permissions.notify: true`.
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

Available on `ctx`: `form`, `task`, `http.request(...)`, `storage.{get,set,delete,keys}`, `notify(...)`, `crypto.{sha256,hmacSha256,md5,randomBytes,base64Encode,base64Decode}`, `sleep(ms)`, and `log(msg)`.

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
