/**
 * 聚合包自检。
 *
 * 本包是纯依赖容器，测试面从「711 项行为断言」收窄为「聚合声明正确」：
 *
 *   1. dependencies 五个子包齐全，版本 ^3.0.0；
 *   2. 不含旧单体的实现文件（src/、client.js 不应再出现在 files 里）；
 *   3. index.js 是无副作用的 no-op 聚合入口（inject 为空、apply 不挂载）；
 *   4. patch 的 id 与五个子包的 id 不冲突；
 *   5. dsh.bundle 声明仍在（缺了它就不会被当作 bundle 选中）。
 *
 * Run: node tests/verify-aggregate.mjs
 */
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const index = readFileSync(join(root, 'index.js'), 'utf8');
const patch = readFileSync(join(root, 'cordis.patch.yml'), 'utf8');

/* ---- 1. 五个子包齐全，版本 ^3.0.0 ---- */
const EXPECTED = ['dsh-devdock-core', 'dsh-devdock-github', 'dsh-devdock-npm',
  'dsh-devdock-cloudflare', 'dsh-devdock-review'];
const deps = pkg.dependencies || {};
for (const name of EXPECTED) {
  check('依赖声明 ' + name, typeof deps[name] === 'string', deps[name]);
  check('版本范围 ' + name + ' = ^3.0.0', deps[name] === '^3.0.0', deps[name]);
}
const extra = Object.keys(deps).filter((n) => !EXPECTED.includes(n));
check('没有多余的依赖', extra.length === 0, extra.join(', '));

/* ---- 2. 不含旧单体实现 ---- */
check('files 里没有 src', !(pkg.files || []).includes('src'), 'files 含 src');
check('files 里没有 client.js', !(pkg.files || []).includes('client.js'), 'files 含 client.js');
check('exports 不暴露 ./client', !Object.prototype.hasOwnProperty.call(pkg.exports || {}, './client'));
check('dsh 里没有 client 声明', !pkg.dsh || !pkg.dsh.client, '仍有 dsh.client');

/* ---- 3. index.js 是 no-op 聚合入口 ---- */
check('inject 为空', /\bexport const inject = \[\]/.test(index));
/* 注释里提到子包如何注册，不算「本包自己挂载」。只看实际语句。 */
check('apply 不挂载任何服务', !/ctx\.plugin\(|ctx\.effect\(/.test(index));
check('仍导出 apply', /\bexport async function apply\(/.test(index));

/* ---- 4. patch id 不与子包冲突 ---- */
const SUB_IDS = ['push', 'push-github', 'push-npm', 'push-cloudflare', 'push-review'];
const ownId = /id:\s*(push-aggregate)/.exec(patch)?.[1];
check('patch id 是 push-aggregate', ownId === 'push-aggregate', ownId);
check('id 不与任何子包冲突', ownId !== undefined && !SUB_IDS.includes(ownId),
  'id 撞了子包 ' + SUB_IDS.filter((s) => s === ownId).join(','));
check('patch 只插一行', (patch.match(/^\s*- id:/gm) || []).length === 1);

/* ---- 5. 仍是合法 bundle ---- */
check('dsh.bundle.patch 声明保留', pkg.dsh?.bundle?.patch === './cordis.patch.yml');
check('name 仍是 dsh-devdock', pkg.name === 'dsh-devdock', pkg.name);
check('版本是 3.0.0', pkg.version === '3.0.0', pkg.version);

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`);
}
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
