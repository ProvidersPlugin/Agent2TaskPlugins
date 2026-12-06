/* @agent2api-task-plugin
{
  "id": "agent2api-task-ai-status-watch",
  "name": "AI 厂商官方状态监控",
  "version": "1.0.0",
  "description": "定时巡检 OpenAI、Claude、DeepSeek、Google Gemini、OpenRouter、GitHub 等主流 AI 平台官方状态页，出现故障、异常升级或恢复正常时推送精准通知。",
  "defaultCron": "0,10,20,30,40,50 * * * *",
  "defaultTimezone": "Asia/Shanghai",
  "defaultTimeout": 60,
  "permissions": {
    "domains": [
      "status.openai.com",
      "status.claude.com",
      "status.deepseek.com",
      "status.cloud.google.com",
      "status.openrouter.ai",
      "www.githubstatus.com",
      "status.moonshot.cn",
      "status.x.ai",
      "status.mistral.ai",
      "groqstatus.com",
      "status.perplexity.com",
      "status.windsurf.com",
      "status.cohere.com",
      "status.fireworks.ai",
      "status.elevenlabs.io",
      "www.cloudflarestatus.com"
    ],
    "notify": true
  },
  "fields": [
    {
      "key": "services",
      "label": "监控厂商",
      "type": "multiselect",
      "required": true,
      "defaultValue": ["openai", "claude", "deepseek", "google_ai", "openrouter", "github"],
      "options": [
        { "value": "openai", "label": "OpenAI" },
        { "value": "claude", "label": "Anthropic / Claude" },
        { "value": "deepseek", "label": "DeepSeek" },
        { "value": "google_ai", "label": "Google Cloud / Gemini" },
        { "value": "openrouter", "label": "OpenRouter" },
        { "value": "github", "label": "GitHub（含 Copilot）" },
        { "value": "moonshot", "label": "Moonshot / Kimi" },
        { "value": "cursor_xai", "label": "Cursor / xAI" },
        { "value": "mistral", "label": "Mistral AI" },
        { "value": "groq", "label": "Groq" },
        { "value": "perplexity", "label": "Perplexity" },
        { "value": "windsurf", "label": "Windsurf" },
        { "value": "cohere", "label": "Cohere" },
        { "value": "fireworks", "label": "Fireworks AI" },
        { "value": "elevenlabs", "label": "ElevenLabs" },
        { "value": "cloudflare", "label": "Cloudflare" }
      ]
    },
    {
      "key": "notifyPolicy",
      "label": "通知策略",
      "type": "select",
      "defaultValue": "on_change",
      "options": [
        { "value": "on_change", "label": "仅状态变化时通知（防刷屏）" },
        { "value": "on_incident", "label": "发现异常时每次通知" },
        { "value": "always", "label": "每次定时汇总通知" },
        { "value": "off", "label": "不发送系统通知" }
      ]
    },
    {
      "key": "includeMinor",
      "label": "包含轻微降级与计划维护",
      "type": "switch",
      "group": "basic",
      "defaultValue": true,
      "description": "关闭后仅针对部分中断与严重故障触发告警"
    }
  ],
  "actions": [
    { "id": "check_now", "label": "立即巡检一次", "variant": "default", "placement": "footer" },
    {
      "id": "reset_baseline",
      "label": "重置状态基线",
      "variant": "outline",
      "placement": "footer",
      "confirm": "确定清除已记录的各厂商状态基线与活跃事件缓存吗？下次巡检将重新建立基线。"
    }
  ],
  "statusFields": [
    { "key": "overall", "label": "整体状态" },
    { "key": "abnormal", "label": "异常厂商" },
    { "key": "monitoredCount", "label": "已监控数量" },
    { "key": "checkedAt", "label": "上次巡检" }
  ]
}
*/

const STATE_KEY = 'ai_status_watch_state_v1';
const DEFAULT_SERVICES = ['openai', 'claude', 'deepseek', 'google_ai', 'openrouter', 'github'];
const FETCH_CONCURRENCY = 4;

const LEVEL_RANK = { operational: 0, maintenance: 1, minor: 2, major: 3, critical: 4 };
const LEVEL_LABEL = {
  operational: '正常', maintenance: '计划维护', minor: '轻微降级',
  major: '部分中断', critical: '严重故障', unknown: '检测失败',
};

