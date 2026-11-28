/**
 * Cloudflare 客户端接线与 agent 工具的行为测试。
 *
 * 验证：PLATFORMS 含 cloudflare、PlatformMark 路由到 CloudflareMark、
 * 三个入口各有 cloudflare 分支、cloudflare 工具 schema 只用宿主支持的子集、
 * action 枚举与实现一一对应、危险删除操作不暴露给 agent。
 *
 * Run: node tests/verify-cloudflare-tool.mjs
 */
import { readFileSync } from 'node:fs';

const client = readFileSync('client.js', 'utf8');
const host = readFileSync('src/host/index.js', 'utf8');

const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });

/* ---- 1. 平台接线 ---- */
{
  check('PLATFORMS 含 cloudflare', client.includes("{ id: 'cloudflare', label: 'Cloudflare' }"));
  check('PlatformMark 路由到 CloudflareMark',
    client.includes("if (id === 'cloudflare') return h(CloudflareMark, { size });"));
  check('存在 CloudflareMark 组件', client.includes('function CloudflareMark('));
  check('设置页有 cloudflare 分支', client.includes("if (platform === 'cloudflare')"));
  check('设置页用 CloudflareSection', client.includes('h(CloudflareSection, { ctx })'));
  check('左栏用 CloudflarePanel', client.includes('h(CloudflarePanel, {'));
  check('工作区标签页用 CloudflareWorkspaceTab', client.includes('h(CloudflareWorkspaceTab, {'));
  check('存在概览卡', client.includes('function CloudflareOverviewCard('));
}

/* ---- 2. cloudflare 工具 schema 只用宿主子集 ---- */
{
  const code = host
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
  check('无 type 数组', (code.match(/type:\s*\[/g) || []).length === 0);
  check('无 anyOf', (code.match(/\banyOf\s*:/g) || []).length === 0);
  check('无 allOf', (code.match(/\ballOf\s*:/g) || []).length === 0);

  // CF_TOOL_PARAMETERS 里的 action enum 与 cloudflareToolCall 的 case 一一对应。
  const cfEnumBlock = host.slice(
    host.indexOf('const CF_TOOL_PARAMETERS'),
    host.indexOf('const CF_TOOL_OUTPUT_SCHEMA'),
  );
  const enumMatch = /enum: \[([^\]]+)\]/.exec(cfEnumBlock);
  check('cloudflare action enum 存在', Boolean(enumMatch));
  const declared = enumMatch
    ? enumMatch[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean)
    : [];

  const callStart = host.indexOf('async cloudflareToolCall');
  const callEnd = host.indexOf('/* ---------------- repository information', callStart);
  const callBody = callEnd > callStart ? host.slice(callStart, callEnd) : host.slice(callStart);
  const handled = [...callBody.matchAll(/case '([a-z_]+)': \{/g)].map((m) => m[1]);

  const missing = handled.filter((n) => !declared.includes(n));
  check('每个 action 都在 enum 里', missing.length === 0, missing.join(','));
  const extra = declared.filter((n) => !handled.includes(n));
  check('每个 enum 都有实现', extra.length === 0, extra.join(','));

  check('工具名是 cloudflare', host.includes("name: 'cloudflare'"));
}

/* ---- 3. 危险操作不暴露给 agent ---- */
{
  // cloudflareToolCall 不应包含 workers/delete 或 projects/delete 的 case。
  const callStart = host.indexOf('async cloudflareToolCall');
  const callEnd = host.indexOf('/* ---------------- repository information', callStart);
  const callBody = callEnd > callStart ? host.slice(callStart, callEnd) : host.slice(callStart);
  check('agent 不直接执行删除 Worker',
    !callBody.includes('cloudflareWorkerDelete') && !callBody.includes("case 'delete'"));
  check('agent 不直接执行删除 Pages 项目', !callBody.includes('cloudflareProjectDelete'));
  // 删除操作需要 confirm:true 的门禁仍在 host 方法上。
  check('删除 Worker 需要 confirm', host.includes("optionalBool(body.confirm, false) !== true"));
  check('删除 Pages 项目需要 confirm',
    host.includes("删除 Pages 项目") && host.includes('confirm: true'));
}

/* ---- 4. 路由齐全 ---- */
{
  const routes = [
    // 账号
    "get('/cf/accounts'", "post('/cf/account'", "post('/cf/account/remove'",
    "post('/cf/account/active'", "post('/cf/account/select'", "get('/cf/accounts/list'",
    // 资源
    "get('/cf/projects'", "post('/cf/projects/create'", "post('/cf/projects/delete'",
    "get('/cf/workers'", "post('/cf/workers/delete'",
    "get('/cf/zones'", "get('/cf/routes'",
    // 部署
    "get('/cf/detect'", "post('/cf/deploy'", "post('/cf/review'",
    "get('/cf/projects/deployments'", "post('/cf/projects/rollback'",
    "post('/cf/projects/deployments/delete'",
    // 域名与 DNS
    "get('/cf/zones/detail'", "get('/cf/dns'", "post('/cf/dns/create'",
    "post('/cf/dns/update'", "post('/cf/dns/delete'",
    "post('/cf/zones/purge'", "post('/cf/zones/development'",
    // 环境变量与路由
    "get('/cf/projects/env'", "post('/cf/projects/env'",
    "post('/cf/routes/create'", "post('/cf/routes/delete'",
    // 初始化与仪表盘
    "post('/cf/worker/init'", "get('/cf/usage'", "get('/cf/dashboard'",
  ];
  for (const r of routes) {
    check('路由存在 ' + r, host.includes(r), r);
  }
}

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`);
}
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
