/* @agent2api-task-plugin
{
  "id": "agent2api-task-supabase-keepalive",
  "name": "Supabase 免费项目保活",
  "version": "1.0.0",
  "description": "定时向 Supabase 免费层项目发起数据库读取、RPC 调用或接口探活，防止因连续 7 天无活动被自动暂停休眠，并在异常或疑似暂停时推送系统通知。",
  "defaultCron": "0 9 * * *",
  "defaultTimezone": "Asia/Shanghai",
  "defaultTimeout": 45,
  "permissions": {
    "domains": ["*.supabase.co", "*.supabase.in"],
    "notify": true
  },
  "fields": [
    {
      "key": "projectUrl",
      "label": "Supabase 项目地址 / 项目 ID",
      "type": "text",
      "required": true,
      "placeholder": "https://your-ref.supabase.co 或直接填写项目 ID",
      "description": "支持粘贴完整 Project URL 或仅填项目 ID（自动补全为 https://<id>.supabase.co）；为保障安全，仅允许访问官方 *.supabase.co 与 *.supabase.in 域名"
    },
    {
      "key": "apiKey",
      "label": "API 密钥",
      "type": "password",
      "required": true,
      "secret": true,
      "placeholder": "sb_publishable_... / sb_secret_... 或旧版 anon / service_role 密钥",
      "description": "自动加密保存，兼容新版 Publishable / Secret 密钥与旧版 JWT 密钥；若数据表开启 RLS，请使用有读取权限的密钥或放行对应只读策略"
    },
    {
      "key": "keepaliveMode",
      "label": "保活方式",
      "type": "segmented",
      "defaultValue": "table",
      "options": [
        { "value": "table", "label": "读取数据表（推荐）" },
        { "value": "rpc", "label": "调用 RPC 函数" },
        { "value": "health", "label": "轻量接口探活" }
      ],
      "description": "读取数据表与调用 RPC 会真正触发 PostgreSQL 查询，防 7 天暂停最稳妥；轻量探活免建表，但部分情况下可能无法重置数据库活跃计时"
    },
    {
      "key": "tableName",
      "label": "数据表名称",
      "type": "text",
      "placeholder": "例如 keep_alive 或任意已有业务表名",
      "description": "仅执行轻量只读查询（limit=1），不会改动数据；若表开启了 RLS，请确保所用密钥可读或已为该表开放只读策略",
      "when": { "key": "keepaliveMode", "equals": "table" }
    },
    {
      "key": "rpcName",
      "label": "RPC 函数名称",
      "type": "text",
      "placeholder": "例如 keep_alive 或 ping_db",
      "description": "通过 POST 调用 /rest/v1/rpc/<函数名>；建议函数内部实际查询或更新一张表，避免纯常量返回被忽略",
      "when": { "key": "keepaliveMode", "equals": "rpc" }
    },
    {
      "key": "notifyPolicy",
      "label": "系统通知策略",
      "type": "select",
      "defaultValue": "on_error",
      "options": [
        { "value": "on_error", "label": "仅保活失败或项目已暂停时通知" },
        { "value": "always", "label": "每次定时保活都通知" },
        { "value": "off", "label": "不发送系统通知" }
      ]
    },
    {
      "key": "schema",
      "label": "数据库 Schema",
      "type": "text",
      "group": "advanced",
      "defaultValue": "public",
      "placeholder": "public",
      "description": "默认为 public；仅当数据表或 RPC 位于其他已暴露的自定义 Schema 时修改"
    },
    {
      "key": "selectColumns",
      "label": "查询列名",
      "type": "text",
      "group": "advanced",
      "defaultValue": "*",
      "placeholder": "* 或 id",
      "description": "默认 *；表字段较多时可改为 id 等主键列以减少流量消耗",
      "when": { "key": "keepaliveMode", "equals": "table" }
    },
    {
      "key": "useHeadMethod",
      "label": "使用 HEAD 请求（免拉取行内容）",
      "type": "switch",
      "group": "advanced",
      "defaultValue": false,
      "description": "开启后仅拉取响应头，进一步节省带宽；默认 GET + limit=1 兼容性更佳",
      "when": { "key": "keepaliveMode", "equals": "table" }
    },
    {
      "key": "rpcArgsJson",
      "label": "RPC 请求参数（JSON 对象）",
      "type": "textarea",
      "group": "advanced",
      "defaultValue": "{}",
      "placeholder": "{}",
      "description": "无参函数保持 {} 即可；需要入参时请填写合法 JSON 对象",
      "when": { "key": "keepaliveMode", "equals": "rpc" }
    }
  ],
  "actions": [
    {
      "id": "test_keepalive",
      "label": "立即测试保活",
      "variant": "default",
      "placement": "footer"
    },
    {
      "id": "clear_stats",
      "label": "清空统计记录",
      "variant": "destructive",
      "placement": "footer",
      "confirm": "确定清空当前任务的累计保活次数、失败计数与历史统计记录吗？"
    }
  ],
  "statusFields": [
    { "key": "projectState", "label": "项目状态" },
    { "key": "latency", "label": "响应耗时" },
    { "key": "successCount", "label": "累计成功" },
    { "key": "lastKeepalive", "label": "上次保活" }
  ]
}
*/

