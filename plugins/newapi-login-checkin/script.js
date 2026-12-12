/* @agent2api-task-plugin
{
  "id": "agent2api-task-newapi-login-checkin",
  "name": "New API 登录保活与签到",
  "version": "1.0.2",
  "description": "面向 New API / One API 类站点，支持退出重登领每日额度、自动兼容多路径签到、加密保存账号密码，并在每次运行后核对余额变化。",
  "defaultCron": "0 9 * * *",
  "defaultTimezone": "Asia/Shanghai",
  "defaultTimeout": 60,
  "permissions": {
    "domains": ["*"],
    "notify": true
  },
  "fields": [
    {
      "key": "baseUrl",
      "label": "站点网址",
      "type": "text",
      "required": true,
      "placeholder": "https://example.com",
      "description": "填写站点根地址，不要包含 /api 路径"
    },
    {
      "key": "authType",
      "label": "认证方式",
      "type": "segmented",
      "defaultValue": "password",
      "description": "开启 Turnstile 人机验证或仅支持第三方 OAuth 登录的站点，请选择「访问令牌」或「浏览器 Cookie」",
      "options": [
        { "value": "password", "label": "账号密码" },
        { "value": "token", "label": "访问令牌" },
        { "value": "cookie", "label": "浏览器 Cookie" }
      ]
    },
    {
      "key": "username",
      "label": "登录账号",
      "type": "text",
      "required": true,
      "placeholder": "用户名或邮箱",
      "when": { "key": "authType", "equals": "password" }
    },
    {
      "key": "password",
      "label": "登录密码",
      "type": "password",
      "required": true,
      "secret": true,
      "placeholder": "密码将自动加密保存",
      "when": { "key": "authType", "equals": "password" }
    },
    {
      "key": "accessToken",
      "label": "系统访问令牌",
      "type": "password",
      "required": true,
      "secret": true,
      "placeholder": "在站点「个人设置 → 系统访问令牌」中生成，将加密保存",
      "description": "无需登录且长期有效；若少数站点签到接口不支持令牌认证，请改用「浏览器 Cookie」",
      "when": { "key": "authType", "equals": "token" }
    },
    {
      "key": "userId",
      "label": "用户 ID",
      "type": "text",
      "required": true,
      "placeholder": "在站点「个人设置」中查看的数字 ID",
      "description": "将作为 New-Api-User 请求头发送",
      "when": { "key": "authType", "equals": "token" }
    },
    {
      "key": "cookie",
      "label": "浏览器 Cookie",
      "type": "password",
      "required": true,
      "secret": true,
      "placeholder": "在浏览器登录后，从开发者工具复制完整 Cookie（将加密保存）",
      "description": "适合开启 Turnstile 或仅支持 OAuth 登录的站点，插件会自动保存站点刷新的会话 Cookie",
      "when": { "key": "authType", "equals": "cookie" }
    },
    {
      "key": "cookieUserId",
      "label": "用户 ID（选填）",
      "type": "text",
      "required": false,
      "placeholder": "留空将自动探测，部分站点需手动填写数字 ID",
      "description": "部分站点请求需要携带 New-Api-User 请求头，自动探测失败时可在此补充",
      "when": { "key": "authType", "equals": "cookie" }
    },
    {
      "key": "mode",
      "label": "定时执行模式",
      "type": "segmented",
      "defaultValue": "login_and_checkin",
      "description": "「自动签到」会先尝试签到接口，无签到接口时自动退出重登；仅靠退出重登领额度的站点可直接选「退出重登」",
      "options": [
        { "value": "login_and_checkin", "label": "自动签到" },
        { "value": "relogin_daily", "label": "退出重登" },
        { "value": "login_keepalive", "label": "仅保活" }
      ]
    },
    {
      "key": "notifyPolicy",
      "label": "系统通知策略",
      "type": "select",
      "defaultValue": "on_error",
      "options": [
        { "value": "on_error", "label": "仅执行失败时通知" },
        { "value": "always", "label": "每次定时执行都通知" },
        { "value": "off", "label": "不发送系统通知" }
      ]
    },
    {
      "key": "forceRelogin",
      "label": "每次定时都退出并重新登录",
      "type": "switch",
      "group": "advanced",
      "defaultValue": false,
      "description": "在「自动签到」或「仅保活」模式下强制每次先退出旧会话再重新登录；选择「退出重登」模式时默认已生效"
    },
    {
      "key": "loginPath",
      "label": "登录接口路径",
      "type": "text",
      "group": "advanced",
      "defaultValue": "/api/user/login?turnstile=",
      "placeholder": "/api/user/login?turnstile="
    },
    {
      "key": "logoutPath",
      "label": "退出接口路径",
      "type": "text",
      "group": "advanced",
      "defaultValue": "/api/user/logout",
      "placeholder": "/api/user/logout"
    },
    {
      "key": "selfPath",
      "label": "用户信息接口路径",
      "type": "text",
      "group": "advanced",
      "defaultValue": "/api/user/self",
      "placeholder": "/api/user/self"
    },
    {
      "key": "checkinPath",
      "label": "签到接口路径",
      "type": "text",
      "group": "advanced",
      "defaultValue": "/api/user/checkin",
      "placeholder": "/api/user/checkin",
      "description": "保持默认时若返回 404，会自动尝试常见备用签到接口，均不可用时改走退出重登",
      "when": { "key": "mode", "equals": "login_and_checkin" }
    },
    {
      "key": "quotaPerUnit",
      "label": "额度换算比例",
      "type": "number",
      "group": "advanced",
      "defaultValue": 500000,
      "min": 1,
      "max": 100000000,
      "unit": "额度 = $1",
      "description": "New API 默认 500000 额度等于 $1，如站点倍率不同可在此调整"
    }
  ],
  "actions": [
    { "id": "test_login", "label": "立即登录验证", "variant": "default", "placement": "footer" },
    { "id": "check_status", "label": "查询余额与状态", "variant": "outline", "placement": "footer" },
    { "id": "run_checkin", "label": "立即签到一次", "variant": "outline", "placement": "footer" },
    {
      "id": "clear_session",
      "label": "清除登录态",
      "variant": "destructive",
      "placement": "footer",
      "confirm": "确定退出并清除当前任务缓存的会话吗？"
    }
  ],
  "statusFields": [
    { "key": "account", "label": "账号状态" },
    { "key": "quota", "label": "剩余额度" },
    { "key": "lastResult", "label": "最近结果" }
  ]
}
*/

