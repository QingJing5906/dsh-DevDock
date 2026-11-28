/**
 * dsh-devdock — Cloudflare API v4 client (DevDock 套件的 Cloudflare 模块 · Host 半边).
 *
 * 与 github.js 相同的三条硬约束：
 *
 *  1. 用 `node:https` 而不是 fetch/undici —— 这个 Host 跑在 DSH profile 进程里，
 *     该机器的 undici TLS 栈对 github.com 出过证书错误；对 Cloudflare 同样要自己
 *     掌控 socket、超时和确切错误码，才能给出可执行的中文诊断而不是一句通用失败。
 *  2. 每个请求带硬超时。后台 HTTP 服务器绝不能被死 socket 挂住。
 *  3. 令牌只进 `Authorization: Bearer` 头，绝不进 URL、argv、日志或任何响应。
 *
 * 错误类型复用 `GithubError`（与 npm.js 相同的历史遗留）：它已带 code → HTTP 状态
 * 的映射，另起一个类只会多一套重复映射。
 *
 * 部署（Pages Direct Upload / Workers module upload）不走 shell、不调 wrangler：
 * 文件由 fs 读进内存，multipart 在这里手工构造后走 node:https。这样既避免
 * wrangler 的 OAuth 交互，也避免把文件路径/令牌暴露给命令行。
 *
 * @module src/host/cloudflare.js
 */

import { request as httpsRequest } from 'node:https';
import { request as httpRequest } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { GithubError } from './github.js';

/** Cloudflare API v4 基地址；环境变量可指向镜像或测试用假服务器。 */
const DEFAULT_API_BASE = 'https://api.cloudflare.com/client/v4';

/**
 * 当前 API 基地址。
 *
 * 每次调用时读取而不是模块加载时固化：测试要能在同一进程里指向本地假
 * 服务器，固化会让它读到旧值。
 * @returns {string}
 */
function apiBase() {
  const raw = process.env.DSH_PUSH_CF_API_BASE;
  const value = typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : DEFAULT_API_BASE;
  return value.replace(/\/+$/, '');
}

const DASH_ORIGIN = 'https://dash.cloudflare.com';
const USER_AGENT = 'dsh-devdock (+https://github.com/QingJing5906/dsh-DevDock)';
const DEFAULT_TIMEOUT_MS = 20_000;

/** Cloudflare 错误码 → 中文缺权限提示的关键词（用于把 403/9109 翻译成人话）。 */
const PERMISSION_HINTS = [
  [/Pages|pages/i, 'Cloudflare Pages: Edit'],
  [/Workers Scripts|workers scripts|script/i, 'Workers Scripts: Edit'],
  [/Zone|zone/i, 'Zone: Read'],
  [/Account|account|user|member/i, 'Account Settings: Read'],
];

/**
 * 把低层 socket 错误翻译成 CONTRACT §0 的 NETWORK 码，措辞与 github.js 一致。
 * @param {Error} error
 * @param {string} target
 * @param {number} timeoutMs
 * @returns {GithubError}
 */
function networkError(error, target, timeoutMs) {
  const code = String(error?.code ?? '');
  const name = String(error?.name ?? '');
  const timedOut = name === 'AbortError' || code === 'ABORT_ERR' || name === 'TimeoutError';
  if (timedOut) {
    return new GithubError(
      'NETWORK',
      `连接 Cloudflare 超时（${Math.round(timeoutMs / 1000)} 秒）：${target}。请检查网络或代理设置。`,
      { cause: error },
    );
  }
  const tls = /CERT|TLS|SSL|SELF_SIGNED|UNABLE_TO_VERIFY|EPROTO|ERR_TLS/i.test(`${code} ${error?.message ?? ''}`);
  const dns = code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'EAI_FAIL';
  const refused = code === 'ECONNREFUSED' || code === 'ECONNRESET' || code === 'EHOSTUNREACH' || code === 'ETIMEDOUT';
  let hint;
  if (tls) {
    hint = '本机 TLS/证书校验未能通过 Cloudflare 的证书（常见于系统时间错误、企业代理或杀毒软件拦截）。';
  } else if (dns) {
    hint = 'DNS 解析失败，请检查网络连接或代理配置。';
  } else if (refused) {
    hint = '网络连接被拒绝或中断，请检查网络、代理或防火墙。';
  } else {
    hint = '请检查网络连接、代理设置和系统时间。';
  }
  return new GithubError(
    'NETWORK',
    `无法连接 Cloudflare：${target}（${code || '网络错误'}）。${hint}`,
    { cause: error },
  );
}

/**
 * 发一个 Cloudflare API 请求。
 *
 * 支持 JSON body（`body`）与原始字节（`rawBody` + `contentType`，用于 multipart）。
 * 响应按内容类型解析 JSON，否则当文本。
 *
 * @param {object} options
 * @param {string} options.method
 * @param {string} options.url 绝对 URL。
 * @param {string} [options.token]
 * @param {object} [options.body] JSON body。
 * @param {Buffer} [options.rawBody] 原始字节（multipart）。
 * @param {Record<string,string>} [options.headers]
 * @param {number} [options.timeoutMs]
 * @returns {Promise<{status: number, headers: object, json: any, text: string}>}
 */
function request(options) {
  const timeoutMs = Number.isFinite(options.timeoutMs) ? options.timeoutMs : DEFAULT_TIMEOUT_MS;
  const headers = {
    'user-agent': USER_AGENT,
    accept: 'application/json',
    ...(options.headers ?? {}),
  };
  // 两种凭据形态，由 auth 头统一折算：
  //   - API Token（可细粒度）-> Authorization: Bearer <token>
  //   - Global API Key（全权限，只需邮箱 + Key）-> X-Auth-Email + X-Auth-Key
  // Global Key 省去逐个勾权限的麻烦，代价是它等于账户最高权限。
  if (options.credential) {
    if (options.credential.kind === 'global') {
      if (options.credential.email) headers['x-auth-email'] = options.credential.email;
      if (options.credential.key) headers['x-auth-key'] = options.credential.key;
    } else if (options.credential.token) {
      headers.authorization = 'Bearer ' + options.credential.token;
    }
  }
  let payload;
  if (options.rawBody !== undefined) {
    payload = Buffer.isBuffer(options.rawBody) ? options.rawBody : Buffer.from(options.rawBody);
    headers['content-length'] = String(payload.length);
  } else if (options.body !== undefined) {
    payload = Buffer.from(JSON.stringify(options.body), 'utf8');
    headers['content-type'] = 'application/json; charset=utf-8';
    headers['content-length'] = String(payload.length);
  }
  return new Promise((resolvePromise, reject) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let settled = false;
    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    let req;
    try {
      const transport = String(options.url).startsWith('http://') ? httpRequest : httpsRequest;
      req = transport(options.url, { method: options.method, headers, signal: controller.signal }, (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          const contentType = String(res.headers['content-type'] ?? '');
          let json;
          if (text !== '' && /json/i.test(contentType)) {
            try { json = JSON.parse(text); } catch { json = undefined; }
          }
          done(resolvePromise, {
            status: typeof res.statusCode === 'number' ? res.statusCode : 0,
            headers: res.headers,
            json,
            text,
          });
        });
        res.on('error', (error) => done(reject, networkError(error, options.url, timeoutMs)));
      });
    } catch (error) {
      clearTimeout(timer);
      reject(networkError(error, options.url, timeoutMs));
      return;
    }
    req.on('error', (error) => done(reject, networkError(error, options.url, timeoutMs)));
    if (payload !== undefined) req.write(payload);
    req.end();
  });
}