const GCP_AI_PRODUCT_IDS = new Set([
  'Z0FZJAMvEB4j3NbCJs6B', 'deUeOEPYanfJ9w8cpyBJ', 'cxUh24jPxEXgyRlaVhuk', '8KM7S41Ez2YaegyjtDjo',
  'B6UVSigfvNU4EiMDrhP6', 'aoH5tj0EGfgOqQbrsII5', '31MAJAj2bIaPSuXmLUQ1', 'xPVeadqTmAOSwuNMlXDP',
  'zeBmbgdSyHGTvPAiXwVS', 'p5rCvyraXdeC6HFE8XJJ', 'sdXM79fz1FS6ekNpu37K', 'yVW8aiPWipjd3j67XzDL',
  's0huLpuA7LiYVMlVc8lv', 'vNncXxtSVvqyhvSkQ6PJ',
]);

function sp(id, name, domain, apiPath) {
  const pageUrl = `https://${domain}`;
  return { id, name, kind: 'statuspage_v2', url: `${pageUrl}${apiPath || '/api/v2/summary.json'}`, pageUrl };
}

const SERVICES = {
  openai: sp('openai', 'OpenAI', 'status.openai.com'),
  claude: sp('claude', 'Anthropic / Claude', 'status.claude.com'),
  deepseek: { id: 'deepseek', name: 'DeepSeek', kind: 'deepseek_atom', url: 'https://status.deepseek.com/feed.atom?lang=en', pageUrl: 'https://status.deepseek.com' },
  google_ai: { id: 'google_ai', name: 'Google Cloud / Gemini', kind: 'google_cloud_ai', url: 'https://status.cloud.google.com/incidents.json', pageUrl: 'https://status.cloud.google.com' },
  openrouter: { id: 'openrouter', name: 'OpenRouter', kind: 'openrouter_datadog', url: 'https://status.openrouter.ai/config.json', pageUrl: 'https://status.openrouter.ai' },
  github: sp('github', 'GitHub', 'www.githubstatus.com'),
  moonshot: sp('moonshot', 'Moonshot / Kimi', 'status.moonshot.cn'),
  cursor_xai: sp('cursor_xai', 'Cursor / xAI', 'status.x.ai', '/api/compat/summary.json'),
  mistral: sp('mistral', 'Mistral AI', 'status.mistral.ai'),
  groq: sp('groq', 'Groq', 'groqstatus.com'),
  perplexity: sp('perplexity', 'Perplexity', 'status.perplexity.com'),
  windsurf: sp('windsurf', 'Windsurf', 'status.windsurf.com'),
  cohere: sp('cohere', 'Cohere', 'status.cohere.com'),
  fireworks: sp('fireworks', 'Fireworks AI', 'status.fireworks.ai'),
  elevenlabs: sp('elevenlabs', 'ElevenLabs', 'status.elevenlabs.io'),
  cloudflare: {
    id: 'cloudflare', name: 'Cloudflare', kind: 'cloudflare_v2',
    url: 'https://www.cloudflarestatus.com/api/v2/status.json',
    incidentsUrl: 'https://www.cloudflarestatus.com/api/v2/incidents/unresolved.json',
    maintUrl: 'https://www.cloudflarestatus.com/api/v2/scheduled-maintenances/active.json',
    pageUrl: 'https://www.cloudflarestatus.com',
  },
};

function parseJsonSafe(text) {
  try { return JSON.parse(text); } catch { return null; }
}

function shortNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function truncateText(text, maxLen) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  return s.length <= maxLen ? s : `${s.slice(0, Math.max(0, maxLen - 1))}…`;
}

function levelRank(level) {
  return Object.prototype.hasOwnProperty.call(LEVEL_RANK, level) ? LEVEL_RANK[level] : 0;
}

function maxLevel(a, b) {
  return levelRank(b) > levelRank(a) ? b : a;
}