const SESSION_KEY = 'newapi_session_v1';
const DEFAULT_LOGIN_PATH = '/api/user/login?turnstile=';
const DEFAULT_LOGOUT_PATH = '/api/user/logout';
const DEFAULT_SELF_PATH = '/api/user/self';
const DEFAULT_CHECKIN_PATH = '/api/user/checkin';
const FALLBACK_CHECKIN_PATHS = ['/api/user/checkin', '/api/user/sign_in', '/api/user/check_in'];
const BALANCE_RECHECK_DELAY_MS = 1500;

function normalizeBaseUrl(raw) {
  const trimmed = String(raw || '').trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('请先填写站点网址');
  if (!/^https?:\/\/[^/\s]+/i.test(trimmed)) {
    throw new Error('站点网址格式不正确，请以 https:// 或 http:// 开头');
  }
  return trimmed;
}

function joinUrl(baseUrl, pathPart) {
  const path = String(pathPart || '').trim();
  if (!path) return baseUrl;
  if (/^https?:\/\//i.test(path)) return path;
  return path.startsWith('/') ? `${baseUrl}${path}` : `${baseUrl}/${path}`;
}

function parseCookieHeader(cookieHeader) {
  const map = new Map();
  for (const part of String(cookieHeader || '').split(';')) {
    const trimmed = part.trim();
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (name && val) map.set(name, val);
  }
  return map;
}

function serializeCookieMap(map) {
  return Array.from(map.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
}

function applySetCookies(baseCookie, response) {
  const list = Array.isArray(response.setCookies) && response.setCookies.length > 0
    ? response.setCookies
    : (response.headers && response.headers['set-cookie']
      ? [String(response.headers['set-cookie'])]
      : []);

  const map = parseCookieHeader(baseCookie);
  let changed = false;

  for (const rawLine of list) {
    const segments = String(rawLine || '').split(';');
    const firstPart = (segments[0] || '').trim();
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = firstPart.slice(0, eqIdx).trim();
    const val = firstPart.slice(eqIdx + 1).trim();
    if (!name) continue;

    const attrs = segments.slice(1).map((s) => s.trim().toLowerCase());
    const expired = attrs.some((a) => a === 'max-age=0' || a.startsWith('max-age=-'));
    if (!val || expired) {
      if (map.delete(name)) changed = true;
      continue;
    }
    if (map.get(name) !== val) {
      map.set(name, val);
      changed = true;
    }
  }

  return { cookie: serializeCookieMap(map), changed };
}

function extractCookies(response) {
  return applySetCookies('', response).cookie;
}

function parseJsonSafe(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function looksLikeHtml(text) {
  const trimmed = String(text || '').trimStart();
  return trimmed.startsWith('<');
}

function readQuotaNumber(user) {
  if (!user || user.quota === undefined || user.quota === null) return null;
  const num = Number(user.quota);
  return Number.isFinite(num) ? num : null;
}

function formatQuota(rawQuota, quotaPerUnit) {
  const num = Number(rawQuota);
  if (!Number.isFinite(num)) return '—';
  const unit = Number(quotaPerUnit) > 0 ? Number(quotaPerUnit) : 500000;
  return `$${(num / unit).toFixed(2)}`;
}

function formatQuotaDelta(beforeQuota, afterQuota, quotaPerUnit) {
  if (beforeQuota === null || afterQuota === null) {
    return { hasDelta: false, rawDelta: 0, increased: false, label: '', compact: '' };
  }
  const unit = Number(quotaPerUnit) > 0 ? Number(quotaPerUnit) : 500000;
  const rawDelta = afterQuota - beforeQuota;
  const usdDelta = rawDelta / unit;
  if (Math.abs(usdDelta) < 0.005) {
    return { hasDelta: true, rawDelta, increased: false, label: '额度无变化', compact: '' };
  }
  const sign = usdDelta > 0 ? '+' : '-';
  const absText = `$${Math.abs(usdDelta).toFixed(2)}`;
  return {
    hasDelta: true,
    rawDelta,
    increased: usdDelta > 0,
    label: `本次额度 ${sign}${absText}`,
    compact: `${sign}${absText}`,
  };
}

function formatQuotaStatus(quotaText, deltaInfo) {
  if (deltaInfo && deltaInfo.compact) {
    return `${quotaText} (${deltaInfo.compact})`;
  }
  return quotaText;
}

function shortNow() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getAuthType(ctx) {
  const raw = String((ctx && ctx.form && ctx.form.authType) || 'password').trim().toLowerCase();
  if (raw === 'token' || raw === 'cookie') return raw;
  return 'password';
}

function normalizeRawCookie(raw) {
  return String(raw || '')
    .trim()
    .replace(/^cookie\s*:\s*/i, '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

async function readSession(ctx, baseUrl) {
  const raw = await ctx.storage.get(SESSION_KEY);
  if (!raw) return null;
  const parsed = parseJsonSafe(raw);
  if (!parsed || !parsed.cookie) return null;
  if (parsed.baseUrl && parsed.baseUrl !== baseUrl) return null;
  return parsed;
}

async function saveSession(ctx, session) {
  await ctx.storage.set(SESSION_KEY, session);
}

function buildSiteHeaders(baseUrl, refererPath) {
  return {
    Accept: 'application/json, text/plain, */*',
    Origin: baseUrl,
    Referer: joinUrl(baseUrl, refererPath || '/console'),
  };
}

function buildAuthHeaders(baseUrl, session, refererPath) {
  const headers = {
    ...buildSiteHeaders(baseUrl, refererPath),
  };
  if (session.authType === 'token') {
    headers.Authorization = `Bearer ${session.accessToken}`;
  } else if (session.cookie) {
    headers.Cookie = session.cookie;
  }
  if (session.userId) {
    headers['New-Api-User'] = String(session.userId);
  }
  return headers;
}

async function syncResponseCookies(ctx, session, response) {
  if (session.authType === 'token') return session;
  const updated = applySetCookies(session.cookie, response);
  if (updated.changed && updated.cookie) {
    const nextSession = { ...session, cookie: updated.cookie, updatedAt: Date.now() };
    await saveSession(ctx, nextSession);
    return nextSession;
  }
  return session;
}

async function performLogout(ctx, existingSession) {
  const authType = getAuthType(ctx);
  if (authType !== 'password') {
    await ctx.storage.delete(SESSION_KEY);
    return;
  }
  const baseUrl = normalizeBaseUrl(ctx.form.baseUrl);
  const session = existingSession !== undefined ? existingSession : await readSession(ctx, baseUrl);
  const logoutPath = String(ctx.form.logoutPath || DEFAULT_LOGOUT_PATH).trim();

  if (session && logoutPath) {
    const logoutUrl = joinUrl(baseUrl, logoutPath);
    ctx.log('发起退出登录请求:', logoutUrl);
    try {
      let res = await ctx.http.get(logoutUrl, {
        headers: buildAuthHeaders(baseUrl, session, '/console'),
      });
      if (res.status === 405) {
        res = await ctx.http.post(logoutUrl, {}, {
          headers: buildAuthHeaders(baseUrl, session, '/console'),
        });
      }
      if (res.ok) {
        ctx.log('已退出旧会话');
      } else {
        ctx.log(`退出旧会话返回 HTTP ${res.status}，继续清理本地登录态`);
      }
    } catch (err) {
      ctx.log('退出旧会话请求异常，继续清理本地登录态:', err && err.message ? err.message : String(err));
    }
  }

  await ctx.storage.delete(SESSION_KEY);
}

async function performLogin(ctx) {
  const baseUrl = normalizeBaseUrl(ctx.form.baseUrl);
  const username = String(ctx.form.username || '').trim();
  const password = String(ctx.form.password || '');
  if (!username) throw new Error('请先填写登录账号');
  if (!password) throw new Error('请先填写登录密码');

  const loginUrl = joinUrl(baseUrl, ctx.form.loginPath || DEFAULT_LOGIN_PATH);
  ctx.log('发起登录请求:', loginUrl);

  const res = await ctx.http.post(
    loginUrl,
    { username, password },
    { headers: buildSiteHeaders(baseUrl, '/login') }
  );

  const data = parseJsonSafe(res.body);
  if (!res.ok || !data || !data.success || !data.data || !data.data.id) {
    const reason = (data && data.message)
      ? String(data.message)
      : (looksLikeHtml(res.body) ? `站点返回网页内容（HTTP ${res.status}，可能被防火墙拦截）` : `HTTP ${res.status}`);
    throw new Error(`登录失败：${reason}`);
  }

  const cookie = extractCookies(res);
  if (!cookie || !cookie.includes('=')) {
    throw new Error('登录成功，但响应中未返回会话 Cookie');
  }

  const user = data.data;
  const session = {
    baseUrl,
    cookie,
    userId: String(user.id),
    username: String(user.username || user.display_name || username),
    updatedAt: Date.now(),
  };

  await saveSession(ctx, session);
  ctx.log('登录成功，用户 ID:', session.userId, '用户名:', session.username);
  return { session, user };
}

async function fetchSelfProfile(ctx, session) {
  const baseUrl = normalizeBaseUrl(ctx.form.baseUrl);
  const selfUrl = joinUrl(baseUrl, ctx.form.selfPath || DEFAULT_SELF_PATH);
  const res = await ctx.http.get(selfUrl, {
    headers: buildAuthHeaders(baseUrl, session, '/console'),
  });
  const data = parseJsonSafe(res.body);
  if (res.status === 401 || res.status === 403 || !data || !data.success || !data.data) {
    const message = (data && data.message)
      ? String(data.message)
      : (looksLikeHtml(res.body) ? `站点返回网页内容（HTTP ${res.status}）` : `HTTP ${res.status}`);
    return { ok: false, status: res.status, message, session };
  }
  const nextSession = await syncResponseCookies(ctx, session, res);
  return { ok: true, user: data.data, session: nextSession };
}

async function fetchProfileWithRecheck(ctx, session, beforeQuota, fallbackUser) {
  let activeSession = session;
  let profile = await fetchSelfProfile(ctx, activeSession);
  if (profile.ok) activeSession = profile.session;
  let user = profile.ok ? profile.user : fallbackUser;
  let afterQuota = readQuotaNumber(user);

  const shouldRecheck = beforeQuota !== null && (
    afterQuota === null ||
    afterQuota === beforeQuota ||
    (afterQuota === 0 && beforeQuota > 0)
  );
  if (shouldRecheck) {
    await ctx.sleep(BALANCE_RECHECK_DELAY_MS);
    const retry = await fetchSelfProfile(ctx, activeSession);
    if (retry.ok) {
      activeSession = retry.session;
      const retryQuota = readQuotaNumber(retry.user);
      if (retryQuota !== null) {
        user = retry.user;
        afterQuota = retryQuota;
      }
    }
  }

  return { session: activeSession, user, afterQuota };
}

async function performLogoutAndLogin(ctx, existingSession, existingBeforeQuota) {
  const baseUrl = normalizeBaseUrl(ctx.form.baseUrl);
  const quotaUnit = ctx.form.quotaPerUnit || 500000;
  const cached = existingSession !== undefined ? existingSession : await readSession(ctx, baseUrl);
  let beforeQuota = existingBeforeQuota !== undefined ? existingBeforeQuota : null;

  if (cached && beforeQuota === null) {
    const preCheck = await fetchSelfProfile(ctx, cached);
    if (preCheck.ok) {
      beforeQuota = readQuotaNumber(preCheck.user);
      if (beforeQuota !== null) {
        ctx.log('重登前剩余额度:', formatQuota(beforeQuota, quotaUnit));
      }
    }
  }

  await performLogout(ctx, cached);
  const fresh = await performLogin(ctx);
  const checked = await fetchProfileWithRecheck(ctx, fresh.session, beforeQuota, fresh.user);
  return {
    session: checked.session,
    user: checked.user,
    beforeQuota,
    afterQuota: checked.afterQuota,
    relogged: true,
  };
}

async function ensureValidSession(ctx, forceRelogin) {
  const baseUrl = normalizeBaseUrl(ctx.form.baseUrl);
  const authType = getAuthType(ctx);

  if (authType === 'token') {
    const accessToken = String(ctx.form.accessToken || '').trim();
    const userId = String(ctx.form.userId || '').trim();
    if (!accessToken) throw new Error('请先填写系统访问令牌');
    if (!userId) throw new Error('请先填写用户 ID');
    const tokenSession = {
      authType: 'token',
      baseUrl,
      accessToken,
      userId,
      username: `ID ${userId}`,
      updatedAt: Date.now(),
    };
    const check = await fetchSelfProfile(ctx, tokenSession);
    if (!check.ok) {
      throw new Error(`访问令牌验证失败（${check.message}），请检查系统访问令牌与用户 ID 是否正确`);
    }
    const user = check.user;
    const resolvedSession = {
      ...tokenSession,
      userId: user.id ? String(user.id) : userId,
      username: String(user.username || user.display_name || tokenSession.username),
    };
    const currentQuota = readQuotaNumber(user);
    ctx.log('访问令牌验证有效，用户 ID:', resolvedSession.userId, '用户名:', resolvedSession.username);
    return {
      session: resolvedSession,
      user,
      beforeQuota: currentQuota,
      afterQuota: currentQuota,
      relogged: false,
    };
  }

  if (authType === 'cookie') {
    const rawCookie = normalizeRawCookie(ctx.form.cookie);
    if (!rawCookie || !rawCookie.includes('=')) {
      throw new Error('请先填写有效的浏览器 Cookie');
    }
    const configuredUserId = String(ctx.form.cookieUserId || '').trim();
    const cached = await readSession(ctx, baseUrl);
    const useCached = Boolean(
      cached &&
      cached.authType === 'cookie' &&
      cached.sourceCookie === rawCookie &&
      cached.cookie
    );
    const cookieSession = {
      authType: 'cookie',
      baseUrl,
      cookie: useCached ? cached.cookie : rawCookie,
      sourceCookie: rawCookie,
      userId: configuredUserId || (useCached && cached.userId ? String(cached.userId) : ''),
      username: (useCached && cached.username) || '',
      updatedAt: Date.now(),
    };
    const check = await fetchSelfProfile(ctx, cookieSession);
    if (!check.ok) {
      throw new Error(`浏览器 Cookie 已失效或无权访问（${check.message}），请在浏览器重新登录后更新 Cookie`);
    }
    const user = check.user;
    const resolvedSession = {
      ...check.session,
      authType: 'cookie',
      sourceCookie: rawCookie,
      userId: user.id ? String(user.id) : cookieSession.userId,
      username: String(user.username || user.display_name || (user.id ? `ID ${user.id}` : '当前用户')),
      updatedAt: Date.now(),
    };
    await saveSession(ctx, resolvedSession);
    const currentQuota = readQuotaNumber(user);
    ctx.log('浏览器 Cookie 验证有效，用户 ID:', resolvedSession.userId || '未知', '用户名:', resolvedSession.username);
    return {
      session: resolvedSession,
      user,
      beforeQuota: currentQuota,
      afterQuota: currentQuota,
      relogged: false,
    };
  }

  const cached = await readSession(ctx, baseUrl);
  const passwordCached = cached && (!cached.authType || cached.authType === 'password') && cached.userId
    ? cached
    : null;

  if (forceRelogin) {
    return await performLogoutAndLogin(ctx, passwordCached, null);
  }

  if (passwordCached) {
    const check = await fetchSelfProfile(ctx, passwordCached);
    if (check.ok) {
      const currentQuota = readQuotaNumber(check.user);
      ctx.log('复用缓存会话有效，用户 ID:', check.session.userId);
      return {
        session: check.session,
        user: check.user,
        beforeQuota: currentQuota,
        afterQuota: currentQuota,
        relogged: false,
      };
    }
    ctx.log('缓存会话已失效，准备重新登录:', check.message);
  }

  return await performLogoutAndLogin(ctx, null, null);
}

function buildCheckinCandidates(configuredPath) {
  const trimmed = String(configuredPath || '').trim();
  if (!trimmed || trimmed === DEFAULT_CHECKIN_PATH) {
    return [...FALLBACK_CHECKIN_PATHS];
  }
  return [trimmed];
}

async function requestCheckinPath(ctx, baseUrl, session, pathPart) {
  const checkinUrl = joinUrl(baseUrl, pathPart);
  ctx.log('请求签到接口:', checkinUrl);

  const res = await ctx.http.post(checkinUrl, {}, {
    headers: buildAuthHeaders(baseUrl, session, '/console'),
  });
  const data = parseJsonSafe(res.body);

  if (res.status === 404 || res.status === 405) {
    return { notFound: true, status: res.status, path: pathPart };
  }
  if (res.status === 401 || res.status === 403) {
    const msg = (data && data.message) ? String(data.message) : `HTTP ${res.status}`;
    return { notFound: false, supported: true, ok: false, unauthorized: true, path: pathPart, message: msg };
  }
  if (!res.ok) {
    const msg = (data && data.message)
      ? String(data.message)
      : (looksLikeHtml(res.body) ? `站点返回网页内容（HTTP ${res.status}）` : `HTTP ${res.status}`);
    return { notFound: false, supported: true, ok: false, unauthorized: false, path: pathPart, message: msg };
  }
  if (!data || typeof data !== 'object') {
    const trimmedBody = String(res.body || '').trim();
    if (looksLikeHtml(trimmedBody)) {
      return { notFound: true, status: res.status, path: pathPart, reason: '返回网页而非接口数据' };
    }
    if (trimmedBody) {
      return {
        notFound: false,
        supported: true,
        ok: false,
        unauthorized: false,
        path: pathPart,
        message: '签到接口返回了非 JSON 响应，可能被站点拦截或路径配置有误',
      };
    }
    return { notFound: false, supported: true, ok: true, already: false, path: pathPart, message: '签到成功' };
  }
  if (data.success === false) {
    const msg = String(data.message || '签到未成功');
    const already = /已签到|already|重复|signed|今日已/i.test(msg);
    return { notFound: false, supported: true, ok: already, already, path: pathPart, message: msg };
  }

  const nextSession = await syncResponseCookies(ctx, session, res);
  const msg = data.message ? String(data.message) : '签到成功';
  return { notFound: false, supported: true, ok: true, already: false, path: pathPart, message: msg, session: nextSession };
}

async function executeCheckin(ctx, session) {
  const baseUrl = normalizeBaseUrl(ctx.form.baseUrl);
  const candidates = buildCheckinCandidates(ctx.form.checkinPath);
  const tried = [];

  for (let i = 0; i < candidates.length; i += 1) {
    const pathPart = candidates[i];
    tried.push(pathPart);
    const attempt = await requestCheckinPath(ctx, baseUrl, session, pathPart);
    if (!attempt.notFound) {
      return attempt;
    }
    const detail = attempt.reason ? attempt.reason : `HTTP ${attempt.status}`;
    if (i < candidates.length - 1) {
      ctx.log(`接口 ${pathPart} 不可用（${detail}），尝试备用签到路径`);
    } else {
      ctx.log(`接口 ${pathPart} 不可用（${detail}）`);
    }
  }

  return {
    supported: false,
    tried,
    message: '未检测到独立签到接口',
  };
}

function buildReloginFlowResult(session, user, beforeQuota, afterQuota, quotaUnit, prefix) {
  const deltaInfo = formatQuotaDelta(beforeQuota, afterQuota, quotaUnit);
  const deltaPart = deltaInfo.label ? `（${deltaInfo.label}）` : '';
  return {
    session,
    user,
    deltaInfo,
    shortTag: deltaInfo.increased ? `重登 ${deltaInfo.compact}` : '退出重登完成',
    summaryText: `${prefix}${deltaPart}`,
  };
}

async function runCheckinOrReloginFlow(ctx, forceRelogin) {
  const quotaUnit = ctx.form.quotaPerUnit || 500000;
  const authType = getAuthType(ctx);
  let { session, user, beforeQuota, relogged } = await ensureValidSession(
    ctx,
    authType === 'password' ? forceRelogin : false
  );

  let result = await executeCheckin(ctx, session);
  if (result.unauthorized) {
    if (authType === 'token') {
      throw new Error(`该站点签到接口不支持访问令牌认证或令牌已失效（${result.message}），请改用「浏览器 Cookie」认证`);
    }
    if (authType === 'cookie') {
      throw new Error(`浏览器 Cookie 已失效（${result.message}），请在浏览器重新登录后更新 Cookie`);
    }
    ctx.log('签到接口提示登录态失效，准备退出并重新登录后重试');
    const refreshed = await performLogoutAndLogin(ctx, session, beforeQuota);
    session = refreshed.session;
    user = refreshed.user;
    relogged = true;
    result = await executeCheckin(ctx, session);
  }
  if (result.session) session = result.session;

  if (!result.supported) {
    if (authType !== 'password') {
      throw new Error('未检测到该站点的独立签到接口；访问令牌与 Cookie 模式无法执行退出重登，请检查高级设置中的签到接口路径或切换为「仅保活」模式');
    }
    if (!relogged) {
      ctx.log('该站点未开放独立签到接口，自动改走「退出并重新登录」以触发登录奖励');
      const relogResult = await performLogoutAndLogin(ctx, session, beforeQuota);
      return buildReloginFlowResult(
        relogResult.session,
        relogResult.user,
        relogResult.beforeQuota,
        relogResult.afterQuota,
        quotaUnit,
        '未检测到独立签到接口，已自动退出并重新登录'
      );
    }

    const checked = await fetchProfileWithRecheck(ctx, session, beforeQuota, user);
    return buildReloginFlowResult(
      checked.session,
      checked.user,
      beforeQuota,
      checked.afterQuota,
      quotaUnit,
      '未检测到独立签到接口，已完成退出并重新登录'
    );
  }

  if (!result.ok) {
    throw new Error(`签到失败：${result.message}`);
  }

  const checked = await fetchProfileWithRecheck(ctx, session, beforeQuota, user);
  const deltaInfo = formatQuotaDelta(beforeQuota, checked.afterQuota, quotaUnit);
  const deltaPart = deltaInfo.label ? `（${deltaInfo.label}）` : '';
  return {
    session: checked.session,
    user: checked.user,
    deltaInfo,
    shortTag: deltaInfo.increased
      ? `签到 ${deltaInfo.compact}`
      : (result.already ? '今日已签' : '签到成功'),
    summaryText: `${result.message}${deltaPart}`,
  };
}

async function runDailyReloginFlow(ctx) {
  const authType = getAuthType(ctx);
  if (authType !== 'password') {
    throw new Error('访问令牌与浏览器 Cookie 模式不支持「退出重登」，请将定时执行模式切换为「自动签到」或「仅保活」');
  }
  const quotaUnit = ctx.form.quotaPerUnit || 500000;
  const relogResult = await performLogoutAndLogin(ctx);
  return buildReloginFlowResult(
    relogResult.session,
    relogResult.user,
    relogResult.beforeQuota,
    relogResult.afterQuota,
    quotaUnit,
    '已退出并重新登录'
  );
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
  const quotaUnit = ctx.form.quotaPerUnit || 500000;

  if (action === 'clear_session') {
    const authType = getAuthType(ctx);
    await performLogout(ctx);
    ctx.log(authType === 'password' ? '已退出并清空缓存登录态' : '已清除本地会话缓存');
    return {
      level: 'info',
      message: authType === 'password'
        ? '已退出并清除缓存的会话 Cookie 与用户 ID'
        : '已清除本地缓存（不会注销远端访问令牌或浏览器登录态）',
      status: {
        account: '未登录',
        quota: '—',
        lastResult: `已清理 · ${shortNow()}`,
      },
    };
  }

  if (action === 'test_login') {
    const authType = getAuthType(ctx);
    if (authType !== 'password') {
      const { session, user } = await ensureValidSession(ctx, false);
      const quotaText = formatQuota(user && user.quota, quotaUnit);
      const authLabel = authType === 'token' ? '访问令牌' : '浏览器 Cookie';
      return {
        level: 'success',
        message: `${authLabel}验证通过！用户 ${session.username}（ID: ${session.userId || '未知'}），剩余额度 ${quotaText}`,
        status: {
          account: `已认证 · ID ${session.userId || '未知'}`,
          quota: quotaText,
          lastResult: `${authLabel}有效 · ${shortNow()}`,
        },
      };
    }
    const flow = await runDailyReloginFlow(ctx);
    const quotaText = formatQuota(flow.user && flow.user.quota, quotaUnit);
    const deltaPart = flow.deltaInfo.label ? `，${flow.deltaInfo.label}` : '';
    return {
      level: 'success',
      message: `登录成功！用户 ${flow.session.username}（ID: ${flow.session.userId}）${deltaPart}，剩余额度 ${quotaText}`,
      status: {
        account: `已登录 · ID ${flow.session.userId}`,
        quota: formatQuotaStatus(quotaText, flow.deltaInfo),
        lastResult: `${flow.deltaInfo.increased ? `重登 ${flow.deltaInfo.compact}` : '登录验证通过'} · ${shortNow()}`,
      },
    };
  }

  if (action === 'check_status') {
    const { session, user, relogged } = await ensureValidSession(ctx, false);
    const quotaText = formatQuota(user && user.quota, quotaUnit);
    const usedText = formatQuota(user && user.used_quota, quotaUnit);
    return {
      level: 'success',
      message: `${relogged ? '会话已刷新。' : ''}用户 ${session.username}（ID: ${session.userId}），剩余额度 ${quotaText}，已用 ${usedText}`,
      status: {
        account: `已登录 · ID ${session.userId}`,
        quota: quotaText,
        lastResult: `状态正常 · ${shortNow()}`,
      },
    };
  }

  if (action === 'run_checkin') {
    const mode = String(ctx.form.mode || 'login_and_checkin');
    const forceRelogin = Boolean(ctx.form.forceRelogin);
    const flow = mode === 'relogin_daily'
      ? await runDailyReloginFlow(ctx)
      : await runCheckinOrReloginFlow(ctx, forceRelogin);

    const quotaText = formatQuota(flow.user && flow.user.quota, quotaUnit);
    return {
      level: 'success',
      message: `${flow.summaryText}（剩余额度 ${quotaText}）`,
      status: {
        account: `已登录 · ID ${flow.session.userId}`,
        quota: formatQuotaStatus(quotaText, flow.deltaInfo),
        lastResult: `${flow.shortTag} · ${shortNow()}`,
      },
    };
  }

  throw new Error(`未知按钮操作：${action}`);
}

export async function onSchedule(ctx) {
  const taskName = ctx.task.name || 'New API 定时任务';
  const mode = String(ctx.form.mode || 'login_and_checkin');
  const forceRelogin = Boolean(ctx.form.forceRelogin);
  const quotaUnit = ctx.form.quotaPerUnit || 500000;

  try {
    let flow;
    if (mode === 'relogin_daily') {
      flow = await runDailyReloginFlow(ctx);
    } else if (mode === 'login_and_checkin') {
      flow = await runCheckinOrReloginFlow(ctx, forceRelogin);
    } else {
      const state = await ensureValidSession(ctx, forceRelogin);
      const deltaInfo = state.relogged
        ? formatQuotaDelta(state.beforeQuota, state.afterQuota, quotaUnit)
        : { hasDelta: false, rawDelta: 0, increased: false, label: '', compact: '' };
      const deltaPart = deltaInfo.label ? `（${deltaInfo.label}）` : '';
      flow = {
        session: state.session,
        user: state.user,
        deltaInfo,
        shortTag: state.relogged
          ? (deltaInfo.increased ? `重登 ${deltaInfo.compact}` : '退出重登完成')
          : '保活成功',
        summaryText: state.relogged
          ? `已退出并重新登录${deltaPart}`
          : '会话有效，保活成功',
      };
    }

    const quotaText = formatQuota(flow.user && flow.user.quota, quotaUnit);
    const fullMessage = `${flow.summaryText}｜用户 ${flow.session.username}（ID: ${flow.session.userId}）｜剩余额度 ${quotaText}`;
    ctx.log(fullMessage);
    await maybeNotify(ctx, false, `${taskName} · ${flow.shortTag}`, fullMessage);

    return {
      level: 'success',
      message: fullMessage,
      status: {
        account: `已登录 · ID ${flow.session.userId}`,
        quota: formatQuotaStatus(quotaText, flow.deltaInfo),
        lastResult: `${flow.shortTag} · ${shortNow()}`,
      },
    };
  } catch (err) {
    const errMsg = err && err.message ? err.message : String(err);
    await maybeNotify(ctx, true, `${taskName} · 执行失败`, errMsg);
    throw err;
  }
}