const STATS_KEY = 'supabase_keepalive_stats_v1';
const PLUGIN_USER_AGENT = 'Agent2API-Supabase-Keepalive/1.0.0';
const OFFICIAL_SUFFIXES = ['.supabase.co', '.supabase.in'];
const MODE_LABELS = {
  table: '读取数据表',
  rpc: '调用 RPC 函数',
  health: '轻量接口探活',
};

function parseJsonSafe(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function formatShortTime(ts) {
  const d = ts ? new Date(ts) : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatLatency(ms) {
  const num = Math.max(0, Math.round(Number(ms) || 0));
  return `${num} ms`;
}

function makeError(message, category) {
  const err = new Error(message);
  if (category) err.category = category;
  return err;
}

function parseSupabaseProject(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) throw new Error('请先填写 Supabase 项目地址或项目 ID');
  if (/\s/.test(trimmed)) throw new Error('项目地址或项目 ID 不能包含空格或换行');

  const dashMatch = /^https?:\/\/(?:app\.)?supabase\.com\/(?:dashboard\/)?project\/([a-z0-9-]+)/i.exec(trimmed);
  if (dashMatch) {
    const ref = dashMatch[1].toLowerCase();
    throw new Error(`你填写的是 Supabase 控制台页面地址，请改填项目 API 地址（https://${ref}.supabase.co）或直接填写项目 ID：${ref}`);
  }

  if (!trimmed.includes('://') && !trimmed.includes('/') && !trimmed.includes('.')) {
    const ref = trimmed.toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(ref)) {
      throw new Error('项目 ID 格式不正确，应为 Supabase 控制台中的字母数字项目标识（Project Ref）');
    }
    const host = `${ref}.supabase.co`;
    return { origin: `https://${host}`, host, projectRef: ref, autoExpanded: true };
  }

  let rest = trimmed;
  if (/^http:\/\//i.test(rest)) throw new Error('出于安全要求，Supabase 项目地址必须使用 https:// 协议');
  if (rest.includes('://')) {
    if (!/^https:\/\//i.test(rest)) throw new Error('项目地址协议不受支持，请使用 https:// 开头的地址');
    rest = rest.slice('https://'.length);
  }

  let cutIdx = rest.length;
  for (const ch of ['/', '?', '#']) {
    const idx = rest.indexOf(ch);
    if (idx !== -1 && idx < cutIdx) cutIdx = idx;
  }
  const authority = rest.slice(0, cutIdx);
  if (!authority) throw new Error('项目地址缺少有效域名');
  if (authority.includes('@')) throw new Error('项目地址不允许包含用户名或密码');

  let host = authority;
  const colonIdx = authority.indexOf(':');
  if (colonIdx !== -1) {
    if (authority.slice(colonIdx + 1) !== '443') {
      throw new Error('Supabase 官方项目仅支持标准 HTTPS（443）端口');
    }
    host = authority.slice(0, colonIdx);
  }

  host = host.toLowerCase();
  if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host) || host.includes('..') || host.startsWith('.') || host.endsWith('.')) {
    throw new Error(`项目域名格式无效：${host || trimmed}`);
  }

  const matchedSuffix = OFFICIAL_SUFFIXES.find((suffix) => host.endsWith(suffix)) || '';
  if (!matchedSuffix) {
    throw new Error(
      `当前域名「${host}」不在本插件允许的 Supabase 官方域名白名单（*.supabase.co / *.supabase.in）内。`
      + '为保障密钥安全，本插件默认仅连接 Supabase 云端官方地址；若使用自托管或自定义反代域名，请先在插件编辑器中调整域名白名单。'
    );
  }

  const subPart = host.slice(0, host.length - matchedSuffix.length);
  if (!subPart || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/.test(subPart)) {
    throw new Error(`请输入包含具体项目 ID 的完整 Supabase 地址（例如 https://your-ref${matchedSuffix}）`);
  }

  return { origin: `https://${host}`, host, projectRef: subPart.split('.')[0], autoExpanded: false };
}

