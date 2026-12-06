# AI 厂商官方状态监控

定时巡检主流 AI 厂商与基础设施的公开官方状态页，无需登录或 API Key，在服务发生异常、故障升级或恢复正常时第一时间推送中文通知。

## 支持的官方状态源

全部状态源均直连厂商公开只读状态接口（无中转、无登录态）：

| 厂商 | 官方状态页 | 数据接口 |
| --- | --- | --- |
| OpenAI | `status.openai.com` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Anthropic / Claude | `status.claude.com` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| DeepSeek | `status.deepseek.com` | 官方 Atom 订阅 (`/feed.atom?lang=en`) |
| Google Cloud / Gemini | `status.cloud.google.com` | 官方事件 JSON (`/incidents.json`，自动过滤 Gemini / Vertex AI) |
| OpenRouter | `status.openrouter.ai` | 官方状态页 JSON (`/config.json`) |
| GitHub（含 Copilot） | `www.githubstatus.com` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Moonshot / Kimi | `status.moonshot.cn` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Cursor / xAI | `status.x.ai` | Statuspage 兼容 JSON (`/api/compat/summary.json`) |
| Mistral AI | `status.mistral.ai` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Groq | `groqstatus.com` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Perplexity | `status.perplexity.com` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Windsurf | `status.windsurf.com` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Cohere | `status.cohere.com` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Fireworks AI | `status.fireworks.ai` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| ElevenLabs | `status.elevenlabs.io` | Statuspage v2 JSON (`/api/v2/summary.json`) |
| Cloudflare | `www.cloudflarestatus.com` | Statuspage v2 轻量端点 (`/status.json` + `/incidents/unresolved.json`) |

## 功能特点

- **智能变化去重**：基于任务隔离存储记录各厂商上次状态等级与活跃事件 ID；默认「仅状态变化时通知」模式仅在出现异常、异常升级、新增活跃事件或恢复正常时推送，避免重复刷屏。
- **分级告警过滤**：支持开关「包含轻微降级与计划维护」，关闭后仅在部分中断或严重故障时提醒。
- **单点容错**：单个厂商状态页超时或网络波动不会中断其余厂商巡检，也不会覆盖原有状态基线。
- **默认每 10 分钟巡检**：自带「立即巡检一次」和「重置状态基线」操作按钮，并在任务卡片直观展示整体状态、异常厂商、已监控数量和上次巡检时间。

## 导入方式

1. 下载本目录下的 `script.js`（或安装打包后的 `.zip` 插件包）。
2. 在 Agent2API 左侧进入 **「插件」** → 筛选 **「定时任务插件」** → 点击 **「导入脚本/包」**。
3. 导入后点击卡片上的 **「建任务」**，勾选关注的 AI 厂商，点击 **「立即巡检一次」** 验证效果并启用定时任务即可。
