/**
 * `copyText` 必须如实回报成功与否。
 *
 * 这是一个真实存在过的缺陷的回归测试：客户端里曾有两份 `copyText`
 * 定义，后声明的（静默返回 undefined 的那份）覆盖了先前返回布尔值的
 * 那份，于是所有「复制」按钮永远提示「复制失败」——而两份代码本身都
 * 没错，错的只是重名。见 tests/verify-client-fragments.mjs 里的重名检查。
 *
 * 这里直接从片段里抽出那份唯一的实现来跑，覆盖三条路径：
 *   1. 有 navigator.clipboard → true
 *   2. 没有剪贴板 API、execCommand 成功 → true
 *   3. 两条路都不行 → false
 *
 * Run: node tests/verify-copy-text.mjs
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'src', 'client');
const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });

/** 抽出唯一的 copyText 源码；有多份就直接算失败。 */
function extractCopyText() {
  const files = readdirSync(SRC).filter((name) => name.endsWith('.js')).sort();
  const found = [];
  for (const name of files) {
    const text = readFileSync(join(SRC, name), 'utf8');
    const start = text.indexOf('async function copyText(text) {');
    if (start < 0) continue;
    // 从起点开始按花括号配平，取到函数结束。
    let depth = 0;
    let end = -1;
    for (let i = text.indexOf('{', start); i < text.length; i += 1) {
      if (text[i] === '{') depth += 1;
      else if (text[i] === '}') {
        depth -= 1;
        if (depth === 0) { end = i + 1; break; }
      }
    }
    found.push({ file: name, source: end > start ? text.slice(start, end) : '' });
  }
  return found;
}

const defs = extractCopyText();
check('copyText 只有一份定义', defs.length === 1,
  defs.map((d) => d.file).join(', ') || '一份都没找到');
check('取到了函数体', defs.length === 1 && defs[0].source.length > 100,
  defs[0] ? defs[0].source.length + ' 字符' : '');

/** 在给定环境里跑一次 copyText，返回 { ok, result }。 */
async function run(source, env) {
  const sandbox = vm.createContext({
    navigator: env.navigator,
    document: env.document,
    String,
    Boolean,
    Promise,
  });
  const fn = vm.runInContext('(' + source + ')', sandbox, { filename: 'copyText.js' });
  return await fn('sample text');
}

if (defs.length === 1) {
  const source = defs[0].source;

  /* 1. 剪贴板可用：必须返回 true。 */
  let written = null;
  let got = await run(source, {
    navigator: { clipboard: { writeText: async (t) => { written = t; } } },
    document: undefined,
  });
  check('剪贴板可用时返回 true', got === true, String(got));
  check('真的把文本交给了剪贴板', written === 'sample text', String(written));

  /* 2. 没有剪贴板 API，但 execCommand 成功：也必须返回 true。 */
  let execCalls = 0;
  const textarea = {
    value: '', style: {}, select: () => {},
    remove: () => {},
  };
  got = await run(source, {
    navigator: {},
    document: {
      createElement: () => textarea,
      body: { appendChild: () => {} },
      execCommand: () => { execCalls += 1; return true; },
    },
  });
  check('无剪贴板 API 时走兜底并返回 true', got === true, String(got));
  check('兜底路径真的调用了 execCommand', execCalls === 1, `${execCalls} 次`);
  check('兜底写入了待复制文本', textarea.value === 'sample text', String(textarea.value));

  /* 3. 两条路都不行：返回 false，而不是 undefined。 */
  got = await run(source, {
    navigator: {},
    document: {
      createElement: () => { throw new Error('不支持的宿主'); },
      body: { appendChild: () => {} },
      execCommand: () => false,
    },
  });
  check('全部失败时返回 false（不是 undefined）', got === false, String(got));

  /* 4. 剪贴板抛错时不能把异常漏给调用方。 */
  got = await run(source, {
    navigator: { clipboard: { writeText: async () => { throw new Error('被拒绝'); } } },
    document: undefined,
  });
  check('剪贴板抛错时不向外抛异常', got === false, String(got));
}

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`);
}
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