function inspectApiKey(raw) {
  const key = String(raw || '').trim();
  if (!key) throw new Error('请先填写 Supabase API 密钥');
  if (/\s/.test(key)) throw new Error('API 密钥包含空格或换行，请重新完整复制后再试');
  if (key.startsWith('sb_publishable_')) return { key, kind: 'publishable', isJwt: false, label: 'Publishable Key' };
  if (key.startsWith('sb_secret_')) return { key, kind: 'secret', isJwt: false, label: 'Secret Key' };
  if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) {
    return { key, kind: 'jwt', isJwt: true, label: 'JWT Key' };
  }
  return { key, kind: 'opaque', isJwt: false, label: 'API Key' };
}

function validateIdentifier(raw, fieldLabel) {
  const name = String(raw || '').trim();
  if (!name) {
    throw new Error(`请先填写${fieldLabel}`);
  }
  if (!/^[A-Za-z0-9_][A-Za-z0-9_$-]{0,127}$/.test(name)) {
    throw new Error(`${fieldLabel}「${name}」格式无效，仅支持字母、数字、下划线或短横线`);
  }
  return name;
}

function resolveSchemaAndTarget(rawTarget, rawSchema, targetLabel) {
  const targetText = String(rawTarget || '').trim();
  if (!targetText) {
    throw new Error(`请先填写${targetLabel}`);
  }
  let schema = String(rawSchema || '').trim() || 'public';
  let target = targetText;
  if (targetText.includes('.')) {
    const parts = targetText.split('.');
    if (parts.length !== 2) {
      throw new Error(`${targetLabel}格式无效：${targetText}`);
    }
    if (schema === 'public' && parts[0].trim()) {
      schema = parts[0].trim();
    }
    target = parts[1].trim();
  }
  schema = validateIdentifier(schema, '数据库 Schema');
  target = validateIdentifier(target, targetLabel);
  return { schema, target };
}

