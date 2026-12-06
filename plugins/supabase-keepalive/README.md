# Supabase 免费项目保活

防止 **Supabase Free Plan（免费层）** 项目因连续 **7 天无数据库活动** 而被平台自动暂停休眠。支持一个插件创建多个任务实例，同时守护多个 Supabase 项目。

## 三种保活方式对比

| 模式 | 请求方式 | 是否真正触发数据库查询 | 适用场景 |
| --- | --- | --- | --- |
| **读取数据表（推荐）** | `GET /rest/v1/<表名>?select=*&limit=1`（可选 `HEAD` + `Prefer: count=none`） | 是（最稳妥） | 已有业务表或新建专用保活表 |
| **调用 RPC 函数** | `POST /rest/v1/rpc/<函数名>` | 是（函数内查询/更新表时） | 不希望直接暴露数据表查询权限 |
| **轻量接口探活** | `GET /rest/v1/` + `GET /auth/v1/health` | 否（仅探活网关与 Auth） | 免建表快速验证在线状态；部分情况下可能不计入数据库活跃，不建议作为唯一长期保活手段 |

> 默认计划为 **每天 09:00（`0 9 * * *`）**，每次仅发起 1 次极轻量查询，即使电脑临时关机数天也远低于 7 天休眠阈值。你也可以在任务设置里调整为每 2–3 天一次（例如 `0 9 1-31/2 * *` 或 `0 9 1-31/3 * *`）。

## 推荐配置：专用只读保活表（10 秒完成）

如果不想触碰现有业务表，可在 Supabase **SQL Editor** 中执行以下语句创建一张极简保活表：

```sql
create table if not exists public.keep_alive (
  id int primary key,
  note text default 'ok'
);

insert into public.keep_alive (id, note)
values (1, 'agent2api-keepalive')
on conflict (id) do nothing;

-- 若开启了 RLS，为公开密钥（Publishable / Anon Key）放行只读策略
alter table public.keep_alive enable row level security;

create policy "allow_keepalive_read"
  on public.keep_alive
  for select
  to anon, authenticated
  using (true);
```

随后在任务表单中：

1. **项目地址 / 项目 ID**：粘贴完整地址 `https://<project-ref>.supabase.co`，或直接填写 `<project-ref>`。
2. **API 密钥**：填写 `Project Settings → API Keys` 中的 Publishable / Anon Key（或 Secret / Service Role Key），系统自动加密存储。
3. **保活方式**：选择 **读取数据表（推荐）**，表名填 `keep_alive`。
4. 点击 **「立即测试保活」** 验证连通性与耗时，通过后保存任务即可。

### 可选：RPC 函数模式示例

如更偏好 RPC 模式，建议函数内部实际查询或更新一张表（避免纯 `return true` 常量函数不被计入数据库活动）：

```sql
create or replace function public.keep_alive()
returns timestamptz
language sql
security definer
as $$
  select now() from public.keep_alive limit 1;
$$;
```

## 密钥兼容与安全边界

- **新旧密钥全兼容**：自动识别 Supabase 新版密钥（`sb_publishable_...` / `sb_secret_...`，仅通过 `apikey` 请求头发送，避免触发 `Authorization` JWT 校验 401）以及旧版 JWT 密钥（`anon` / `service_role`，同时携带 `apikey` 与 `Authorization: Bearer`），并发送非浏览器 `User-Agent` 兼容 `sb_secret_`。
- **最小权限域名白名单**：`permissions.domains` 严格限定为 `*.supabase.co` 与 `*.supabase.in`，只连接 Supabase 云端官方地址，绝不外泄密钥到其他域名。
- **独立加密统计**：通过任务隔离存储记录累计成功次数、连续失败次数与最近保活时间；异常或疑似休眠时按所选通知策略推送系统通知。

## 常见报错排查

- **HTTP 401**：API 密钥无效、被撤销或复制不完整，请到 Supabase 控制台重新复制。
- **HTTP 403**：目标数据表或 RPC 函数开启了权限/RLS 限制，当前密钥无读取/执行权限；请开放对应只读策略，或改用高权限密钥。
- **HTTP 404**：数据表或 RPC 函数不存在，或自定义 Schema 未在 `API Settings → Exposed schemas` 中暴露。
- **HTTP 406**：高级选项中填写的自定义 Schema 未对 Data API 开放。
- **HTTP 540 / 503**：项目可能已因长期无活动被自动暂停休眠，请前往 [Supabase 控制台](https://supabase.com/dashboard) 手动点击恢复（Restore / Resume project）。

## 导入方式

1. 在 Agent2API 左侧进入 **「插件」** → **「定时任务插件」** → **「导入脚本/包」**，选择本目录的 `script.js` 或打包后的 `.zip`。
2. 点击插件卡片上的 **「建任务」**，填写项目地址、API 密钥和表名，点击 **「立即测试保活」** 确认无误后保存。