/**
 * Cloudflare 响应 → 统一错误。
 *
 * Cloudflare 用 `{success, errors:[{code,message}]}`；`success:false` 或 HTTP 非 2xx
 * 都要翻译。403/9109 一类权限错误额外给出缺哪个 Permission Group 的中文提示。
 *
 * @param {object} response
 * @param {string} action 中文动作名。
 * @returns {GithubError}
 */
function cfError(response, action) {
  const status = response.status;
  const errors = Array.isArray(response.json?.errors) ? response.json.errors : [];
  const first = errors[0] || {};
  const code = typeof first.code === 'number' ? String(first.code) : '';
  const message = typeof first.message === 'string' ? first.message : '';
  const detail = message || response.text.slice(0, 300) || '未知错误';

  // 6003 + error_chain 6111 = 凭据格式不对（令牌没复制全 / 混进空白 /
  // 把 API Token 和 Global API Key 用错了位置）。Cloudflare 只给
  // 「Invalid request headers」这种含糊措辞，这里翻译成能直接照做的话。
  const chainCodes = (Array.isArray(first.error_chain) ? first.error_chain : [])
    .map((e) => String(e && e.code ? e.code : ''));
  // 6102 = X-Auth-Email 头格式非法：邮箱里有空格/全角字符/换行，或根本不是邮箱。
  if (code === '6003' && chainCodes.includes('6102')) {
    return new GithubError(
      'BAD_REQUEST',
      'Cloudflare 认为「账户邮箱」格式不对（X-Auth-Email 头非法）。'
      + '请确认填的是 Cloudflare 登录邮箱，且不含空格、全角符号或换行。',
      { status },
    );
  }
  // 6103 = X-Auth-Key 头格式非法：Global API Key 形态不对
  // （新格式 cfk_ 开头；旧格式 37–45 位十六进制）。
  if (code === '6003' && chainCodes.includes('6103')) {
    return new GithubError(
      'BAD_REQUEST',
      'Cloudflare 认为「Global API Key」格式不对（X-Auth-Key 头非法）。'
      + '它应为 cfk_ 开头的长串（新版格式），或 37–45 位十六进制（旧格式）。'
      + '若手上是 cfut_ / cfat_ 开头的，那是 API Token，请切换登录方式。',
      { status },
    );
  }
  if (code === '6003' && chainCodes.includes('6111')) {
    return new GithubError(
      'UNAUTHORIZED',
      'Cloudflare 拒绝了凭据：请求头格式不对。'
      + '如果你用的是 API Token，请确认它完整复制、没有多余空格；'
      + '如果你填的是 Global API Key，请确认「邮箱 + Key」两项都填了，且 Key 没有和 API Token 弄混。',
      { status },
    );
  }

  // 1000 = Invalid API Token：令牌被吊销 / 复制不全 / 从未创建成功。
  if (code === '1000') {
    return new GithubError(
      'UNAUTHORIZED',
      'Cloudflare 认为这个 API Token 无效（1000 Invalid API Token）。'
      + '常见原因：令牌已被删除或吊销、复制时漏掉了字符、或创建后没有点完最后的「Create Token」。'
      + '也可以改用 Global API Key 登录：在 My Profile › API Tokens › Global API Key 里查看，'
      + '填「邮箱 + Key」即可，无需逐个勾权限。',
      { status },
    );
  }
  if (status === 429) {
    return new GithubError('RATE_LIMITED', `Cloudflare API 触发速率限制（${action}），请稍后重试：${detail}`, { status });
  }
  if (status === 401 || status === 403 || code === '9109' || code === '10000') {
    let permHint = '';
    for (const [re, group] of PERMISSION_HINTS) {
      if (re.test(detail)) { permHint = `；通常需要令牌具备「${group}」权限`; break; }
    }
    return new GithubError(
      'UNAUTHORIZED',
      `Cloudflare 拒绝了该操作（${action}）${code ? `[${code}] ` : ''}：${detail}。`
        + `${permHint || '请确认 API Token 有效且包含所需权限组。'}`,
      { status },
    );
  }
  if (status === 404) {
    return new GithubError('NOT_FOUND', `Cloudflare 上找不到对应资源（${action}）：${detail}`, { status });
  }
  if (status >= 400 && status < 500) {
    return new GithubError('BAD_REQUEST', `Cloudflare 请求失败（${action}，HTTP ${status}）：${detail}`, { status });
  }
  return new GithubError(
    'NETWORK',
    `Cloudflare 服务异常（HTTP ${status}，${action}）：${detail || '请稍后重试'}。`,
    { status },
  );
}

/**
 * 一次「期望 success:true」的调用；返回 result。
 * @param {object} options 同 {@link request}，另加 `action`。
 * @returns {Promise<any>}
 */
async function api(options) {
  const response = await request(options);
  // 2xx 且 Cloudflare 信封 success（或没有信封字段时按 2xx 通过）。
  const envelopeOk = response.json && typeof response.json.success === 'boolean'
    ? response.json.success
    : response.status >= 200 && response.status < 300;
  if (response.status < 200 || response.status >= 300 || !envelopeOk) {
    throw cfError(response, options.action ?? '调用 Cloudflare API');
  }
  return response.json?.result;
}

/* ------------------------------------------------------------------ */
/*  凭据（API Token 或 Global API Key）                                */
/* ------------------------------------------------------------------ */

/**
 * 把外部传入的凭据收成两种明确形态之一。
 *
 * 支持两种：
 *   - `{ kind: 'token', token }`  —— API Token，可细粒度授权，用 Bearer 头。
 *   - `{ kind: 'global', email, key }` —— Global API Key，账户全权限，
 *     用 X-Auth-Email + X-Auth-Key，不需要逐个勾权限组。
 *
 * 也接受裸字符串（视为 API Token），这样旧调用与测试不用改。
 *
 * @param {string|{kind?: string, token?: string, email?: string, key?: string}} raw
 * @returns {{kind: 'token'|'global', token?: string, email?: string, key?: string}}
 */
export function normalizeCredential(raw) {
  if (typeof raw === 'string') {
    return { kind: 'token', token: raw.trim() };
  }
  if (raw && typeof raw === 'object') {
    if (raw.kind === 'global' || (raw.key !== undefined && raw.email !== undefined)) {
      return {
        kind: 'global',
        // 粘贴时最容易带进不可见字符（零宽空格、全角空格、换行），
        // 它们会让 X-Auth-Email 变成非法头，Cloudflare 只回一句含糊的 6003。
        email: String(raw.email ?? '').replace(/[\s\u200B-\u200D\uFEFF]/g, ''),
        key: String(raw.key ?? '').replace(/[\s\u200B-\u200D\uFEFF]/g, ''),
      };
    }
    return { kind: 'token', token: String(raw.token ?? '').trim() };
  }
  return { kind: 'token', token: '' };
}

/** 凭据是否「看起来填全了」，用于前端置灰按钮。 */
export function credentialComplete(raw) {
  const c = normalizeCredential(raw);
  if (c.kind === 'global') return c.email !== '' && c.key !== '';
  return c.token !== '';
}

/**
 * 凭据的字符串标识（仅用于日志/提示，绝不含密钥本体）。
 * @param {string|object} raw
 * @returns {string}
 */
function credentialString(raw) {
  const c = normalizeCredential(raw);
  if (c.kind === 'global') return c.email !== '' ? `global:${c.email}` : '';
  return c.token ?? '';
}

