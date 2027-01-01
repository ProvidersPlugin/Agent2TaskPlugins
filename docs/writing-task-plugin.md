# 开发定时任务插件

[English](./writing-task-plugin.en.md) · **简体中文**

本指南介绍如何为 **Agent2API** 编写与打包**定时任务插件**（单文件 JavaScript 沙箱脚本或 `.zip` 分发包）。

完整字段参考与进阶示例，也可参阅主仓库文档：[Agent2API 定时任务插件开发指南](https://github.com/aimod-cc/Agent2API/blob/main/docs/task-plugins.md)。

---

## 1. 运行模型与安全边界

- **内置 QuickJS-NG 沙箱**：无需 Node.js、Python 或任何外部解释器，跨平台直接运行。
- **严格隔离**：无文件系统、无子进程、无环境变量、无任意 TCP/UDP 套接字。单次执行内存上限 **32 MB**、栈上限 **512 KB**、超时 **1–300 秒**。
- **网络、通知与人机验证授权**：仅允许访问头部声明的 `permissions.domains` 域名（可声明 `["*"]` 以支持用户自填网址，仍受宿主安全检查）；仅在 `permissions.notify: true` 时可发送通知；仅在声明 `permissions.captcha: true` 且用户未在插件卡片关闭时可唤起交互式人机验证弹窗。
- **零前端开发**：在文件头 JSON 注释中声明表单字段、按钮和状态指标，Agent2API 在桌面端、网页端和移动端自动渲染原生表单；标有 `secret: true` 的字段使用 AES-256-GCM 加密存储，不会明文回传前端。
- **文件体积上限**：单文件 `script.js` ≤ **256 KB**，图标 ≤ **512 KB**，打包后的 `.zip` ≤ **2 MB**。

---

## 2. 目录结构

在本仓库中，每个插件放在 `plugins/<slug>/` 下：

```text
plugins/<slug>/
├─ script.js       # 必需，包含头部元数据与 onAction / onSchedule 入口
├─ icon.svg        # 可选，也支持 icon.png 或 icon.webp（建议 1:1 比例）
└─ pack.json       # 可选；省略时 scripts/pack.mjs 会按 script.js 头部自动生成
```

可参考现成范例：[`plugins/newapi-login-checkin/script.js`](../plugins/newapi-login-checkin/script.js)。

---

## 3. 头部元数据声明

在 `script.js` 顶部放置 `/* @agent2api-task-plugin { ... } */` JSON 块：

```js
/* @agent2api-task-plugin
{
  "id": "agent2api-task-my-checkin",
  "name": "示例站点签到",
  "version": "1.0.0",
  "description": "定时登录并执行每日签到，记录余额与状态。",
  "author": "your-name",
  "homepage": "https://github.com/your-org/your-repo",
  "category": "checkin",
  "defaultCron": "15 8 * * *",
  "timeoutSecs": 60,
  "permissions": {
    "domains": ["*"],
    "notify": true
  },
  "fields": [
    {
      "key": "baseUrl",
      "label": "站点地址",
      "type": "text",
      "required": true,
      "placeholder": "https://example.com"
    },
    {
      "key": "username",
      "label": "账号",
      "type": "text",
      "required": true
    },
    {
      "key": "password",
      "label": "密码",
      "type": "password",
      "secret": true,
      "required": true
    },
    {
      "key": "notifyOnSuccess",
      "label": "成功时推送通知",
      "type": "switch",
      "default": false
    }
  ],
  "actions": [
    {
      "id": "verify",
      "label": "立即验证登录",
      "variant": "primary"
    }
  ],
  "statusFields": [
    { "key": "balance", "label": "当前余额" },
    { "key": "lastCheckin", "label": "最近签到" }
  ]
}
*/
```

### 支持的 8 种表单字段类型

| `type` | 用途 | 常用附加属性 |
| --- | --- | --- |
| `text` | 单行文本 | `placeholder`, `default`, `required` |
| `password` | 密码/密钥输入 | 务必同时设 `"secret": true` 启用加密存储 |
| `textarea` | 多行文本（如 Cookie / JSON） | `placeholder`, `secret` |
| `number` | 数值 | `min`, `max`, `step`, `default` |
| `switch` | 开关 | `default` (`true` / `false`) |
| `select` | 下拉单选 | `options: [{ "label": "...", "value": "..." }]` |
| `segmented` | 分段单选按钮 | `options` |
| `multiselect` | 多选标签 | `options`, `default: []` |

所有字段均支持条件联动显示：`"when": { "key": "mode", "equals": "cookie" }`。

---

## 4. 脚本入口与沙箱 API

脚本导出两个异步入口函数：`onAction(action, ctx)`（响应用户点击表单按钮）与 `onSchedule(ctx)`（响应定时触发或手动「立即运行」）。

```js
export async function onAction(action, ctx) {
  if (action !== 'verify') {
    return { level: 'warning', message: `未知操作：${action}` }
  }
  const baseUrl = String(ctx.form.baseUrl || '').replace(/\/+$/, '')
  const res = await ctx.http.request({
    method: 'POST',
    url: `${baseUrl}/api/user/login`,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: ctx.form.username,
      password: ctx.form.password,
    }),
  })
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`登录失败（HTTP ${res.status}）`)
  }
  const cookie = (res.setCookies || []).map(c => c.split(';')[0]).join('; ')
  await ctx.storage.set('session_cookie', cookie)
  return {
    level: 'success',
    message: '登录验证成功，会话已保存',
    status: { balance: '已就绪' },
  }
}

export async function onSchedule(ctx) {
  const baseUrl = String(ctx.form.baseUrl || '').replace(/\/+$/, '')
  const cookie = await ctx.storage.get('session_cookie')
  if (!cookie) {
    throw new Error('尚未登录，请先点击「立即验证登录」')
  }
  const res = await ctx.http.request({
    method: 'POST',
    url: `${baseUrl}/api/user/checkin`,
    headers: { Cookie: cookie },
  })
  const data = JSON.parse(res.body || '{}')
  const msg = data.message || '签到完成'
  if (ctx.form.notifyOnSuccess) {
    await ctx.notify({ title: ctx.task.name, body: msg })
  }
  return {
    level: 'success',
    message: msg,
    status: {
      balance: String(data.balance ?? '-'),
      lastCheckin: new Date().toISOString().slice(0, 10),
    },
  }
}
```

### `ctx` 可用能力速查

- `ctx.form`：用户填写的表单值（已自动解密 `secret` 字段）。
- `ctx.task`：当前任务信息（`id`, `name`, `pluginId`, `cron`）。
- `ctx.http.request({ method, url, headers, body, timeoutMs, followRedirects })`：返回 `{ status, headers, setCookies, body }`。
- `ctx.storage.{get, set, delete, keys}()`：任务专属加密 KV 存储，用于保存会话 Cookie、Token 或上次执行游标。
- `ctx.notify({ title, body, level })`：通过宿主配置的通知渠道发送提醒（需声明 `permissions.notify: true`）。
- `ctx.captcha.solve(options)`：向桌面端、网页端或手机端弹出受控交互式人机验证窗口并等待用户完成（需声明 `permissions.captcha: true` 且用户未关闭）。支持 10 款引擎：`aliyun`（`protocol: "v2" | "v3"`、`prefix`、`sceneId`、`region`）、`geetest`（`gt`、`challenge`、`success`、`new_captcha`）、`alicom4`（`captchaId`）、`tcaptcha`（`appId`、可选 `aidEncrypted` / `region: "cn" | "global"`）、`geetest4`（`captchaId`、可选 `riskType`）、`yidun`（`captchaId`、可选 `mode`）、`dingxiang`（`appId`、可选 `style`）、`turnstile`（`siteKey`、可选 `action` / `cData`）、`recaptcha`（`siteKey`、可选 `mirror: "recaptcha.net" | "google"` / `size`）与 `hcaptcha`（`siteKey`、可选 `size`），返回对应验证凭据对象。
- `ctx.crypto.{sha256, hmacSha256, md5, randomBytes, base64Encode, base64Decode}`：常用哈希与编码工具。
- `ctx.sleep(ms)`：异步等待。
- `ctx.log(msg)`：输出执行日志，便于在任务运行记录中排查。

### 返回值字段

| 字段 | 说明 |
| --- | --- |
| `message` | 展示在任务记录和提示框中的结果摘要 |
| `level` | `"info"` / `"success"` / `"warning"` / `"error"` |
| `status` | 键值对，对应 `statusFields` 中的 `key`，自动显示在任务卡片上 |
| `qrText` | 可选；展示二维码（适合扫码登录场景） |
| `imageDataUrl` | 可选；展示验证码图片或结果图（`data:image/...`） |
| `patchForm` | 可选；回写更新部分表单字段（例如换发后的 Token） |

---

## 5. 校验、打包与导入

使用 Node.js 20+ 运行仓库自带的校验与打包脚本：

```bash
# 仅检查头部 JSON、语法和体积上限
node scripts/pack.mjs --check-only

# 打包指定插件（输出 dist/{id}-{version}-task-script.zip 与 .sha256）
node scripts/pack.mjs my-checkin
```

### 本地导入测试

- **直接导入单文件**：打开 Agent2API → **定时任务 → 任务插件 → 导入脚本/包**，选择 `script.js`。
- **导入 ZIP 包**：选择 `dist/*.zip`，或在 **插件 → 更多操作 → 从文件安装** 中直接拖入 `.zip`。

### 分享与贡献

- 你可以直接将单文件 `script.js` 或 `.zip` 分享给其他用户本地导入；
- 也欢迎向本仓库提交 PR（放在 `plugins/<slug>/` 下），通过审核并合并后会进入官方定时任务插件目录。

---

## 6. 第三方独立发布与社区自动收录

无需向官方仓库提 PR，也可以将定时任务插件作为独立开源仓库分发给用户：

1. **GitHub Topic 自动收录（推荐）**
   - 在 GitHub 公开（非归档）仓库根目录放置 `pack.json`（含 `"category": "scheduled_task"`、`"target": "task-script"`）和 `script.js`（或 `plugin.js`），确保两者 `id` 与 `version` 一致。
   - 使用 `node scripts/pack.mjs <slug>`（或按同等结构）打成 `*-task-script.zip`（≤ 2 MB，≤ 128 个文件），发布正式 GitHub Release（非 Draft / Prerelease）。
   - 为仓库添加 GitHub Topic：**`agent2api-plugin`**。官网巡检通过后自动进入社区插件目录。
   - 注意：仅含零散 `.js` 单文件、未发布 `*-task-script.zip` 的仓库不参与社区自动收录，仅支持本地单文件导入。
2. **GitHub 仓库直装**
   - 用户可在软件内直接输入 `owner/repo` 或仓库 URL，主程序下载 Release ZIP 后展示声明的 **域名白名单** 与 **通知权限**，确认后安装。
3. **自定义插件源（`schemaVersion: 2`）**
   - 可将 `scheduled_task` 条目托管在公网 HTTPS JSON 清单中（格式见[主仓库总览文档](https://github.com/aimod-cc/Agent2API/blob/main/docs/plugin-development.md)），`asset.target`（或 `platforms[].target`）使用 `"task-script"` 指向 `*-task-script.zip`。

---

## 7. 协议与分发变更记录

### 2027-01（3.8.0）：支持可选白名单创作者赞助入口（`funding`）

- **变更内容**：`pack.json` 与 `@agent2api-task-plugin` 头部均新增可选 `funding` 字段（支持单个 URL、`{ "url", "label"? }` 或最多 3 条数组，仅放行 GitHub Sponsors、爱发电、Ko-fi、Buy Me a Coffee、Open Collective、Patreon、Liberapay、Polar 白名单；社区巡检未声明时自动读取 `.github/FUNDING.yml`）。客户端仅在插件详情页底部展示「支持作者」入口，并受管理后台按插件/仓库隐藏开关约束。
- **生效版本**：主程序 `3.8.0` 及内置「Agent2API 插件制作」Skill（`1.0.18`）。
- **兼容性与迁移**：**100% 向后兼容既有脚本与 `.zip` 包**，旧主程序自动忽略 `funding`。

### 2026-12（3.7.7 之后）：`ctx.captcha.solve` 新增 7 款高频人机验证引擎

- **变更内容**：`await ctx.captcha.solve(options)` 在既有阿里云 V2/V3、极验三代与阿里号码认证基础上，新增 `tcaptcha`（腾讯验证码国内/国际版）、`geetest4`（极验四代）、`yidun`（网易易盾）、`dingxiang`（顶象）、`turnstile`（Cloudflare Turnstile）、`recaptcha`（Google reCAPTCHA v2）与 `hcaptcha`（hCaptcha）共 7 款高频人机验证引擎（累计 10 款），桌面端、网页端、手机端同步支持，来源敏感引擎走主程序独立受控承载页（`/api/plugin-captcha/frame/{engine}`）。
- **生效版本**：主程序 `3.7.7` 之后的发布版本及内置「Agent2API 插件制作」Skill（`1.0.16`）。
- **兼容性与迁移**：对既有定时任务脚本与 `.zip` 包 **100% 向后兼容**；调用上述 7 款新引擎的脚本需先升级主程序，建议在脚本头部标注对应 `minAppVersion`。

### 2026-12（3.7.7 / 后续版本）：`pack.json` 与脚本头部支持可选 `min_app_version` / `minAppVersion` 与版本级兼容元数据

- **变更内容**：`pack.json` 及 `script.js` / `plugin.js` 的 `/* @agent2api-task-plugin ... */` 头部元数据新增可选 `min_app_version` / `minAppVersion` 字段（合法 semver 字符串）；管理后台、官网 `/api/plugins/catalog` 及社区目录（`community-plugins.json`）在版本级输出 `abi`、`requires`、`minAppVersion`（含 `permissions.captcha: true` 自动推导最低 `3.6.7`），供客户端下载前预检拦截与跳过自动更新。如同时打包 WASM 相关清单，**严禁在 `wasm.json` 中新增未支持的顶层字段**（旧主程序严格校验会报「Wasm 权限清单格式无效」）。
- **生效版本**：主程序 `3.7.7` 及后续版本生效客户端预检拦截与跳过自动更新（管理后台目录即刻兼容）。
- **兼容性与迁移**：对既有定时任务脚本 **100% 向后兼容**（所有新增字段均为可选，旧脚本无需修改，旧客户端自动忽略目录新字段）。

### 2026-12（3.6.6 之后）：新增交互式人机验证权限（`permissions.captcha` 与 `ctx.captcha.solve`）

- **变更内容**：定时任务插件头部 `permissions` 新增可选布尔字段 `"captcha": true`（默认 `false`），并在沙箱新增 `await ctx.captcha.solve(options)` 接口，支持在 `onAction` 或 `onSchedule` 中按需唤起阿里云（V2/V3）、极验或 Alicom4 人机验证弹窗。未声明时默认禁用；声明并安装后用户可随时在插件卡片的权限开关中关闭，运行超时或取消时安全返回错误。
- **生效版本**：主程序 `3.6.6` 之后的发布版本。
- **兼容性与迁移**：既有未声明 `permissions.captcha` 的定时任务脚本 **100% 向后兼容**，无需改动；调用 `ctx.captcha.solve` 的新版脚本在 `<= 3.6.6` 的旧版主程序上会因缺少 `ctx.captcha` 报错，使用前请先升级主程序。

### 2026-12（3.6.2-beta.2 之后）：开放定时任务插件三方收录与自定义源

- **变更内容**：统一使用 `#agent2api-plugin` 社区目录、GitHub 仓库直装和 `schemaVersion: 2` 自定义插件源全面支持定时任务插件（基于 `*-task-script.zip` 发布包），安装前均触发两步式权限确认并记录同源防劫持信息。
- **生效版本**：主程序 `3.6.2-beta.2` 之后的发布版本及同步更新后的社区巡检服务。
- **兼容性与迁移**：既有单文件 `.js` / `.zip` 导入与编辑器自建脚本完全兼容不受影响；如需加入社区自动收录或自定义源，只需在仓库根目录保留 `pack.json` + 头文件一致的脚本文件、打包并发布 `*-task-script.zip` 正式 Release、添加 `agent2api-plugin` Topic 即可。
