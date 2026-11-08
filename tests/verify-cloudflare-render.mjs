/**
 * Cloudflare 三个界面的真实渲染冒烟。
 *
 * verify-platform 只覆盖 github/npm 分支；Cloudflare 的组件此前没被真正
 * 渲染过，所以「切到 Cloudflare 就白屏 / 报错」这类问题只能靠这里抓。
 *
 * Run: node tests/verify-cloudflare-render.mjs
 */
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = readFileSync('client.js', 'utf8');
const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });

/** 迷你 React：记录元素树，不执行副作用。 */
function makeReact() {
  return {
    createElement(type, props, ...children) { return { $$el: true, type, props: props || {}, children }; },
    Fragment: 'Fragment',
    memo: (fn) => fn,
    forwardRef: (fn) => fn,
    useState(initial) {
      const value = typeof initial === 'function' ? initial() : initial;
      return [value, () => {}];
    },
    useReducer: (r, i) => [i, () => {}],
    useEffect: () => {}, useLayoutEffect: () => {}, useInsertionEffect: () => {},
    useMemo: (fn) => { try { return fn(); } catch { return undefined; } },
    useCallback: (fn) => fn,
    useRef: (v) => ({ current: v ?? null }),
    useContext: () => ({}),
    useId: () => 'id',
    createContext: (v) => ({ Provider: 'P', Consumer: 'C' }),
    Children: { map: (x) => x, toArray: (x) => x },
    isValidElement: (x) => Boolean(x && x.$$el),
  };
}

/** 装载 bundle 并返回注册项；fetch 返回可控数据。 */
function load(fetchImpl) {
  let captured = null;
  const registered = [];
  const store = new Map();
  const styleEl = { dataset: {}, style: {}, textContent: '', appendChild: () => {}, remove: () => {} };
  const document = {
    head: { appendChild: () => {} }, body: { appendChild: () => {} },
    documentElement: { appendChild: () => {}, style: {} },
    createElement: () => styleEl, getElementById: () => null, querySelector: () => null,
    addEventListener: () => {},
  };
  const ctx = {
    get: () => undefined,
    inject: (d, cb) => { if (typeof cb === 'function') cb(ctx, {}); },
    effect: () => {}, on: () => {},
    logger: { warn: () => {}, error: () => {}, info: () => {}, debug: () => {} },
    slots: {
      inject: (k, cb) => { try { cb(); } catch { /* ignore */ } },
      register: (options, component) => { registered.push({ options, component }); return () => {}; },
      registerFactory: () => () => {},
    },
  };
  const React = makeReact();
  const sandbox = {
    window: {
      __ModuleLoader__: { load: (e) => { captured = e; } },
      localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
      open: () => {},
    },
    document,
    navigator: { userAgent: 'node', language: 'zh-CN' },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
    fetch: fetchImpl,
    console, setTimeout, clearTimeout, setInterval, clearInterval,
    require: (id) => (id === 'react' ? React : new Proxy({}, { get: () => undefined })),
    module: { exports: {} }, exports: {},
  };
  const context = vm.createContext(sandbox);
  context.globalThis = context;
  vm.runInContext(src, context, { filename: 'client.js' });
  const exported = captured.factory(sandbox.require);
  exported.apply(ctx, {});
  return { registered, React };
}

/** 递归渲染并收集 ReferenceError / TypeError。 */
function renderTree(node, depth, out, props) {
  if (node == null || depth > 18) return;
  if (Array.isArray(node)) { for (const c of node) renderTree(c, depth + 1, out, props); return; }
  if (typeof node === 'function') {
    try { renderTree(node(props), depth + 1, out, props); } catch (e) {
      if (/^(ReferenceError|TypeError)$/.test(String(e && e.name))) out.push(`${e.name}: ${e.message}`);
    }
    return;
  }
  if (typeof node !== 'object' || !node.$$el) return;
  if (typeof node.type === 'function') {
    try { renderTree(node.type(Object.assign({}, props, node.props)), depth + 1, out, props); } catch (e) {
      if (/^(ReferenceError|TypeError)$/.test(String(e && e.name))) out.push(`${e.name}: ${e.message}`);
    }
    return;
  }
  for (const c of node.children || []) renderTree(c, depth + 1, out, props);
}

/* 成功场景：三个接口都返回数据。 */
const okFetch = async (path) => {
  let data = {};
  if (path.includes('/cf/accounts/list')) data = { items: [{ id: 'acct1', name: '我的账户' }], activeAccountId: 'acct1' };
  else if (path.includes('/cf/accounts')) data = { accounts: [{ id: 'cf:1', login: '我的账号', accountName: '我的账户' }], activeId: 'cf:1' };
  else if (path.includes('/cf/overview')) data = { accountId: 'acct1', pages: { count: 2, items: [] }, workers: { count: 1, items: [] }, zones: { count: 3, items: [] }, warnings: [] };
  else if (path.includes('/cf/projects')) data = { items: [{ name: 'my-site', latestUrl: 'https://x.pages.dev', repoOwner: 'o', repoName: 'r' }], accountId: 'acct1' };
  else if (path.includes('/cf/workers')) data = { items: [{ name: 'hello', modifiedOn: new Date().toISOString() }], accountId: 'acct1' };
  else if (path.includes('/cf/zones')) data = { items: [{ id: 'z1', name: 'example.com', status: 'active' }], accountId: 'acct1' };
  else if (path.includes('/cf/detect')) data = { kind: { dir: '/x/dist', type: 'pages' } };
  return { ok: true, status: 200, json: async () => ({ ok: true, data }) };
};

{
  const { registered } = load(okFetch);
  const props = {
    ctx: {}, visible: true, active: false, size: 16, open: true,
    scope: { cwd: '/repo' },
    platform: 'cloudflare',
  };
  const out = [];
  for (const entry of registered) renderTree(entry.component, 0, out, props);
  const unique = [...new Set(out)];
  check('Cloudflare 三个界面渲染无 Reference/TypeError', unique.length === 0, unique.join(' | '));
}

/* 无账号场景：NO_ACCOUNT 要走引导，不能抛错。 */
const noAccountFetch = async () => ({
  ok: false, status: 401,
  json: async () => ({ ok: false, error: { code: 'NO_ACCOUNT', message: '还没有登录 Cloudflare。' } }),
});
{
  const { registered } = load(noAccountFetch);
  const out = [];
  for (const entry of registered) renderTree(entry.component, 0, out, { ctx: {}, scope: { cwd: '/repo' }, platform: 'cloudflare' });
  const unique = [...new Set(out)];
  check('无账号时不抛错', unique.length === 0, unique.join(' | '));
}

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`);
}
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