/**
 * 校验凭据是否可用。
 *
 * API Token 走 `GET /user/tokens/verify`；Global API Key 没有对应的 verify
 * 端点，改用 `GET /user`（它能证明 email+key 组合有效）并同时拿回账户邮箱。
 *
 * @param {string|object} raw
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<{kind: string, id: string, status: string, email: string}>}
 */
/**
 * 判定一段字符串像哪种 Cloudflare 凭据（只做形态判断，不做有效性联网校验）。
 *
 * 依据官方 Token formats：
 *   - Global API Key 新格式 `cfk_` + 40 字符 + checksum
 *   - 用户 API Token  `cfut_` + 40 + checksum
 *   - 账户 API Token  `cfat_` + 40 + checksum
 *   - 2026 年前的旧格式：Global Key 是 37–45 位小写十六进制，Token 是 40 位字母数字
 *
 * @param {string} value
 * @returns {'global'|'apitoken'|'unknown'}
 */
export function globalKeyShape(value) {
  const text = String(value ?? '').trim();
  if (text === '') return 'unknown';
  // 新格式
  if (/^cfk_[A-Za-z0-9]{20,}$/.test(text)) return 'global';
  if (/^cf(at|ut)_[A-Za-z0-9]{20,}$/.test(text)) return 'apitoken';
  // 旧格式：Global Key 是纯小写十六进制
  if (/^[0-9a-f]{37,45}$/.test(text)) return 'global';
  // 旧格式：API Token 是 40 位字母数字（含 g-z 就不会被判成十六进制）
  if (/^[A-Za-z0-9_-]{40}$/.test(text)) return 'apitoken';
  return 'unknown';
}
export async function verifyToken(raw, options = {}) {
  const credential = normalizeCredential(raw);

  if (credential.kind === 'global') {
    if (credential.email === '' || credential.key === '') {
      throw new GithubError(
        'BAD_REQUEST',
        'Global API Key 登录需要同时填写「账户邮箱」和「Global API Key」两项。',
      );
    }
    // 邮箱必须是 ASCII 邮箱形态。全角 ＠、中文逗号、首尾空格、粘贴带进来的
    // 不可见字符都会让 Cloudflare 回 6003 "Invalid request headers"
    // （error_chain 6102 Invalid format for X-Auth-Email），那条报错看不出是邮箱的问题。
    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(credential.email)
      && /^[\x20-\x7E]+$/.test(credential.email);
    if (!emailOk) {
      throw new GithubError(
        'BAD_REQUEST',
        `「账户邮箱」格式不对：${credential.email}。`
        + '它必须是 Cloudflare 登录邮箱（如 name@example.com），'
        + '不能含空格、全角符号或换行；请重新输入后再试。',
      );
    }
    // Global API Key 有两代格式，都必须接受：
    //   - 新格式（2026 起）：`cfk_` + 40 字符 + checksum
    //   - 旧格式：37–45 位小写十六进制
    // 反过来说，`cfut_`（用户 API Token）与 `cfat_`（账户 API Token）出现在
    // Global Key 输入框里时是放错位置了，提前点破，别让 Cloudflare 回 9103。
    const keyShape = globalKeyShape(credential.key);
    if (keyShape === 'apitoken') {
      throw new GithubError(
        'BAD_REQUEST',
        '这是 Cloudflare 的 API Token（cfut_ / cfat_ 前缀），不是 Global API Key。'
        + '请点上面的「API Token」切换登录方式后再填它。',
      );
    }
    if (keyShape === 'unknown') {
      throw new GithubError(
        'BAD_REQUEST',
        '「Global API Key」形态不符：应为 cfk_ 开头的长串，或旧格式的 37–45 位十六进制。'
        + '如果手上是 cfut_ / cfat_ 开头的，那是 API Token，请切换登录方式。',
      );
    }
    // /user 是验证 email+key 是否匹配的权威端点；同时把真实邮箱带回来。
    const me = await api({
      method: 'GET',
      url: `${apiBase()}/user`,
      credential,
      timeoutMs: options.timeoutMs,
      action: '校验 Global API Key',
    });
    const email = typeof me?.email === 'string' ? me.email : credential.email;
    return { kind: 'global', id: email, status: 'active', email };
  }

  const value = credential.token ?? '';
  if (value === '') throw new GithubError('BAD_REQUEST', '请输入 Cloudflare API Token 或 Global API Key');
  // cfk_ 是 Global API Key，不能当 Bearer 用；提示用户切换模式而不是让它 401。
  if (/^cfk_/.test(value)) {
    throw new GithubError(
      'BAD_REQUEST',
      '这是 Global API Key（cfk_ 前缀），需要按 Global API Key 方式登录：'
      + '请在登录卡点「Global API Key」模式，并用「邮箱 + 这个 Key」提交。',
    );
  }
  const result = await api({
    method: 'GET',
    url: `${apiBase()}/user/tokens/verify`,
    credential,
    timeoutMs: options.timeoutMs,
    action: '校验令牌',
  });
  return {
    kind: 'token',
    id: typeof result?.id === 'string' ? result.id : '',
    status: typeof result?.status === 'string' ? result.status : 'active',
    email: '',
  };
}

/**
 * 列出令牌可访问的账户。
 * @param {string} token
 * @returns {Promise<{id: string, name: string, createdOn: string}[]>}
 */
export async function listAccounts(credential) {
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/accounts?per_page=50`,
    credential,
    action: '读取账户列表',
  });
  const list = Array.isArray(rows) ? rows : [];
  return list.map((row) => ({
    id: String(row?.id ?? ''),
    name: typeof row?.name === 'string' ? row.name : String(row?.id ?? ''),
    createdOn: typeof row?.created_on === 'string' ? row.created_on : '',
  })).filter((row) => row.id !== '');
}

/* ------------------------------------------------------------------ */
/*  Pages                                                              */
/* ------------------------------------------------------------------ */

/**
 * 一个 Pages 项目的精简投影。
 * @param {object} raw
 * @returns {object}
 */
function mapPagesProject(raw) {
  const row = raw ?? {};
  const source = row.source ?? {};
  const config = source.config ?? {};
  const latest = row.latest_deployment ?? {};
  return {
    name: String(row.name ?? ''),
    subdomain: String(row.subdomain ?? ''),
    domains: Array.isArray(row.domains) ? row.domains.map((d) => String(d)) : [],
    sourceType: typeof source.type === 'string' ? source.type : '',
    repoOwner: typeof config.owner === 'string' ? config.owner : '',
    repoName: typeof config.repo_name === 'string' ? config.repo_name : '',
    productionBranch: typeof config.production_branch === 'string' ? config.production_branch : '',
    latestUrl: typeof latest.url === 'string' ? latest.url : '',
    createdOn: typeof row.created_on === 'string' ? row.created_on : '',
  };
}

/**
 * 列出账户下的 Pages 项目。
 * @param {string} token
 * @param {string} accountId
 * @returns {Promise<object[]>}
 */
export async function listPagesProjects(credential, accountId) {
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects`,
    credential,
    action: '读取 Pages 项目列表',
  });
  const list = Array.isArray(rows) ? rows : [];
  return list.map(mapPagesProject).filter((p) => p.name !== '');
}

/**
 * 一个 Pages 部署的精简投影。
 * @param {object} raw
 * @returns {object}
 */
function mapPagesDeployment(raw) {
  const row = raw ?? {};
  const trigger = row.deployment_trigger ?? {};
  const meta = trigger.metadata ?? {};
  return {
    id: String(row.id ?? ''),
    environment: typeof row.environment === 'string' ? row.environment : '',
    url: typeof row.url === 'string' ? row.url : '',
    branch: typeof meta.branch === 'string' ? meta.branch : '',
    commitMessage: typeof meta.commit_message === 'string' ? meta.commit_message : '',
    createdOn: typeof row.created_on === 'string' ? row.created_on : '',
  };
}