function buildSelectParam(raw) {
  const text = String(raw || '').trim();
  if (!text || text === '*') return '*';
  if (/[\r\n?#&/;]/.test(text)) {
    throw new Error('查询列名包含非法字符，请填写 * 或以逗号分隔的列名（如 id,created_at）');
  }
  const cols = text.split(',').map((item) => item.trim()).filter(Boolean);
  if (cols.length === 0) return '*';
  return cols.map((col) => (col === '*' ? '*' : encodeURIComponent(col))).join(',');
}

function parseRpcArgs(raw) {
  const text = String(raw || '').trim();
  if (!text) return {};
  const parsed = parseJsonSafe(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('RPC 请求参数必须是合法的 JSON 对象（无参函数请保持 {}）');
  }
  return parsed;
}

function buildSupabaseHeaders(keyInfo, opts) {
  const headers = {
    apikey: keyInfo.key,
    Accept: opts.accept || 'application/json',
    'User-Agent': PLUGIN_USER_AGENT,
    'Cache-Control': 'no-cache',
  };
  if (keyInfo.isJwt) {
    headers.Authorization = `Bearer ${keyInfo.key}`;
  }
  if (opts.prefer) {
    headers.Prefer = opts.prefer;
  }
  if (opts.schema && opts.schema !== 'public') {
    if (opts.isWriteOrRpc) {
      headers['Content-Profile'] = opts.schema;
      headers['Accept-Profile'] = opts.schema;
    } else {
      headers['Accept-Profile'] = opts.schema;
    }
  }
  if (opts.isJsonBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function extractApiErrorDetail(res) {
  const parsed = parseJsonSafe(res.body);
  if (parsed && typeof parsed === 'object') {
    const code = parsed.code ? String(parsed.code) : '';
    const msg = parsed.message || parsed.msg || parsed.error_description || parsed.error || '';
    const hint = parsed.hint ? String(parsed.hint) : '';
    return {
      code,
      text: [msg, hint].filter(Boolean).join('；'),
      rawCombined: `${code} ${msg} ${hint}`.toLowerCase(),
    };
  }
  const snippet = String(res.body || '').replace(/\s+/g, ' ').trim().slice(0, 180);
  return {
    code: '',
    text: snippet,
    rawCombined: snippet.toLowerCase(),
  };
}

function isLikelyPausedResponse(res, detail) {
  if (res.status === 540 || res.status === 503 || res.status === 521 || res.status === 522 || res.status === 523) {
    return true;
  }
  if (detail.code === 'PGRST000' || detail.code === 'PGRST002') {
    return true;
  }
  if (/project\s+is\s+(?:paused|inactive|suspended)|database\s+is\s+paused/i.test(detail.rawCombined)) {
    return true;
  }
  if (res.status >= 500 && /paused|suspended|could\s+not\s+connect\s+to\s+database|connection\s+refused/i.test(detail.rawCombined)) {
    return true;
  }
  return false;
}

function buildFailureError(res, context) {
  const detail = extractApiErrorDetail(res);
  const status = res.status;

  if (isLikelyPausedResponse(res, detail)) {
    return makeError(
      `项目可能已暂停休眠或数据库服务暂不可用（HTTP ${status}）。请前往 Supabase 控制台（https://supabase.com/dashboard）检查项目状态并手动恢复运行。`,
      'paused'
    );
  }
  if (status === 401) {
    const reason = detail.rawCombined.includes('browser')
      ? 'Supabase 网关拒绝了当前 Secret 密钥请求（HTTP 401），请确认密钥未被撤销或禁用。'
      : 'API 密钥无效、已过期或格式不匹配（HTTP 401）。请到 Supabase 控制台「Project Settings → API Keys」核对并重新复制密钥。';
    return makeError(reason, 'auth');
  }
  if (status === 403) {
    if (context.mode === 'table') {
      return makeError(`读取数据表「${context.schema}.${context.target}」被拒绝（HTTP 403），通常是因为表开启了 RLS（行级安全策略）且当前密钥无读取权限。请放行对应只读策略，或改用有权限的密钥。`, 'permission');
    }
    if (context.mode === 'rpc') {
      return makeError(`调用 RPC 函数「${context.schema}.${context.target}」被拒绝（HTTP 403），请确认当前密钥具备执行该函数的权限。`, 'permission');
    }
    return makeError('接口访问被拒绝（HTTP 403），请检查 API 密钥权限，或改用「读取数据表」模式。', 'permission');
  }
  if (status === 404) {
    if (context.mode === 'table') {
      return makeError(`找不到数据表「${context.schema}.${context.target}」（HTTP 404）。请核对表名与 Schema 名称，并确认该 Schema 已在 Supabase API 设置中对外暴露。`, 'not_found');
    }
    if (context.mode === 'rpc') {
      return makeError(`找不到 RPC 函数「${context.schema}.${context.target}」（HTTP 404）。请检查函数名、参数列表以及所在 Schema 是否正确。`, 'not_found');
    }
    return makeError('请求的 Supabase 接口不存在（HTTP 404），请检查项目地址或项目 ID 是否填写正确。', 'not_found');
  }
  if (status === 406) {
    return makeError(`数据库 Schema「${context.schema}」未在 Supabase Data API 中暴露（HTTP 406）。请前往控制台「API Settings → Exposed schemas」添加该 Schema，或改回默认 public。`, 'schema');
  }
  if (status === 400) {
    const suffix = detail.text ? `：${detail.text}` : '';
    return makeError(`请求参数有误（HTTP 400）${suffix}，请检查表名、查询列名或 RPC 参数配置。`, 'bad_request');
  }
  if (status === 429) {
    return makeError('Supabase 请求受限（HTTP 429），请降低执行频率后重试。', 'rate_limit');
  }
  const suffix = detail.text ? `（${detail.text}）` : '';
  return makeError(
    `保活请求失败（HTTP ${status}）${suffix}，请稍后重试或登录 Supabase 控制台确认项目运行状态。`,
    status >= 500 ? 'server' : 'unknown'
  );
}

function wrapNetworkError(rawErr, project) {
  const msg = rawErr && rawErr.message ? String(rawErr.message) : String(rawErr || '网络请求异常');
  const lower = msg.toLowerCase();
  if (lower.includes('白名单')) return new Error(msg);
  if (lower.includes('域名解析失败') || lower.includes('dns') || lower.includes('nxdomain') || lower.includes('lookup')) {
    return makeError(
      `无法解析项目域名「${project.host}」，请核对项目地址或项目 ID 是否拼写正确；若项目长期休眠或已被删除也会导致无法解析，请登录 Supabase 控制台确认。`,
      'network'
    );
  }
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('超时')) {
    return makeError(`连接「${project.host}」超时，请检查当前网络连通性或为本任务配置代理，同时确认项目是否处于暂停状态。`, 'network');
  }
  return makeError(`连接「${project.host}」失败：${msg}。请检查网络或代理设置，并确认 Supabase 项目未被暂停。`, 'network');
}

async function safeRequest(ctx, project, url, init) {
  const started = Date.now();
  try {
    const res = await ctx.http.request(url, init);
    return { res, latencyMs: Math.max(1, Date.now() - started) };
  } catch (err) {
    throw wrapNetworkError(err, project);
  }
}

async function readStats(ctx) {
  const parsed = parseJsonSafe(await ctx.storage.get(STATS_KEY));
  const src = parsed && typeof parsed === 'object' ? parsed : {};
  return {
    successCount: Number(src.successCount) || 0,
    failCount: Number(src.failCount) || 0,
    consecutiveFailures: Number(src.consecutiveFailures) || 0,
    lastSuccessAt: Number(src.lastSuccessAt) || 0,
    lastSuccessText: String(src.lastSuccessText || ''),
    lastFailureAt: Number(src.lastFailureAt) || 0,
    lastFailureMessage: String(src.lastFailureMessage || ''),
    lastLatencyMs: src.lastLatencyMs == null ? null : Number(src.lastLatencyMs),
    lastMode: String(src.lastMode || ''),
  };
}

async function saveStats(ctx, stats) {
  await ctx.storage.set(STATS_KEY, stats);
}

async function runTableKeepalive(ctx, project, keyInfo) {
  const { schema, target: tableName } = resolveSchemaAndTarget(ctx.form.tableName, ctx.form.schema, '数据表名称');
  const selectParam = buildSelectParam(ctx.form.selectColumns);
  const useHead = Boolean(ctx.form.useHeadMethod);
  const method = useHead ? 'HEAD' : 'GET';
  const url = `${project.origin}/rest/v1/${encodeURIComponent(tableName)}?select=${selectParam}&limit=1`;
  const headers = buildSupabaseHeaders(keyInfo, {
    prefer: 'count=none',
    schema,
  });

  ctx.log(`发起数据表保活：${method} ${url}（Schema: ${schema}，密钥类型: ${keyInfo.label}）`);
  const { res, latencyMs } = await safeRequest(ctx, project, url, { method, headers });
  if (!res.ok) {
    throw buildFailureError(res, { mode: 'table', schema, target: tableName });
  }

  let rowNote = '仅响应头';
  if (!useHead) {
    const rows = parseJsonSafe(res.body);
    if (Array.isArray(rows)) {
      rowNote = `返回 ${rows.length} 行`;
      if (rows.length === 0 && (keyInfo.kind === 'publishable' || keyInfo.kind === 'jwt')) {
        ctx.log('提示：查询已成功抵达 PostgreSQL 并返回空数组；如果该表本有数据，说明 RLS 过滤了公开读取，但不影响本次数据库查询保活。');
      }
    } else {
      rowNote = '已返回响应';
    }
  }

  return {
    level: 'success',
    projectState: '正常在线',
    latencyMs,
    modeLabel: MODE_LABELS.table,
    summary: `数据表 ${schema}.${tableName} 保活成功（${method}，${rowNote}，耗时 ${formatLatency(latencyMs)}）`,
  };
}

async function runRpcKeepalive(ctx, project, keyInfo) {
  const { schema, target: rpcName } = resolveSchemaAndTarget(ctx.form.rpcName, ctx.form.schema, 'RPC 函数名称');
  const argsObj = parseRpcArgs(ctx.form.rpcArgsJson);
  const url = `${project.origin}/rest/v1/rpc/${encodeURIComponent(rpcName)}`;
  const headers = buildSupabaseHeaders(keyInfo, {
    schema,
    isWriteOrRpc: true,
    isJsonBody: true,
  });

  ctx.log(`发起 RPC 保活：POST ${url}（Schema: ${schema}，密钥类型: ${keyInfo.label}）`);
  const { res, latencyMs } = await safeRequest(ctx, project, url, {
    method: 'POST',
    headers,
    body: JSON.stringify(argsObj),
  });
  if (!res.ok) {
    throw buildFailureError(res, { mode: 'rpc', schema, target: rpcName });
  }

  return {
    level: 'success',
    projectState: '正常在线',
    latencyMs,
    modeLabel: MODE_LABELS.rpc,
    summary: `RPC 函数 ${schema}.${rpcName} 调用成功（HTTP ${res.status}，耗时 ${formatLatency(latencyMs)}）`,
  };
}

async function runHealthKeepalive(ctx, project, keyInfo) {
  const schema = validateIdentifier(String(ctx.form.schema || '').trim() || 'public', '数据库 Schema');
  const restUrl = `${project.origin}/rest/v1/`;
  const authUrl = `${project.origin}/auth/v1/health`;

  ctx.log(`发起轻量接口探活：GET ${restUrl} 与 GET ${authUrl}（密钥类型: ${keyInfo.label}）`);
  const restCall = await safeRequest(ctx, project, restUrl, {
    method: 'GET',
    headers: buildSupabaseHeaders(keyInfo, {
      accept: 'application/openapi+json, application/json',
      schema,
    }),
  });
  const authCall = await safeRequest(ctx, project, authUrl, {
    method: 'GET',
    headers: buildSupabaseHeaders(keyInfo, {}),
  });

  const restRes = restCall.res;
  const authRes = authCall.res;
  const totalLatencyMs = restCall.latencyMs + authCall.latencyMs;
  const restDetail = extractApiErrorDetail(restRes);
  const authDetail = extractApiErrorDetail(authRes);

  ctx.log(
    `探活响应：/rest/v1/ -> HTTP ${restRes.status}（${restCall.latencyMs}ms），/auth/v1/health -> HTTP ${authRes.status}（${authCall.latencyMs}ms）`
  );

  if (isLikelyPausedResponse(restRes, restDetail)) {
    throw buildFailureError(restRes, { mode: 'health', schema });
  }
  if (isLikelyPausedResponse(authRes, authDetail)) {
    throw buildFailureError(authRes, { mode: 'health', schema });
  }

  if (restRes.ok && authRes.ok) {
    const authJson = parseJsonSafe(authRes.body);
    const versionTag = authJson && authJson.version ? `，Auth ${authJson.version}` : '';
    return {
      level: 'success',
      projectState: '在线 · 轻量探活',
      latencyMs: restCall.latencyMs,
      modeLabel: MODE_LABELS.health,
      summary: `轻量探活成功（REST ${restCall.latencyMs}ms / Auth ${authCall.latencyMs}ms${versionTag}）。提示：免建表探活适合快速检查在线状态，如需最稳妥防止 7 天休眠建议切换为「读取数据表」模式。`,
    };
  }

  const restInvalidKey = restRes.status === 401
    && /invalid\s+api\s+key|no\s+api\s+key|invalid\s+jwt|jwt\s+expired/i.test(restDetail.rawCombined);

  if (authRes.ok && !restInvalidKey && (restRes.status === 401 || restRes.status === 403 || restRes.status === 404)) {
    return {
      level: 'warning',
      projectState: '仅 Auth 在线',
      latencyMs: authCall.latencyMs,
      modeLabel: MODE_LABELS.health,
      summary: `Auth 健康检查正常（HTTP 200，${authCall.latencyMs}ms），但 /rest/v1/ 根文档接口返回 HTTP ${restRes.status}（公开密钥可能被限制读取 Schema 文档）。建议改用「读取数据表」模式以确保稳定触发数据库活跃。`,
    };
  }

  if (restRes.ok && !authRes.ok && authRes.status < 500) {
    return {
      level: 'success',
      projectState: '在线 · REST 正常',
      latencyMs: restCall.latencyMs,
      modeLabel: MODE_LABELS.health,
      summary: `REST 接口探活正常（HTTP ${restRes.status}，${restCall.latencyMs}ms），Auth 健康端点返回 HTTP ${authRes.status}（耗时合计 ${formatLatency(totalLatencyMs)}）。`,
    };
  }

  throw buildFailureError(!restRes.ok ? restRes : authRes, { mode: 'health', schema });
}

async function executeKeepalive(ctx, isScheduled) {
  const project = parseSupabaseProject(ctx.form.projectUrl);
  const keyInfo = inspectApiKey(ctx.form.apiKey);
  const mode = String(ctx.form.keepaliveMode || 'table');
  if (project.autoExpanded) {
    ctx.log(`已将项目 ID 自动补全为：${project.origin}`);
  }

  const stats = await readStats(ctx);
  try {
    let result;
    if (mode === 'rpc') {
      result = await runRpcKeepalive(ctx, project, keyInfo);
    } else if (mode === 'health') {
      result = await runHealthKeepalive(ctx, project, keyInfo);
    } else {
      result = await runTableKeepalive(ctx, project, keyInfo);
    }

    const nowTs = Date.now();
    const nowText = formatShortTime(nowTs);
    const recoveredFromFailures = stats.consecutiveFailures;

    stats.successCount += 1;
    stats.consecutiveFailures = 0;
    stats.lastSuccessAt = nowTs;
    stats.lastSuccessText = nowText;
    stats.lastLatencyMs = result.latencyMs;
    stats.lastMode = mode;
    await saveStats(ctx, stats);

    const recoverNote = recoveredFromFailures > 0 ? `（已从连续 ${recoveredFromFailures} 次失败中恢复）` : '';
    const fullMessage = `${result.summary}${recoverNote}`;
    ctx.log(fullMessage);

    if (isScheduled) {
      const taskName = ctx.task.name || 'Supabase 保活';
      await maybeNotify(
        ctx,
        false,
        `${taskName} · 保活成功`,
        `项目：${project.host}｜方式：${result.modeLabel}｜耗时：${formatLatency(result.latencyMs)}｜累计成功：${stats.successCount} 次`
      );
    }

    return {
      level: result.level,
      message: fullMessage,
      status: {
        projectState: result.projectState,
        latency: formatLatency(result.latencyMs),
        successCount: `${stats.successCount} 次`,
        lastKeepalive: nowText,
      },
    };
  } catch (err) {
    const errMsg = err && err.message ? String(err.message) : String(err);
    const nowTs = Date.now();
    stats.failCount += 1;
    stats.consecutiveFailures += 1;
    stats.lastFailureAt = nowTs;
    stats.lastFailureMessage = errMsg.slice(0, 300);
    stats.lastMode = mode;
    await saveStats(ctx, stats);

    ctx.log(`保活失败（连续第 ${stats.consecutiveFailures} 次）：${errMsg}`);
    if (isScheduled) {
      const taskName = ctx.task.name || 'Supabase 保活';
      const titleSuffix = err && err.category === 'paused' ? '项目疑似已暂停' : '保活失败';
      await maybeNotify(
        ctx,
        true,
        `${taskName} · ${titleSuffix}`,
        `项目：${project.host}｜连续失败：第 ${stats.consecutiveFailures} 次｜详情：${errMsg}`
      );
    }
    throw err;
  }
}

async function maybeNotify(ctx, isError, title, body) {
  const policy = String(ctx.form.notifyPolicy || 'on_error');
  if (policy === 'off') return;
  if (policy === 'on_error' && !isError) return;
  try {
    await ctx.notify.send(title, body);
  } catch (err) {
    ctx.log('通知发送跳过或失败:', err && err.message ? err.message : String(err));
  }
}

export async function onAction(action, ctx) {
  if (action === 'clear_stats') {
    await ctx.storage.delete(STATS_KEY);
    ctx.log('已清空当前任务的保活统计记录');
    return {
      level: 'info',
      message: '已清空累计保活统计与失败记录',
      status: {
        projectState: '待检测',
        latency: '—',
        successCount: '0 次',
        lastKeepalive: '未执行',
      },
    };
  }

  if (action === 'test_keepalive') {
    return await executeKeepalive(ctx, false);
  }

  throw new Error(`未知按钮操作：${action}`);
}

export async function onSchedule(ctx) {
  return await executeKeepalive(ctx, true);
}
