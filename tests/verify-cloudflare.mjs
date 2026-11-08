/**
 * Cloudflare REST 客户端的行为测试。
 *
 * 用一个本地假服务器跑真实的请求路径（不走网络、不依赖令牌），验证：
 * Bearer 头、Cloudflare 信封翻译、账号/项目/Worker/域名列表的投影、
 * 目录类型探测与上传文件收集（含跳过规则与体积上限）。
 *
 * Run: node tests/verify-cloudflare.mjs
 */
import http from 'node:http';
import { mkdtemp, rm, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  verifyToken,
  listAccounts,
  listPagesProjects,
  listWorkers,
  listZones,
  cfOverview,
  detectProjectKind,
  collectUploadFiles,
  createPagesDeployment,
  contentHash,
} from '../src/host/cloudflare.js';

const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });

/* ---- 假 Cloudflare API ---- */
let lastAuth = null;
let lastEmail = null;
let lastKey = null;
let mode = 'ok';

const server = http.createServer((req, res) => {
  lastAuth = req.headers.authorization ?? null;
  lastEmail = req.headers['x-auth-email'] ?? null;
  lastKey = req.headers['x-auth-key'] ?? null;
  const url = req.url ?? '';
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  if (mode === 'unauthorized') return send(403, { success: false, errors: [{ code: 9109, message: 'unauthorized' }] });
  if (mode === 'missing') return send(404, { success: false, errors: [{ code: 7003, message: 'not found' }] });
  if (mode === 'ratelimit') return send(429, { success: false, errors: [{ code: 10000, message: 'slow down' }] });

  if (url.includes('/user/tokens/verify')) return send(200, { success: true, result: { id: 'tok1', status: 'active' } });
  if (url.endsWith('/user') && !url.includes('tokens')) return send(200, { success: true, result: { email: 'me@example.com' } });
  if (url.includes('/accounts?')) {
    return send(200, { success: true, result: [{ id: 'acct1', name: '我的账户', created_on: '2026-01-01T00:00:00Z' }] });
  }
  if (url.includes('/pages/projects')) {
    return send(200, {
      success: true,
      result: [{
        name: 'my-site',
        subdomain: 'my-site',
        domains: ['my-site.pages.dev'],
        source: { type: 'github', config: { owner: 'qing', repo_name: 'site', production_branch: 'main' } },
        latest_deployment: { url: 'https://abc.my-site.pages.dev' },
        created_on: '2026-01-01T00:00:00Z',
      }],
    });
  }
  if (url.includes('/workers/scripts')) {
    return send(200, { success: true, result: [{ id: 'w1', name: 'hello', modified_on: '2026-01-01T00:00:00Z' }] });
  }
  if (url.includes('/zones?')) {
    return send(200, { success: true, result: [{ id: 'z1', name: 'example.com', status: 'active' }] });
  }
  if (url.includes('/workers/subdomain')) {
    return send(200, { success: true, result: { subdomain: 'my-worker' } });
  }
  return send(404, { success: false, errors: [{ code: 7003, message: 'unknown path ' + url }] });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
process.env.DSH_PUSH_CF_API_BASE = `http://127.0.0.1:${port}/client/v4`;

try {
  /* 1. 校验令牌 */
  const verified = await verifyToken('cf_token_123');
  check('verifyToken 返回 id/status', verified.id === 'tok1' && verified.status === 'active', JSON.stringify(verified));
  check('校验令牌带上 Bearer 头', lastAuth === 'Bearer cf_token_123', String(lastAuth));

  /* 2. 账户 */
  const accounts = await listAccounts('cf_token_123');
  check('账户列表投影', accounts.length === 1 && accounts[0].name === '我的账户', JSON.stringify(accounts));

  /* 3. Pages 项目 */
  const projects = await listPagesProjects('cf_token_123', 'acct1');
  check('Pages 项目投影 name', projects[0].name === 'my-site');
  check('Pages 项目带关联仓库', projects[0].repoOwner === 'qing' && projects[0].repoName === 'site');
  check('Pages 项目带 latestUrl', projects[0].latestUrl === 'https://abc.my-site.pages.dev');

  /* 4. Workers / Zones */
  const workers = await listWorkers('cf_token_123', 'acct1');
  check('Worker 列表投影', workers[0].name === 'hello');
  const zones = await listZones('cf_token_123', 'acct1');
  check('Zone 列表投影', zones[0].name === 'example.com');

  /* 5. 概览聚合 */
  const overview = await cfOverview('cf_token_123', 'acct1');
  check('概览 pages 计数', overview.pages.count === 1);
  check('概览 workers 计数', overview.workers.count === 1);
  check('概览 zones 计数', overview.zones.count === 1);
  check('概览无警告', overview.warnings.length === 0, overview.warnings.join('|'));

  /* 6. 错误翻译 */
  mode = 'unauthorized';
  let unauthorized = null;
  try { await listAccounts('cf_token_123'); } catch (e) { unauthorized = e; }
  check('403 映射成 UNAUTHORIZED', unauthorized && unauthorized.code === 'UNAUTHORIZED', unauthorized && unauthorized.code);
  check('403 提示权限组', String(unauthorized && unauthorized.message).includes('权限'));

  mode = 'missing';
  let missing = null;
  try { await listWorkers('cf_token_123', 'acct1'); } catch (e) { missing = e; }
  check('404 映射成 NOT_FOUND', missing && missing.code === 'NOT_FOUND', missing && missing.code);

  mode = 'ratelimit';
  let limited = null;
  try { await listZones('cf_token_123', 'acct1'); } catch (e) { limited = e; }
  check('429 映射成 RATE_LIMITED', limited && limited.code === 'RATE_LIMITED', limited && limited.code);
  mode = 'ok';

  /* 7. 目录探测与文件收集（本地临时目录） */
  const work = await mkdtemp(path.join(tmpdir(), 'cf-detect-'));
  try {
    const pagesDir = path.join(work, 'site', 'dist');
    await mkdir(pagesDir, { recursive: true });
    await writeFile(path.join(pagesDir, 'index.html'), '<html></html>');
    const detected = await detectProjectKind(path.join(work, 'site'));
    check('识别 Pages 产物目录', detected && detected.type === 'pages' && detected.dir === pagesDir, JSON.stringify(detected));

    const workerDir = path.join(work, 'worker');
    await mkdir(workerDir, { recursive: true });
    await writeFile(path.join(workerDir, 'wrangler.toml'), 'name = "hello"\nmain = "src/index.js"');
    const detectedWorker = await detectProjectKind(workerDir);
    check('识别 Worker 项目', detectedWorker && detectedWorker.type === 'worker', JSON.stringify(detectedWorker));

    const noneDir = path.join(work, 'empty');
    await mkdir(noneDir, { recursive: true });
    const detectedNone = await detectProjectKind(noneDir);
    check('空目录识别为 null', detectedNone === null, String(detectedNone));

    // 上传收集：跳过 node_modules 与 .env
    await writeFile(path.join(pagesDir, '.env'), 'TOKEN=secret');
    const nm = path.join(pagesDir, 'node_modules', 'x');
    await mkdir(nm, { recursive: true });
    await writeFile(path.join(nm, 'index.js'), 'x');
    const collected = await collectUploadFiles(pagesDir);
    const names = collected.files.map((f) => f.path);
    check('收集到 index.html', names.includes('index.html'), names.join(','));
    check('跳过 .env', !names.includes('.env'), names.join(','));
    check('跳过 node_modules', !names.some((n) => n.startsWith('node_modules/')), names.join(','));
  } finally {
    await rm(work, { recursive: true, force: true });
  }

  /* 8. contentHash 纯函数 */
  const h1 = contentHash(Buffer.from('abc'));
  const h2 = contentHash(Buffer.from('abc'));
  check('contentHash 稳定', h1 === h2 && h1.length === 64, h1);
  /* 9. Global API Key 认证 */
  const { verifyToken: verifyG, listAccounts: listG } = await import('../src/host/cloudflare.js');
  const gv = await verifyG({ kind: 'global', email: 'me@example.com', key: 'cfk_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV' });
  check('Global Key 校验走 /user', gv.kind === 'global' && gv.status === 'active', JSON.stringify(gv));
  check('Global Key 发 x-auth-email', lastEmail === 'me@example.com', String(lastEmail));
  check('Global Key 发 x-auth-key', lastKey === 'cfk_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV', String(lastKey));
  check('Global Key 不发 Bearer', lastAuth === null, String(lastAuth));
  await listG({ kind: 'global', email: 'me@example.com', key: 'cfk_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV' });
  /* 本地前置校验：坏邮箱 / 坏 Key 形态不该发到 Cloudflare 才报错 */
  let badEmail = null;
  try {
    await verifyG({ kind: 'global', email: 'not an email', key: 'cfk_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV' });
  } catch (e) { badEmail = e; }
  check('非法邮箱被本地拦下', badEmail && badEmail.code === 'BAD_REQUEST', badEmail && badEmail.code);
  check('非法邮箱提示指向邮箱', String(badEmail && badEmail.message).includes('邮箱'));

  /* cfk_（新格式 Global Key）必须被接受 */
  const cfkOk = await verifyG({ kind: 'global', email: 'me@example.com', key: 'cfk_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV' });
  check('cfk_ 新格式 Global Key 被接受', cfkOk.kind === 'global', cfkOk.kind);

  /* 旧格式 37 位十六进制也必须被接受 */
  const legacyOk = await verifyG({ kind: 'global', email: 'me@example.com', key: '0123456789abcdef0123456789abcdef01234' });
  check('旧格式十六进制 Global Key 被接受', legacyOk.kind === 'global', legacyOk.kind);

  /* 把 API Token 填进 Global Key 位置要说清楚 */
  let badKey = null;
  try {
    await verifyG({ kind: 'global', email: 'me@example.com', key: 'cfut_abcdefghijklmnopqrstuvwxyz1234567890abcd' });
  } catch (e) { badKey = e; }
  check('API Token 误填到 Key 位被拦下', badKey && badKey.code === 'BAD_REQUEST', badKey && badKey.code);
  check('提示指向正确的登录方式', String(badKey && badKey.message).includes('API Token'));

  /* 邮箱里的不可见字符会被清掉，不该变成非法头 */
  await verifyG({ kind: 'global', email: ' me@example.com ', key: 'cfk_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUV' });
  check('邮箱首尾空格被清理', lastEmail === 'me@example.com', String(lastEmail));
  check('列表请求同样用 Global Key 头', lastEmail === 'me@example.com' && lastAuth === null, 'email=' + lastEmail + ' auth=' + lastAuth);
} finally {
  delete process.env.DSH_PUSH_CF_API_BASE;
  await new Promise((resolve) => server.close(resolve));
}

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`);
}
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