/**
 * 列出某个 Pages 项目的部署历史。
 * @param {string} token
 * @param {string} accountId
 * @param {string} projectName
 * @returns {Promise<object[]>}
 */
export async function listPagesDeployments(credential, accountId, projectName) {
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}/deployments?per_page=25`,
    credential,
    action: '读取 Pages 部署历史',
  });
  const list = Array.isArray(rows) ? rows : [];
  return list.map(mapPagesDeployment).filter((d) => d.id !== '');
}

/**
 * 删除一个 Pages 项目（需上层确认）。
 * @param {string} token
 * @param {string} accountId
 * @param {string} projectName
 * @returns {Promise<{deleted: boolean}>}
 */
export async function deletePagesProject(credential, accountId, projectName) {
  const response = await request({
    method: 'DELETE',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}`,
    credential,
  });
  if (response.status === 200 || response.status === 204) return { deleted: true };
  throw cfError(response, '删除 Pages 项目');
}

/**
 * 创建 Pages 项目（Direct Upload 项目名）。
 * @param {string} token
 * @param {string} accountId
 * @param {string} name
 * @param {string} productionBranch
 * @returns {Promise<object>}
 */
export async function createPagesProject(credential, accountId, name, productionBranch = 'main') {
  const raw = await api({
    method: 'POST',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects`,
    credential,
    action: '创建 Pages 项目',
    body: { name, production_branch: productionBranch },
  });
  return mapPagesProject(raw);
}

/* ------------------------------------------------------------------ */
/*  Workers                                                            */
/* ------------------------------------------------------------------ */

/**
 * 一个 Worker 脚本的精简投影。
 * @param {object} raw
 * @returns {object}
 */
function mapWorker(raw) {
  const row = raw ?? {};
  return {
    id: String(row.id ?? ''),
    name: typeof row.name === 'string' ? row.name : String(row.id ?? ''),
    modifiedOn: typeof row.modified_on === 'string' ? row.modified_on : '',
    createdOn: typeof row.created_on === 'string' ? row.created_on : '',
    usageModel: typeof row.usage_model === 'string' ? row.usage_model : '',
  };
}

/**
 * 列出账户下的 Workers 脚本。
 * @param {string} token
 * @param {string} accountId
 * @returns {Promise<object[]>}
 */
export async function listWorkers(credential, accountId) {
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/scripts`,
    credential,
    action: '读取 Workers 列表',
  });
  const list = Array.isArray(rows) ? rows : [];
  return list.map(mapWorker).filter((w) => w.name !== '');
}

/**
 * 读取账户的 workers.dev 子域。
 * @param {string} token
 * @param {string} accountId
 * @returns {Promise<string|null>}
 */
export async function getWorkerSubdomain(credential, accountId) {
  const result = await api({
    method: 'GET',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/subdomain`,
    credential,
    action: '读取 workers.dev 子域',
  });
  return typeof result?.subdomain === 'string' ? result.subdomain : null;
}

/**
 * 删除一个 Worker（需上层确认）。
 * @param {string} token
 * @param {string} accountId
 * @param {string} name
 * @returns {Promise<{deleted: boolean}>}
 */
export async function deleteWorker(credential, accountId, name) {
  const response = await request({
    method: 'DELETE',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(name)}`,
    credential,
  });
  if (response.status === 200 || response.status === 204) return { deleted: true };
  throw cfError(response, '删除 Worker');
}

/* ------------------------------------------------------------------ */
/*  Zones（域名）                                                      */
/* ------------------------------------------------------------------ */

/**
 * 列出账户下的域名（zones）。
 * @param {string} token
 * @param {string} accountId
 * @returns {Promise<{id: string, name: string, status: string}[]>}
 */