function mapStatusLevel(raw, fallback) {
  const v = String(raw || '').trim().toLowerCase();
  if (!v || v === 'none' || v === 'operational') return 'operational';
  if (v === 'critical' || v === 'major_outage' || v === 'full_outage' || v === 'outage') return 'critical';
  if (v === 'major' || v === 'partial_outage') return 'major';
  if (v === 'minor' || v === 'degraded' || v === 'degraded_performance') return 'minor';
  if (v === 'maintenance' || v === 'under_maintenance') return 'maintenance';
  return fallback || 'operational';
}

function decodeXmlEntities(raw) {
  return String(raw || '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#xA;|&#10;/gi, '\n')
    .replace(/&#xD;|&#13;/gi, '')
    .replace(/&amp;/g, '&');
}

function dedupeStrings(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const s = String(item || '').trim();
    if (!s || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

function resolveSelectedServices(rawValue) {
  const list = rawValue === undefined || rawValue === null
    ? DEFAULT_SERVICES
    : Array.isArray(rawValue)
      ? rawValue
      : typeof rawValue === 'string'
        ? rawValue.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
  const seen = new Set();
  const out = [];
  for (const id of list) {
    const key = String(id || '').trim();
    if (!key || seen.has(key) || !SERVICES[key]) continue;
    seen.add(key);
    out.push(SERVICES[key]);
  }
  if (out.length === 0) throw new Error('请至少选择一个要监控的 AI 厂商');
  return out;
}

async function fetchJsonChecked(ctx, url) {
  const res = await ctx.http.get(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = parseJsonSafe(res.body);
  if (!data || typeof data !== 'object') throw new Error('响应不是有效的 JSON');
  return data;
}

function parseStatuspagePayload(service, data) {
  const pageUrl = (data.page && typeof data.page.url === 'string' && data.page.url.trim())
    ? data.page.url.trim().replace(/\/+$/, '')
    : service.pageUrl;
  const indicator = mapStatusLevel(data.status && data.status.indicator, 'operational');
  const rawDescription = String((data.status && data.status.description) || '').trim();

  let level = indicator;
  const degraded = [];
  if (Array.isArray(data.components)) {
    for (const comp of data.components) {
      if (!comp || comp.group === true) continue;
      const cLevel = mapStatusLevel(comp.status, 'minor');
      if (levelRank(cLevel) > 0) {
        level = maxLevel(level, cLevel);
        if (comp.name) degraded.push(String(comp.name).trim());
      }
    }
  }

  const incidents = [];
  if (Array.isArray(data.incidents)) {
    for (const inc of data.incidents) {
      if (!inc) continue;
      const st = String(inc.status || '').toLowerCase();
      if (inc.resolved_at || st === 'resolved' || st === 'postmortem' || st === 'completed') continue;
      let imp = mapStatusLevel(inc.impact, 'operational');
      if (imp === 'operational') imp = levelRank(indicator) > 0 ? indicator : 'minor';
      level = maxLevel(level, imp);
      const url = (typeof inc.shortlink === 'string' && inc.shortlink.trim()) ? inc.shortlink.trim() : pageUrl;
      incidents.push({
        id: String(inc.id || inc.name || 'incident'),
        title: truncateText(inc.name || '服务异常', 140),
        status: st || 'investigating',
        impact: imp,
        url,
      });
    }
  }

  if (Array.isArray(data.scheduled_maintenances)) {
    for (const m of data.scheduled_maintenances) {
      if (!m) continue;
      const st = String(m.status || '').toLowerCase();
      // 仅纳入正在进行的维护，忽略尚未开始或陈旧的计划预告
      if (st !== 'in_progress' && st !== 'verifying') continue;
      level = maxLevel(level, 'maintenance');
      const url = (typeof m.shortlink === 'string' && m.shortlink.trim()) ? m.shortlink.trim() : pageUrl;
      incidents.push({
        id: String(m.id || m.name || 'maintenance'),
        title: truncateText(m.name || '计划维护中', 140),
        status: st,
        impact: 'maintenance',
        url,
      });
    }
  }

  return { rawLevel: level, rawDescription, pageUrl, components: dedupeStrings(degraded), incidents };
}

async function checkCloudflareV2(ctx, service) {
  const statusData = await fetchJsonChecked(ctx, service.url);
  const incData = await fetchJsonChecked(ctx, service.incidentsUrl);
  const combined = {
    page: statusData.page || incData.page,
    status: statusData.status,
    incidents: Array.isArray(incData.incidents) ? incData.incidents : [],
    components: [],
    scheduled_maintenances: [],
  };
  for (const inc of combined.incidents) {
    if (inc && Array.isArray(inc.components)) combined.components.push(...inc.components);
  }
  if (mapStatusLevel(statusData.status && statusData.status.indicator, 'operational') === 'maintenance') {
    try {
      const maintData = await fetchJsonChecked(ctx, service.maintUrl);
      if (Array.isArray(maintData.scheduled_maintenances)) {
        combined.scheduled_maintenances = maintData.scheduled_maintenances;
      }
    } catch (err) {
      ctx.log('Cloudflare 维护列表读取失败（忽略）:', err && err.message ? err.message : String(err));
    }
  }
  return parseStatuspagePayload(service, combined);
}

function collectDatadogComponents(nodes, degraded, currentLevel) {
  let level = currentLevel;
  if (!Array.isArray(nodes)) return level;
  for (const node of nodes) {
    if (!node) continue;
    if (Array.isArray(node.components) && node.components.length > 0) {
      level = collectDatadogComponents(node.components, degraded, level);
    }
    if (node.status) {
      const cLevel = mapStatusLevel(node.status, 'minor');
      if (levelRank(cLevel) > 0) {
        level = maxLevel(level, cLevel);
        if (node.name) degraded.push(String(node.name).trim());
      }
    }
  }
  return level;
}

async function checkOpenRouter(ctx, service) {
  const data = await fetchJsonChecked(ctx, service.url);
  const degraded = [];
  let level = collectDatadogComponents(data.components, degraded, 'operational');
  const incidents = [];

  for (const inc of Array.isArray(data.incidents) ? data.incidents : []) {
    if (!inc) continue;
    const st = String(inc.currentStatus || '').toLowerCase();
    if (inc.resolved === true || st === 'resolved' || st === 'completed') continue;

    let imp = 'minor';
    const latestAffected = Array.isArray(inc.timeline) && inc.timeline[0] && Array.isArray(inc.timeline[0].componentsAffected)
      ? inc.timeline[0].componentsAffected
      : [];
    const affected = [...(Array.isArray(inc.componentsAffected) ? inc.componentsAffected : []), ...latestAffected];
    for (const comp of affected) {
      if (comp && comp.status) {
        const cLevel = mapStatusLevel(comp.status, 'minor');
        if (levelRank(cLevel) > 0) imp = maxLevel(imp, cLevel);
      }
      if (comp && comp.name) degraded.push(String(comp.name).trim());
    }
    level = maxLevel(level, imp);
    incidents.push({
      id: String(inc.id || inc.title || 'incident'),
      title: truncateText(inc.title || '服务异常', 140),
      status: st || 'investigating',
      impact: imp,
      url: service.pageUrl,
    });
  }

  for (const m of Array.isArray(data.maintenances) ? data.maintenances : []) {
    if (!m || String(m.currentStatus || '').toLowerCase() !== 'in_progress') continue;
    level = maxLevel(level, 'maintenance');
    incidents.push({
      id: String(m.id || m.title || 'maintenance'),
      title: truncateText(m.title || '计划维护中', 140),
      status: 'in_progress',
      impact: 'maintenance',
      url: service.pageUrl,
    });
  }

  return {
    rawLevel: level,
    rawDescription: level === 'operational' ? 'All Systems Operational' : '',
    pageUrl: service.pageUrl,
    components: dedupeStrings(degraded),
    incidents,
  };
}

function isGcpAiProduct(prod) {
  if (!prod || typeof prod !== 'object') return false;
  if (prod.id && GCP_AI_PRODUCT_IDS.has(String(prod.id))) return true;
  return /gemini|vertex|agent platform|ai platform|imagen|veo|generative/i.test(`${prod.title || ''} ${prod.current_title || ''}`);
}

async function checkGoogleCloudAi(ctx, service) {
  const data = await fetchJsonChecked(ctx, service.url);
  if (!Array.isArray(data)) throw new Error('Google Cloud 状态事件列表格式无效');

  let level = 'operational';
  const degraded = [];
  const incidents = [];
  for (const inc of data) {
    if (!inc || inc.end) continue;
    const matched = (Array.isArray(inc.affected_products) ? inc.affected_products : []).filter(isGcpAiProduct);
    if (matched.length === 0) continue;

    const statusImpact = String(inc.status_impact || '').toUpperCase();
    const severity = String(inc.severity || '').toLowerCase();
    const imp = (statusImpact === 'SERVICE_OUTAGE' && severity === 'high')
      ? 'critical'
      : (statusImpact === 'SERVICE_OUTAGE' || statusImpact === 'SERVICE_DISRUPTION' || severity === 'high' || severity === 'medium')
        ? 'major'
        : 'minor';
    level = maxLevel(level, imp);
    for (const p of matched) {
      const name = String(p.title || p.current_title || '').trim();
      if (name) degraded.push(name);
    }
    const relUri = String(inc.uri || '').replace(/^\/+/, '');
    incidents.push({
      id: String(inc.id || inc.number || relUri || 'gcp-incident'),
      title: truncateText(inc.external_desc || 'Google Cloud AI 服务异常', 140),
      status: statusImpact || 'active',
      impact: imp,
      url: relUri ? `${service.pageUrl}/${relUri}` : service.pageUrl,
    });
  }

  return {
    rawLevel: level,
    rawDescription: level === 'operational' ? 'Gemini / Vertex AI 正常' : '',
    pageUrl: service.pageUrl,
    components: dedupeStrings(degraded),
    incidents,
  };
}

function extractXmlTag(block, tagName) {
  const m = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i').exec(block);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

async function checkDeepSeekAtom(ctx, service) {
  const res = await ctx.http.get(service.url, { headers: { Accept: 'application/atom+xml, application/xml, text/xml' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = String(res.body || '');
  if (!xml.includes('<feed')) throw new Error('响应不是有效的 Atom 状态订阅');

  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) || [];
  let level = 'operational';
  const degraded = [];
  const incidents = [];

  for (let i = 0; i < Math.min(entries.length, 15); i += 1) {
    const entry = entries[i];
    const id = extractXmlTag(entry, 'id') || `deepseek-${i}`;
    const title = extractXmlTag(entry, 'title') || 'DeepSeek 服务事件';
    const linkMatch = /<link[^>]+href="([^"]+)"/i.exec(entry);
    const url = linkMatch ? decodeXmlEntities(linkMatch[1]).trim() : service.pageUrl;
    const summaryHtml = extractXmlTag(entry, 'summary');
    const summaryPlain = summaryHtml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

    const tagStatus = /<(?:strong|b)>(?:Status|状态)\s*[:：]?<\/(?:strong|b)>\s*([^<]+)/i.exec(summaryHtml);
    let rawStatus = tagStatus ? tagStatus[1].trim() : '';
    if (!rawStatus) {
      const plainStatus = /(?:Status|状态)\s*[:：]\s*([^\n]+)/i.exec(summaryPlain);
      if (plainStatus) {
        rawStatus = plainStatus[1].split(/\s{2,}|Affected components|受影响组件|本次问题|The incident/i)[0].trim();
      }
    }

    if (
      /^(resolved|completed|canceled|cancelled|scheduled|已恢复|已解决|已完成|已取消|计划中)/i.test(rawStatus) ||
      (!rawStatus && /本次问题已解决|service has been restored|has been resolved/i.test(summaryPlain))
    ) {
      continue;
    }

    const imp = /^(in[\s_]?progress|ongoing|maintenance|维护中|进行中)/i.test(rawStatus)
      ? 'maintenance'
      : /full outage|全面中断|服务不可用|is not available|major outage/i.test(title)
        ? 'critical'
        : /partial|outage|中断|unavailable/i.test(title)
          ? 'major'
          : 'minor';

    const compMatch = /<(?:strong|b)>(?:Affected components|受影响组件)\s*[:：]?<\/(?:strong|b)>\s*([^<]+)/i.exec(summaryHtml);
    if (compMatch && compMatch[1]) {
      for (const p of compMatch[1].split(/[,，]/)) {
        const cleaned = p.trim();
        if (cleaned) degraded.push(cleaned);
      }
    }

    level = maxLevel(level, imp);
    incidents.push({ id, title: truncateText(title, 140), status: rawStatus || 'investigating', impact: imp, url });
  }

  return {
    rawLevel: level,
    rawDescription: level === 'operational' ? 'All Systems Operational' : '',
    pageUrl: service.pageUrl,
    components: dedupeStrings(degraded),
    incidents,
  };
}

async function inspectService(ctx, service, includeMinor) {
  try {
    let raw;
    if (service.kind === 'cloudflare_v2') raw = await checkCloudflareV2(ctx, service);
    else if (service.kind === 'openrouter_datadog') raw = await checkOpenRouter(ctx, service);
    else if (service.kind === 'google_cloud_ai') raw = await checkGoogleCloudAi(ctx, service);
    else if (service.kind === 'deepseek_atom') raw = await checkDeepSeekAtom(ctx, service);
    else raw = parseStatuspagePayload(service, await fetchJsonChecked(ctx, service.url));

    const minRank = includeMinor ? 1 : 3;
    return {
      ok: true,
      id: service.id,
      name: service.name,
      pageUrl: raw.pageUrl || service.pageUrl,
      rawLevel: raw.rawLevel,
      effectiveLevel: levelRank(raw.rawLevel) >= minRank ? raw.rawLevel : 'operational',
      rawDescription: raw.rawDescription || '',
      components: raw.components || [],
      incidents: raw.incidents.filter((inc) => levelRank(inc.impact) >= minRank),
    };
  } catch (err) {
    return {
      ok: false,
      id: service.id,
      name: service.name,
      pageUrl: service.pageUrl,
      rawLevel: 'unknown',
      effectiveLevel: 'unknown',
      error: truncateText(err && err.message ? err.message : String(err), 120),
      components: [],
      incidents: [],
    };
  }
}

async function runWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function next() {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  }
  const runners = [];
  for (let i = 0; i < Math.min(concurrency, items.length); i += 1) runners.push(next());
  await Promise.all(runners);
  return results;
}

async function loadState(ctx) {
  const raw = await ctx.storage.get(STATE_KEY);
  const parsed = raw ? parseJsonSafe(raw) : null;
  if (!parsed || typeof parsed !== 'object' || !parsed.services || typeof parsed.services !== 'object') {
    return { version: 1, services: {} };
  }
  return parsed;
}

function evaluateChange(prevEntry, currResult) {
  const currRank = levelRank(currResult.effectiveLevel);
  const currIds = currResult.incidents.map((inc) => inc.id).sort();
  if (!prevEntry) {
    return currRank > 0 ? { kind: 'outage', label: '首次巡检发现异常', prevLevel: 'operational' } : null;
  }
  const prevLevel = prevEntry.level || 'operational';
  const prevRank = levelRank(prevLevel);
  const prevIdSet = new Set(Array.isArray(prevEntry.incidentIds) ? prevEntry.incidentIds : []);

  if (prevRank === 0 && currRank > 0) return { kind: 'outage', label: '出现异常', prevLevel };
  if (prevRank > 0 && currRank === 0) return { kind: 'recovered', label: '已恢复正常', prevLevel };
  if (prevRank > 0 && currRank > prevRank) return { kind: 'escalated', label: '异常升级', prevLevel };
  if (prevRank > 0 && currRank > 0 && currIds.some((id) => !prevIdSet.has(id))) {
    return { kind: 'new_incident', label: '新增故障事件', prevLevel };
  }
  return null;
}

function formatServiceDetailLine(result, change) {
  const currLabel = LEVEL_LABEL[result.effectiveLevel] || result.effectiveLevel;
  const header = change
    ? `• ${result.name}：${change.label}（${LEVEL_LABEL[change.prevLevel] || change.prevLevel} → ${currLabel}）`
    : `• ${result.name}：${currLabel}`;
  const lines = [header];
  if (result.incidents.length > 0) {
    for (const inc of result.incidents.slice(0, 2)) {
      lines.push(`  事件：${inc.title}`);
      if (inc.url && inc.url !== result.pageUrl) lines.push(`  链接：${inc.url}`);
    }
    if (result.incidents.length > 2) lines.push(`  另有 ${result.incidents.length - 2} 条活跃事件`);
  } else if (result.effectiveLevel !== 'operational') {
    if (result.components.length > 0) lines.push(`  受影响组件：${result.components.slice(0, 4).join('、')}`);
    else if (result.rawDescription) lines.push(`  状态描述：${result.rawDescription}`);
  }
  lines.push(`  状态页：${result.pageUrl}`);
  return lines.join('\n');
}

function buildStatusSummary(results, checkedAt) {
  const abnormal = [];
  const failed = [];
  let okHealthy = 0;
  let highestLevel = 'operational';

  for (const r of results) {
    if (!r.ok) failed.push(r);
    else if (levelRank(r.effectiveLevel) > 0) {
      abnormal.push(r);
      highestLevel = maxLevel(highestLevel, r.effectiveLevel);
    } else okHealthy += 1;
  }

  const overall = abnormal.length > 0
    ? `${LEVEL_LABEL[highestLevel]}（${abnormal.length} 家）`
    : failed.length === results.length
      ? '全部检测失败'
      : failed.length > 0
        ? `正常（${failed.length} 家超时/失败）`
        : '全部正常';

  const abnormalText = abnormal.length > 0
    ? truncateText(abnormal.map((r) => `${r.name}（${LEVEL_LABEL[r.effectiveLevel]}）`).join('、'), 115)
    : failed.length > 0
      ? truncateText(`检测失败：${failed.map((r) => r.name).join('、')}`, 115)
      : '无';

  const countParts = [`正常 ${okHealthy}`];
  if (abnormal.length > 0) countParts.push(`异常 ${abnormal.length}`);
  if (failed.length > 0) countParts.push(`失败 ${failed.length}`);

  return {
    abnormal,
    failed,
    okHealthy,
    highestLevel,
    statusFields: {
      overall: truncateText(overall, 115),
      abnormal: abnormalText,
      monitoredCount: `${results.length} 家（${countParts.join(' · ')}）`,
      checkedAt,
    },
  };
}

async function sendNotificationSafe(ctx, title, body) {
  try {
    await ctx.notify.send(truncateText(title, 118), String(body || '').slice(0, 1950));
  } catch (err) {
    ctx.log('系统通知发送跳过或失败:', err && err.message ? err.message : String(err));
  }
}

async function dispatchNotifications(ctx, policy, taskName, checkedAt, summary, changes) {
  if (policy === 'off') return;
  if (policy === 'on_change') {
    if (changes.length === 0) return;
    const outageCount = changes.filter((c) => c.change.kind !== 'recovered').length;
    const recoveredCount = changes.filter((c) => c.change.kind === 'recovered').length;
    const title = outageCount > 0 && recoveredCount > 0
      ? `${taskName} · ${outageCount} 家异常 / ${recoveredCount} 家恢复`
      : outageCount > 0
        ? `${taskName} · ${outageCount} 家状态异常`
        : `${taskName} · ${recoveredCount} 家已恢复正常`;
    const body = changes.map((c) => formatServiceDetailLine(c.result, c.change)).join('\n\n');
    await sendNotificationSafe(ctx, title, body);
  } else if (policy === 'on_incident') {
    const recovered = changes.filter((c) => c.change.kind === 'recovered');
    if (summary.abnormal.length === 0 && recovered.length === 0) return;
    const title = summary.abnormal.length > 0
      ? `${taskName} · 发现 ${summary.abnormal.length} 家异常`
      : `${taskName} · 异常已全部恢复`;
    const blocks = [
      ...summary.abnormal.map((r) => formatServiceDetailLine(r, null)),
      ...recovered.map((c) => formatServiceDetailLine(c.result, c.change)),
    ];
    await sendNotificationSafe(ctx, title, blocks.join('\n\n'));
  } else if (policy === 'always') {
    const title = `${taskName} · ${summary.statusFields.overall}`;
    const parts = [`巡检时间：${checkedAt}`, `统计：${summary.statusFields.monitoredCount}`];
    if (summary.abnormal.length > 0) parts.push('', ...summary.abnormal.map((r) => formatServiceDetailLine(r, null)));
    if (summary.failed.length > 0) {
      parts.push('', `检测失败：${summary.failed.map((r) => `${r.name}（${r.error}）`).join('、')}`);
    }
    await sendNotificationSafe(ctx, title, parts.join('\n'));
  }
}

async function runCheck(ctx, allowNotify) {
  const selected = resolveSelectedServices(ctx.form.services);
  const includeMinor = ctx.form.includeMinor === undefined ? true : Boolean(ctx.form.includeMinor);
  const policy = String(ctx.form.notifyPolicy || 'on_change');
  const taskName = ctx.task.name || 'AI 厂商状态监控';
  const checkedAt = shortNow();

  ctx.log(`开始巡检 ${selected.length} 家 AI 厂商（包含轻微降级/维护=${includeMinor}）`);

  const prevState = await loadState(ctx);
  const hadBaseline = Object.keys(prevState.services).length > 0;
  const results = await runWithConcurrency(selected, FETCH_CONCURRENCY, (svc) => inspectService(ctx, svc, includeMinor));

  const nextServices = { ...prevState.services };
  const changes = [];
  const nowMs = Date.now();

  for (const r of results) {
    if (!r.ok) {
      ctx.log(`[失败] ${r.name}: ${r.error}`);
      continue;
    }
    const rawTag = r.rawLevel !== r.effectiveLevel ? `（原始：${LEVEL_LABEL[r.rawLevel]}，已按开关忽略）` : '';
    const incHint = r.incidents.length > 0 ? ` | 活跃事件: ${r.incidents.map((i) => i.title).join('; ')}` : '';
    ctx.log(`[${LEVEL_LABEL[r.effectiveLevel]}] ${r.name}${rawTag}${incHint}`);

    const change = evaluateChange(prevState.services[r.id], r);
    if (change) changes.push({ result: r, change });
    nextServices[r.id] = {
      level: r.effectiveLevel,
      incidentIds: r.incidents.map((i) => i.id).sort(),
      updatedAt: nowMs,
    };
  }

  await ctx.storage.set(STATE_KEY, { version: 1, updatedAt: nowMs, services: nextServices });
  const summary = buildStatusSummary(results, checkedAt);

  if (allowNotify) {
    await dispatchNotifications(ctx, policy, taskName, checkedAt, summary, changes);
  }

  const msgParts = [];
  if (summary.abnormal.length > 0) {
    msgParts.push(`发现 ${summary.abnormal.length} 家异常：${summary.abnormal.map((r) => `${r.name}（${LEVEL_LABEL[r.effectiveLevel]}）`).join('、')}`);
  } else if (summary.failed.length === results.length) {
    msgParts.push('全部厂商状态页请求失败，请检查网络连接或任务代理配置');
  } else {
    msgParts.push(hadBaseline ? `巡检完成，${summary.okHealthy} 家正常` : `首次巡检基线已建立，${summary.okHealthy} 家正常`);
  }
  if (changes.length > 0) msgParts.push(`本次变动 ${changes.length} 项`);
  if (summary.failed.length > 0 && summary.failed.length < results.length) {
    msgParts.push(`${summary.failed.length} 家请求失败（${summary.failed.map((r) => r.name).join('、')}）`);
  }

  const level = summary.failed.length === results.length
    ? 'error'
    : (summary.abnormal.length > 0 || summary.failed.length > 0) ? 'warning' : 'success';

  return { level, message: truncateText(msgParts.join('；'), 980), status: summary.statusFields };
}

export async function onAction(action, ctx) {
  if (action === 'reset_baseline') {
    await ctx.storage.delete(STATE_KEY);
    ctx.log('已清空各厂商状态基线与活跃事件缓存');
    return {
      level: 'info',
      message: '已重置状态基线，下次巡检将重新建立各厂商状态快照',
      status: { overall: '待巡检', abnormal: '无', checkedAt: `已重置 · ${shortNow()}` },
    };
  }
  if (action === 'check_now') return await runCheck(ctx, false);
  throw new Error(`未知操作：${action}`);
}

export async function onSchedule(ctx) {
  return await runCheck(ctx, true);
}