export async function listZones(credential, accountId) {
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/zones?account.id=${encodeURIComponent(accountId)}&per_page=50`,
    credential,
    action: '读取域名列表',
  });
  const list = Array.isArray(rows) ? rows : [];
  return list.map((row) => ({
    id: String(row?.id ?? ''),
    name: typeof row?.name === 'string' ? row.name : '',
    status: typeof row?.status === 'string' ? row.status : '',
  })).filter((row) => row.name !== '');
}

/* ------------------------------------------------------------------ */
/*  multipart 构造（Pages Direct Upload 与 Workers module upload 共用） */
/* ------------------------------------------------------------------ */

/**
 * 构造一个 multipart/form-data body。
 *
 * @param {Array<{name: string, value: string|Buffer, contentType?: string, filename?: string}>} parts
 * @param {string} boundary
 * @returns {Buffer}
 */
function buildMultipart(parts, boundary) {
  const chunks = [];
  for (const part of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\n`, 'utf8'));
    let disposition = `form-data; name="${part.name}"`;
    if (part.filename !== undefined) {
      disposition += `; filename="${part.filename.replace(/["\r\n]/g, '_')}"`;
    }
    chunks.push(Buffer.from(`Content-Disposition: ${disposition}\r\n`, 'utf8'));
    const contentType = part.contentType ?? (Buffer.isBuffer(part.value) ? 'application/octet-stream' : 'text/plain');
    chunks.push(Buffer.from(`Content-Type: ${contentType}\r\n\r\n`, 'utf8'));
    chunks.push(Buffer.isBuffer(part.value) ? part.value : Buffer.from(String(part.value), 'utf8'));
    chunks.push(Buffer.from('\r\n', 'utf8'));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`, 'utf8'));
  return Buffer.concat(chunks);
}

/** 一个随机的 multipart boundary。 */
function randomBoundary() {
  return `----DevDockBoundary${createHash('sha256').update(String(Date.now()) + String(Math.random())).digest('hex').slice(0, 16)}`;
}

/**
 * 计算一段字节的 sha256 十六进制（Pages Direct Upload manifest 需要）。
 * @param {Buffer} bytes
 * @returns {string}
 */
export function contentHash(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/* ------------------------------------------------------------------ */
/*  Pages Direct Upload：文件收集与部署                                */
/* ------------------------------------------------------------------ */

/** 单文件大小上限（Pages Direct Upload：25 MiB）。 */
export const MAX_UPLOAD_FILE_BYTES = 25 * 1024 * 1024;
/** 单次部署文件数上限（保守值，低于 Pages 的 20000，避免请求体过大）。 */
export const MAX_UPLOAD_FILES = 2000;
/** 单次部署总字节数上限（避免一次请求把内存打爆）。 */
export const MAX_UPLOAD_TOTAL_BYTES = 200 * 1024 * 1024;

/** 打包到 Pages 里必须跳过的目录/文件名。 */
const SKIP_DIRS = new Set(['node_modules', '.git', '.cache', '.wrangler']);
const SKIP_PATTERNS = [/^\.env($|\.)/, /^\.DS_Store$/, /^Thumbs\.db$/, /\.map$/, /\.log$/];

/** 常见的前端静态产物目录，按优先级。 */
export const PAGES_OUTPUT_DIRS = ['dist', 'build', 'out', '.vercel/output/static', 'public'];

/**
 * 探测一个目录是否为「可部署的 Pages 静态产物目录」。
 * 优先返回已存在、且含 index.html 的目录。
 *
 * @param {string} dir 项目根目录。
 * @returns {Promise<{dir: string, type: 'pages'}|{dir: string, type: 'worker'}|null>}
 */
export async function detectProjectKind(dir) {
  // Worker 优先：有 wrangler 配置的目录按 Worker 处理。
  for (const name of ['wrangler.toml', 'wrangler.jsonc', 'wrangler.json']) {
    try {
      await readFile(path.join(dir, name), 'utf8');
      return { dir, type: 'worker' };
    } catch { /* 不存在则继续 */ }
  }
  // Pages：找含 index.html 的产物目录。
  for (const rel of PAGES_OUTPUT_DIRS) {
    const candidate = path.join(dir, rel);
    try {
      await readFile(path.join(candidate, 'index.html'), 'utf8');
      return { dir: candidate, type: 'pages' };
    } catch { /* 不存在 index.html */ }
  }
  // 项目根自身含 index.html 也算 Pages。
  try {
    await readFile(path.join(dir, 'index.html'), 'utf8');
    return { dir, type: 'pages' };
  } catch { /* 继续 */ }
  return null;
}

/**
 * 递归收集一个目录里要上传的文件。
 *
 * 应用固定的跳过规则（node_modules/.git/.env 等）；任何文件超过单文件上限、
 * 总数超过文件数上限、或总量超过总字节上限时返回 `exceeded`，由上层给中文提示。
 *
 * @param {string} dir 要上传的产物目录。
 * @returns {Promise<{files: {path: string, bytes: Buffer}[],
 *   exceeded?: {kind: 'file'|'count'|'total', detail: string}}>}
 */
export async function collectUploadFiles(dir) {
  const files = [];
  const stack = [''];
  let totalBytes = 0;
  while (stack.length > 0) {
    const rel = stack.pop();
    const abs = rel === '' ? dir : path.join(dir, rel);
    let entries;
    try {
      entries = await import('node:fs/promises').then((fs) => fs.readdir(abs, { withFileTypes: true }));
    } catch {
      continue;
    }
    for (const entry of entries) {
      const childRel = rel === '' ? entry.name : path.join(rel, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        stack.push(childRel);
        continue;
      }
      if (!entry.isFile()) continue;
      if (SKIP_PATTERNS.some((re) => re.test(entry.name))) continue;
      // 统一为前向斜杠，Cloudflare 的 manifest key 用 `/` 分隔。
      const key = childRel.split(path.sep).join('/');
      let bytes;
      try {
        bytes = await readFile(path.join(dir, childRel));
      } catch {
        continue;
      }
      if (bytes.length > MAX_UPLOAD_FILE_BYTES) {
        return {
          files,
          exceeded: { kind: 'file', detail: `${key} 超过 ${MAX_UPLOAD_FILE_BYTES / 1024 / 1024} MiB` },
        };
      }
      totalBytes += bytes.length;
      if (totalBytes > MAX_UPLOAD_TOTAL_BYTES) {
        return { files, exceeded: { kind: 'total', detail: '总上传体积超过 200 MiB' } };
      }
      files.push({ path: key, bytes });
      if (files.length > MAX_UPLOAD_FILES) {
        return { files, exceeded: { kind: 'count', detail: `文件数超过 ${MAX_UPLOAD_FILES} 个` } };
      }
    }
  }
  return { files };
}

/**
 * Direct Upload：把一个目录部署到 Pages 项目。
 *
 * @param {string} token
 * @param {string} accountId
 * @param {string} projectName
 * @param {{directory: string, branch?: string}} options
 * @returns {Promise<{id: string, url: string, environment: string}>}
 */
export async function createPagesDeployment(credential, accountId, projectName, options) {
  const collected = await collectUploadFiles(options.directory);
  if (collected.exceeded) {
    throw new GithubError('BAD_REQUEST', `无法部署：${collected.exceeded.detail}。请缩小产物或分次部署。`);
  }
  const manifest = collected.files.map((file) => ({
    [file.path]: contentHash(file.bytes),
  }));

  const boundary = randomBoundary();
  const parts = [
    { name: 'manifest', value: JSON.stringify(manifest), contentType: 'application/json' },
    ...collected.files.map((file) => ({
      name: file.path,
      value: file.bytes,
      filename: path.basename(file.path),
      contentType: contentTypeFor(file.path),
    })),
  ];
  const body = buildMultipart(parts, boundary);

  const raw = await api({
    method: 'POST',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}/deployments`,
    credential,
    timeoutMs: 120_000,
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    rawBody: body,
    action: '部署 Pages',
  });
  return {
    id: String(raw?.id ?? ''),
    url: typeof raw?.url === 'string' ? raw.url : '',
    environment: typeof raw?.environment === 'string' ? raw.environment : '',
  };
}

/** 按扩展名给一个粗略的 content-type；Pages 上传用。 */
function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.html': 'text/html',
    '.htm': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.mjs': 'application/javascript',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.wasm': 'application/wasm',
  };
  return map[ext] ?? 'application/octet-stream';
}

/* ------------------------------------------------------------------ */
/*  Workers module upload                                              */
/* ------------------------------------------------------------------ */

/**
 * 从 wrangler 配置里读 Worker 入口文件（`main` 字段）。
 *
 * @param {string} dir 项目根。
 * @returns {Promise<string|null>} 入口相对路径。
 */
export async function resolveWorkerMain(dir) {
  for (const name of ['wrangler.jsonc', 'wrangler.json', 'wrangler.toml']) {
    let text;
    try {
      text = await readFile(path.join(dir, name), 'utf8');
    } catch {
      continue;
    }
    if (name.endsWith('.toml')) {
      const match = /^\s*main\s*=\s*["']?([^"'\s]+)["']?\s*$/im.exec(text);
      if (match) return match[1];
    } else {
      // JSON/JSONC：宽松地抓 "main": "..."。
      const match = /"main"\s*:\s*"([^"]+)"/.exec(text);
      if (match) return match[1];
    }
  }
  // 默认入口：src/index.js > worker.js > index.js
  for (const candidate of ['src/index.js', 'worker.js', 'index.js']) {
    try {
      await readFile(path.join(dir, candidate), 'utf8');
      return candidate;
    } catch { /* 继续 */ }
  }
  return null;
}

/**
 * 部署（或创建）一个 module Worker。
 *
 * @param {string} token
 * @param {string} accountId
 * @param {string} name Worker 名。
 * @param {{mainFile: string, bytes: Buffer, compatibilityDate?: string}} options
 * @returns {Promise<{name: string, url: string|null}>}
 */
export async function deployWorkerModule(credential, accountId, name, options) {
  const moduleName = path.basename(options.mainFile);
  const compatDate = options.compatibilityDate ?? new Date().toISOString().slice(0, 10);
  const metadata = JSON.stringify({
    main_module: moduleName,
    bindings: [],
    compatibility_date: compatDate,
    compatibility_flags: [],
  });

  const boundary = randomBoundary();
  const parts = [
    { name: 'metadata', value: metadata, contentType: 'application/json' },
    { name: moduleName, value: options.bytes, filename: moduleName, contentType: 'application/javascript' },
  ];
  const body = buildMultipart(parts, boundary);

  await api({
    method: 'PUT',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(name)}`,
    credential,
    timeoutMs: 120_000,
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    rawBody: body,
    action: '部署 Worker',
  });
  const subdomain = await getWorkerSubdomain(credential, accountId).catch(() => null);
  const url = subdomain ? `https://${name}.${subdomain}.workers.dev` : null;
  return { name, url };
}

/* ------------------------------------------------------------------ */
/*  概览（设置页项目概览卡的数据源）                                   */
/* ------------------------------------------------------------------ */

/**
 * 一次并行取 pages / workers / zones 的计数与少量条目，供设置页概览卡。
 *
 * 任一子项失败**不**让整体失败：该子项返回空数组 + `warning`，与 repoManage
 * 的「部分失败是常态」一致。
 *
 * @param {string} token
 * @param {string} accountId
 * @returns {Promise<{pages: {count: number, items: object[]}, workers: {count: number, items: object[]},
 *   zones: {count: number, items: object[]}, warnings: string[]}>}
 */
export async function cfOverview(credential, accountId) {
  const warnings = [];
  const settle = async (label, fn) => {
    try {
      const items = await fn();
      return { count: items.length, items: items.slice(0, 6) };
    } catch (error) {
      warnings.push(`${label}：${error?.message ?? error}`);
      return { count: 0, items: [] };
    }
  };
  const [pages, workers, zones] = await Promise.all([
    settle('Pages 项目', () => listPagesProjects(credential, accountId)),
    settle('Workers', () => listWorkers(credential, accountId)),
    settle('域名', () => listZones(credential, accountId)),
  ]);
  return { pages, workers, zones, warnings };
}

/* ------------------------------------------------------------------ */
/*  DNS：域名记录管理                                                  */
/* ------------------------------------------------------------------ */

/** 常用 DNS 记录类型的展示名。 */
export const DNS_RECORD_TYPES = Object.freeze([
  { id: 'A', label: 'A' },
  { id: 'AAAA', label: 'AAAA' },
  { id: 'CNAME', label: 'CNAME' },
  { id: 'TXT', label: 'TXT' },
  { id: 'MX', label: 'MX' },
  { id: 'NS', label: 'NS' },
  { id: 'SRV', label: 'SRV' },
  { id: 'CAA', label: 'CAA' },
]);

/**
 * 一个 DNS 记录的投影。
 * @param {object} raw
 * @returns {object}
 */
function mapDnsRecord(raw) {
  const row = raw ?? {};
  return {
    id: String(row.id ?? ''),
    type: typeof row.type === 'string' ? row.type : '',
    name: typeof row.name === 'string' ? row.name : '',
    content: typeof row.content === 'string' ? row.content : '',
    proxied: row.proxied === true,
    ttl: Number.isFinite(row.ttl) ? row.ttl : 1,
    priority: Number.isFinite(row.priority) ? row.priority : null,
    locked: row.locked === true,
    createdOn: typeof row.created_on === 'string' ? row.created_on : '',
    modifiedOn: typeof row.modified_on === 'string' ? row.modified_on : '',
  };
}

/**
 * 列出某域名的 DNS 记录。
 *
 * @param {object} credential
 * @param {string} zoneId
 * @param {{type?: string, name?: string, page?: number, perPage?: number}} [options]
 * @returns {Promise<{items: object[], total: number}>}
 */
export async function listDnsRecords(credential, zoneId, options = {}) {
  const perPage = Number.isFinite(options.perPage) ? Math.min(100, Math.max(1, options.perPage)) : 50;
  const page = Number.isFinite(options.page) ? Math.max(1, options.page) : 1;
  const params = new URLSearchParams({ per_page: String(perPage), page: String(page) });
  if (typeof options.type === 'string' && options.type !== '') params.set('type', options.type);
  if (typeof options.name === 'string' && options.name !== '') params.set('name', options.name);
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/zones/${encodeURIComponent(zoneId)}/dns_records?${params.toString()}`,
    credential,
    action: '读取 DNS 记录',
  });
  const list = Array.isArray(rows) ? rows : [];
  return { items: list.map(mapDnsRecord), total: list.length };
}

/**
 * 新增一条 DNS 记录。
 *
 * @param {object} credential
 * @param {string} zoneId
 * @param {{type: string, name: string, content: string, ttl?: number,
 *   proxied?: boolean, priority?: number}} record
 * @returns {Promise<object>}
 */
export async function createDnsRecord(credential, zoneId, record) {
  const type = String(record.type ?? '').trim().toUpperCase();
  const name = String(record.name ?? '').trim();
  const content = String(record.content ?? '').trim();
  if (type === '') throw new GithubError('BAD_REQUEST', '缺少 DNS 记录类型');
  if (name === '') throw new GithubError('BAD_REQUEST', '缺少 DNS 记录名称');
  if (content === '') throw new GithubError('BAD_REQUEST', '缺少 DNS 记录内容');

  const body = { type, name, content, ttl: Number.isFinite(record.ttl) ? record.ttl : 1 };
  // proxied 只对 A/AAAA/CNAME 有意义；其它类型传了会被 Cloudflare 拒绝。
  if (['A', 'AAAA', 'CNAME'].includes(type)) body.proxied = record.proxied === true;
  if (type === 'MX' && Number.isFinite(record.priority)) body.priority = record.priority;

  const raw = await api({
    method: 'POST',
    url: `${apiBase()}/zones/${encodeURIComponent(zoneId)}/dns_records`,
    credential,
    body,
    action: '新增 DNS 记录',
  });
  return mapDnsRecord(raw);
}

/**
 * 修改一条 DNS 记录。
 * @param {object} credential
 * @param {string} zoneId
 * @param {string} recordId
 * @param {object} patch
 * @returns {Promise<object>}
 */
export async function updateDnsRecord(credential, zoneId, recordId, patch) {
  const body = {};
  if (typeof patch.type === 'string' && patch.type !== '') body.type = patch.type.toUpperCase();
  if (typeof patch.name === 'string' && patch.name !== '') body.name = patch.name;
  if (typeof patch.content === 'string' && patch.content !== '') body.content = patch.content;
  if (Number.isFinite(patch.ttl)) body.ttl = patch.ttl;
  if (typeof patch.proxied === 'boolean') body.proxied = patch.proxied;
  if (Number.isFinite(patch.priority)) body.priority = patch.priority;
  const raw = await api({
    method: 'PATCH',
    url: `${apiBase()}/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(recordId)}`,
    credential,
    body,
    action: '修改 DNS 记录',
  });
  return mapDnsRecord(raw);
}

/**
 * 删除一条 DNS 记录。
 * @param {object} credential
 * @param {string} zoneId
 * @param {string} recordId
 * @returns {Promise<{deleted: boolean}>}
 */
export async function deleteDnsRecord(credential, zoneId, recordId) {
  const response = await request({
    method: 'DELETE',
    url: `${apiBase()}/zones/${encodeURIComponent(zoneId)}/dns_records/${encodeURIComponent(recordId)}`,
    credential,
  });
  if (response.status === 200 || response.status === 204) return { deleted: true };
  throw cfError(response, '删除 DNS 记录');
}

/**
 * 域名详情（含 SSL 设置、开发模式等）。
 * @param {object} credential
 * @param {string} zoneId
 * @returns {Promise<object>}
 */
export async function getZoneDetail(credential, zoneId) {
  const raw = await api({
    method: 'GET',
    url: `${apiBase()}/zones/${encodeURIComponent(zoneId)}`,
    credential,
    action: '读取域名详情',
  });
  const zone = raw ?? {};
  const setting = zone.settings ?? {};
  return {
    id: String(zone.id ?? ''),
    name: typeof zone.name === 'string' ? zone.name : '',
    status: typeof zone.status === 'string' ? zone.status : '',
    paused: zone.paused === true,
    type: typeof zone.type === 'string' ? zone.type : '',
    plan: typeof zone.plan?.name === 'string' ? zone.plan.name : '',
    nameServers: Array.isArray(zone.name_servers) ? zone.name_servers.map(String) : [],
    createdOn: typeof zone.created_on === 'string' ? zone.created_on : '',
    modifiedOn: typeof zone.modified_on === 'string' ? zone.modified_on : '',
    developmentMode: setting.development_mode === 'on',
    ssl: typeof setting.ssl === 'string' ? setting.ssl : '',
  };
}

/**
 * 清除域名的全部缓存。
 * @param {object} credential
 * @param {string} zoneId
 * @returns {Promise<{purged: boolean}>}
 */
export async function purgeZoneCache(credential, zoneId) {
  await api({
    method: 'POST',
    url: `${apiBase()}/zones/${encodeURIComponent(zoneId)}/purge_cache`,
    credential,
    body: { purge_everything: true },
    action: '清除缓存',
  });
  return { purged: true };
}

/**
 * 开关开发模式（改完立即生效，常用于调试）。
 * @param {object} credential
 * @param {string} zoneId
 * @param {boolean} enabled
 * @returns {Promise<{developmentMode: boolean}>}
 */
export async function setDevelopmentMode(credential, zoneId, enabled) {
  await api({
    method: 'PATCH',
    url: `${apiBase()}/zones/${encodeURIComponent(zoneId)}/settings/development_mode`,
    credential,
    body: { value: enabled ? 'on' : 'off' },
    action: '切换开发模式',
  });
  return { developmentMode: enabled === true };
}

/* ------------------------------------------------------------------ */
/*  Pages：部署详情与回滚                                              */
/* ------------------------------------------------------------------ */

/**
 * 一次部署的完整投影（含构建阶段与错误摘要）。
 * @param {object} raw
 * @returns {object}
 */
function mapDeploymentDetail(raw) {
  const row = raw ?? {};
  const stages = Array.isArray(row.stages) ? row.stages : [];
  const trigger = row.deployment_trigger ?? {};
  const meta = trigger.metadata ?? {};
  return {
    id: String(row.id ?? ''),
    shortId: String(row.id ?? '').slice(0, 8),
    environment: typeof row.environment === 'string' ? row.environment : '',
    url: typeof row.url === 'string' ? row.url : '',
    isSkipped: row.is_skipped === true,
    createdOn: typeof row.created_on === 'string' ? row.created_on : '',
    modifiedOn: typeof row.modified_on === 'string' ? row.modified_on : '',
    branch: typeof meta.branch === 'string' ? meta.branch : '',
    commitHash: typeof meta.commit_hash === 'string' ? meta.commit_hash : '',
    commitMessage: typeof meta.commit_message === 'string' ? meta.commit_message : '',
    commitAuthor: typeof meta.commit_dirty === 'string' ? meta.commit_dirty : '',
    stages: stages.map((stage) => ({
      name: typeof stage.name === 'string' ? stage.name : '',
      status: typeof stage.status === 'string' ? stage.status : '',
      startedOn: typeof stage.started_on === 'string' ? stage.started_on : '',
      endedOn: typeof stage.ended_on === 'string' ? stage.ended_on : '',
    })),
  };
}

/**
 * 列出某个 Pages 项目的全部部署（含构建状态）。
 * @param {object} credential
 * @param {string} accountId
 * @param {string} projectName
 * @param {{perPage?: number}} [options]
 * @returns {Promise<object[]>}
 */
export async function listPagesDeploymentsDetailed(credential, accountId, projectName, options = {}) {
  const perPage = Number.isFinite(options.perPage) ? Math.min(25, Math.max(1, options.perPage)) : 15;
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}/deployments?per_page=${perPage}`,
    credential,
    action: '读取部署历史',
  });
  const list = Array.isArray(rows) ? rows : [];
  return list.map(mapDeploymentDetail).filter((d) => d.id !== '');
}

/**
 * 回滚到某次部署。
 *
 * Cloudflare 的「回滚」实际是创建一个新部署，内容指向被回滚的那次。
 * @param {object} credential
 * @param {string} accountId
 * @param {string} projectName
 * @param {string} deploymentId
 * @returns {Promise<object>}
 */
export async function rollbackPagesDeployment(credential, accountId, projectName, deploymentId) {
  const raw = await api({
    method: 'POST',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}/deployments/${encodeURIComponent(deploymentId)}/rollback`,
    credential,
    action: '回滚部署',
  });
  return mapDeploymentDetail(raw);
}

/**
 * 删除一次部署。
 * @param {object} credential
 * @param {string} accountId
 * @param {string} projectName
 * @param {string} deploymentId
 * @returns {Promise<{deleted: boolean}>}
 */
export async function deletePagesDeployment(credential, accountId, projectName, deploymentId) {
  const response = await request({
    method: 'DELETE',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}/deployments/${encodeURIComponent(deploymentId)}`,
    credential,
  });
  if (response.status === 200 || response.status === 204) return { deleted: true };
  throw cfError(response, '删除部署');
}

/* ------------------------------------------------------------------ */
/*  Pages：环境变量与项目配置                                          */
/* ------------------------------------------------------------------ */

/**
 * 读取 Pages 项目的环境变量（值会被 Cloudflare 隐藏为占位）。
 * @param {object} credential
 * @param {string} accountId
 * @param {string} projectName
 * @returns {Promise<{production: object[], preview: object[]}>}
 */
export async function listPagesEnvVars(credential, accountId, projectName) {
  const raw = await api({
    method: 'GET',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}/deploy_configs`,
    credential,
    action: '读取环境变量',
  });
  const pick = (table) => (table && typeof table === 'object'
    ? Object.entries(table).map(([key, meta]) => ({
      key,
      // Cloudflare 只回类型，不回明文值。
      type: typeof meta?.type === 'string' ? meta.type : 'plain_text',
    }))
    : []);
  return {
    production: pick(raw?.env_vars),
    preview: pick(raw?.env_vars || {}),
  };
}

/**
 * 写入一组环境变量（覆盖同名）。
 * @param {object} credential
 * @param {string} accountId
 * @param {string} projectName
 * @param {Record<string, {value: string, type?: string}>} vars
 * @returns {Promise<{saved: number}>}
 */
export async function patchPagesEnvVars(credential, accountId, projectName, vars) {
  const envVars = {};
  for (const [key, meta] of Object.entries(vars ?? {})) {
    if (typeof key !== 'string' || key === '') continue;
    envVars[key] = { value: String(meta?.value ?? ''), type: meta?.type === 'secret_text' ? 'secret_text' : 'plain_text' };
  }
  if (Object.keys(envVars).length === 0) {
    throw new GithubError('BAD_REQUEST', '没有要保存的环境变量');
  }
  await api({
    method: 'PATCH',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}`,
    credential,
    body: { deployment_configs: { production: { env_vars: envVars } } },
    action: '保存环境变量',
  });
  return { saved: Object.keys(envVars).length };
}

/* ------------------------------------------------------------------ */
/*  Workers：详情与路由                                                */
/* ------------------------------------------------------------------ */

/**
 * 一个 Worker 脚本的详情（含绑定与兼容日期）。
 * @param {object} credential
 * @param {string} accountId
 * @param {string} name
 * @returns {Promise<object>}
 */
export async function getWorkerDetail(credential, accountId, name) {
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/scripts/${encodeURIComponent(name)}`,
    credential,
    action: '读取 Worker 详情',
  });
  const list = Array.isArray(rows) ? rows : [];
  // 该端点返回的是脚本内容数组（module 格式），只取元信息。
  return {
    name,
    modules: list.map((m) => ({
      name: typeof m?.name === 'string' ? m.name : '',
      contentType: typeof m?.content_type === 'string' ? m.content_type : '',
    })).filter((m) => m.name !== ''),
    subdomain: null,
  };
}

/**
 * 列出账号下所有 Worker 路由（zone + pattern + script）。
 * @param {object} credential
 * @param {string} accountId
 * @returns {Promise<object[]>}
 */
export async function listWorkerRoutes(credential, accountId) {
  const rows = await api({
    method: 'GET',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/routes`,
    credential,
    action: '读取 Worker 路由',
  });
  const list = Array.isArray(rows) ? rows : [];
  return list.map((row) => ({
    id: String(row?.id ?? ''),
    pattern: typeof row?.pattern === 'string' ? row.pattern : '',
    script: typeof row?.script === 'string' ? row.script : '',
  })).filter((r) => r.pattern !== '');
}

/**
 * 新增一条 Worker 路由。
 * @param {object} credential
 * @param {string} accountId
 * @param {string} zoneId
 * @param {string} pattern
 * @param {string} script
 * @returns {Promise<object>}
 */
export async function createWorkerRoute(credential, accountId, zoneId, pattern, script) {
  if (!pattern || !script) {
    throw new GithubError('BAD_REQUEST', '新增 Worker 路由需要 pattern 与 script');
  }
  const raw = await api({
    method: 'POST',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/routes`,
    credential,
    body: { pattern, script },
    action: '新增 Worker 路由',
  });
  return {
    id: String(raw?.id ?? ''),
    pattern: typeof raw?.pattern === 'string' ? raw.pattern : pattern,
    script: typeof raw?.script === 'string' ? raw.script : script,
    zoneId,
  };
}

/**
 * 删除一条 Worker 路由。
 * @param {object} credential
 * @param {string} accountId
 * @param {string} routeId
 * @returns {Promise<{deleted: boolean}>}
 */
export async function deleteWorkerRoute(credential, accountId, routeId) {
  const response = await request({
    method: 'DELETE',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/routes/${encodeURIComponent(routeId)}`,
    credential,
  });
  if (response.status === 200 || response.status === 204) return { deleted: true };
  throw cfError(response, '删除 Worker 路由');
}

/**
 * 切换 Workers 全局子域（workers.dev 是否启用）。
 * @param {object} credential
 * @param {string} accountId
 * @param {boolean} enabled
 * @returns {Promise<{enabled: boolean, subdomain: string|null}>}
 */
export async function setWorkersSubdomainEnabled(credential, accountId, enabled) {
  const raw = await api({
    method: 'PUT',
    url: `${apiBase()}/accounts/${encodeURIComponent(accountId)}/workers/subdomain`,
    credential,
    body: { enabled: enabled === true },
    action: '切换 workers.dev 子域',
  });
  return {
    enabled: enabled === true,
    subdomain: typeof raw?.subdomain === 'string' ? raw.subdomain : null,
  };
}

/* ------------------------------------------------------------------ */
/*  用量与分析                                                         */
/* ------------------------------------------------------------------ */

/**
 * 账号级用量概览：来自 GraphQL 的聚合数据（请求数、带宽、错误）。
 *
 * GraphQL 失败不影响其它功能：返回 `unavailable: true` + 中文原因，
 * 界面据此显示提示而不是错误。
 *
 * @param {object} credential
 * @param {string} accountId
 * @returns {Promise<object>}
 */
export async function fetchUsage(credential, accountId) {
  const query = `query($accountTag: String!) {
    viewer {
      accounts(filter: { accountTag: $accountTag }) {
        workersInvocationsAdaptive(limit: 1) {
          sum { requests errors subrequests }
        }
        pagesFunctionsInvocationsAdaptiveGroups(limit: 1) {
          sum { requests errors }
        }
      }
    }
  }`;
  try {
    const raw = await request({
      method: 'POST',
      url: `${apiBase()}/graphql`,
      credential,
      body: { query, variables: { accountTag: accountId } },
    });
    if (raw.status >= 400) {
      return { unavailable: true, reason: 'HTTP_' + raw.status, message: '用量数据需要 Analytics: Read 权限。' };
    }
    const json = raw.json;
    if (Array.isArray(json?.errors) && json.errors.length > 0) {
      return {
        unavailable: true,
        reason: 'GRAPHQL',
        message: '用量数据读取失败：' + String(json.errors[0]?.message ?? '未知原因'),
      };
    }
    const acc = json?.data?.viewer?.accounts?.[0] ?? {};
    const worker = acc.workersInvocationsAdaptive?.[0]?.sum ?? {};
    const pagesFn = acc.pagesFunctionsInvocationsAdaptiveGroups?.[0]?.sum ?? {};
    return {
      unavailable: false,
      workers: {
        requests: Number(worker.requests ?? 0),
        errors: Number(worker.errors ?? 0),
        subrequests: Number(worker.subrequests ?? 0),
      },
      pagesFunctions: {
        requests: Number(pagesFn.requests ?? 0),
        errors: Number(pagesFn.errors ?? 0),
      },
    };
  } catch (error) {
    return {
      unavailable: true,
      reason: error?.code === 'NETWORK' ? 'NETWORK' : 'INTERNAL',
      message: String(error?.message ?? error).slice(0, 200),
    };
  }
}

/**
 * 账号下的资源总览统计（供设置页多卡展示）。
 *
 * 与 cfOverview 的区别：这个给的是「多种维度的数字」，包含部署数、
 * 域名状态分布、Worker 路由数等，用于设置页的信息面板。
 *
 * @param {object} credential
 * @param {string} accountId
 * @returns {Promise<object>}
 */
export async function cfDashboard(credential, accountId) {
  const warnings = [];
  const settle = async (label, fn, fallback) => {
    try {
      return await fn();
    } catch (error) {
      warnings.push(`${label}：${String(error?.message ?? error).slice(0, 120)}`);
      return fallback;
    }
  };

  const [projects, workers, zones, routes] = await Promise.all([
    settle('Pages', () => listPagesProjects(credential, accountId), []),
    settle('Workers', () => listWorkers(credential, accountId), []),
    settle('域名', () => listZones(credential, accountId), []),
    settle('路由', () => listWorkerRoutes(credential, accountId), []),
  ]);

  // 最近部署：取前 3 个项目的最近一次部署，合并排序。
  const recent = [];
  for (const project of projects.slice(0, 3)) {
    try {
      const deployments = await listPagesDeploymentsDetailed(credential, accountId, project.name, { perPage: 1 });
      if (deployments.length > 0) {
        recent.push({ project: project.name, ...deployments[0] });
      }
    } catch { /* 单个项目失败不影响整体 */ }
  }
  recent.sort((a, b) => String(b.createdOn).localeCompare(String(a.createdOn)));

  return {
    counts: {
      pages: projects.length,
      workers: workers.length,
      zones: zones.length,
      routes: routes.length,
    },
    zones: {
      active: zones.filter((z) => z.status === 'active').length,
      pending: zones.filter((z) => z.status === 'pending').length,
      items: zones.slice(0, 8),
    },
    projects: projects.slice(0, 8).map((p) => ({
      name: p.name,
      subdomain: p.subdomain,
      latestUrl: p.latestUrl,
      repoOwner: p.repoOwner,
      repoName: p.repoName,
    })),
    workers: workers.slice(0, 8).map((w) => ({ name: w.name, modifiedOn: w.modifiedOn })),
    recentDeployments: recent.slice(0, 3),
    routes: routes.slice(0, 5),
    warnings,
  };
}

/** dash.cloudflare.com 上的资源页深度链接。 */
export function dashUrl(accountId, resource) {
  return `${DASH_ORIGIN}/${encodeURIComponent(accountId)}/${resource}`;
}
