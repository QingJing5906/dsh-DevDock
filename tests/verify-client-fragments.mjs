/**
 * 客户端单文件的切片一致性。
 *
 * 客户端交付物必须是一个自包含 IIFE（宿主的模块表只按包名解析，同包内
 * 不能 `require('./x.js')`），但 13000 行放在一个文件里没法分工维护。
 * 所以仓库里按职责拆成 `src/client/*.js`，由 `scripts/build-client.mjs`
 * 拼成 `client.js`。
 *
 * 这里守的是那条链上最容易断的地方：**有人直接改了 client.js**。那样片段
 * 与产物就分叉了，下一次构建会把他的改动悄悄冲掉。
 *
 * Run: node tests/verify-client-fragments.mjs
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'src', 'client');
const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });

check('src/client 存在', existsSync(SRC) && statSync(SRC).isDirectory());

const names = existsSync(SRC)
  ? readdirSync(SRC).filter((name) => name.endsWith('.js')).sort()
  : [];
check('至少有一个片段', names.length > 0, `${names.length} 个片段`);

/* 文件名前缀是拼接顺序，也就是语义顺序：两位数字，留出插空余量。 */
const badNames = names.filter((name) => !/^\d{2}-[a-z0-9-]+\.js$/.test(name));
check('片段名都是 NN-name.js', badNames.length === 0, badNames.join(', '));

const texts = names.map((name) => readFileSync(join(SRC, name), 'utf8'));

const notNewline = names.filter((name, i) => !texts[i].endsWith('\n'));
check('每个片段都以换行结尾', notNewline.length === 0, notNewline.join(', '));

const leadingBlank = names.filter((name, i) => texts[i].startsWith('\n'));
check('没有片段以空行开头', leadingBlank.length === 0, leadingBlank.join(', '));

/* 片段共享同一个函数作用域，写成 ES 模块会在拼接后语法错误。 */
const moduleSyntax = names.filter((name, i) => /^\s*(?:import|export)\s/m.test(texts[i]));
check('片段里没有 import/export', moduleSyntax.length === 0, moduleSyntax.join(', '));

/**
 * 同名 **模块级函数/类** 声明的检查。
 *
 * 整个客户端是一个作用域，同一层里两份 `function foo` 不会报错：后声明的
 * 那份会静默覆盖前一份。历史上 `copyText` 就踩过——一份返回布尔值、一份
 * 返回 undefined，调用方按布尔判断，于是「复制」永远提示失败，而且两边都
 * 没有任何报错。这类缺陷只有静态检查能抓。
 *
 * 只查 `function`/`class`，不查 `const`：同名变量在不同函数里各有一份是
 * 正常的局部遮蔽，同名函数声明在模块层则是真的互相覆盖。
 *
 * 作用域靠缩进判断。片段之间的模块级缩进不一致（有的 0、有的 4），所以
 * 每个片段单独取「它自己第一个函数/类声明的缩进」当作模块级缩进，比它更
 * 深的都是嵌套作用域。
 */
function moduleIndentOf(text) {
  for (const line of text.split('\n')) {
    const hit = /^(\s*)(?:async\s+)?(?:function|class)\s+[A-Za-z_$][\w$]*/.exec(line);
    if (hit) return hit[1].length;
  }
  return 0;
}

function collectModuleFns(text, file) {
  const indent = moduleIndentOf(text);
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const hit = /^(\s*)(?:async\s+)?(?:function|class)\s+([A-Za-z_$][\w$]*)/.exec(lines[i]);
    if (hit && hit[1].length === indent) out.push({ name: hit[2], file, line: i + 1 });
  }
  return out;
}

const decls = names.flatMap((name, i) => collectModuleFns(texts[i], name));
const byName = new Map();
for (const d of decls) {
  if (!byName.has(d.name)) byName.set(d.name, []);
  byName.get(d.name).push(d);
}
const dupes = [...byName.entries()].filter(([, list]) => list.length > 1);
check('没有重复的模块级函数/类声明', dupes.length === 0,
  dupes.map(([n, list]) => `${n} @ ${list.map((d) => `${d.file}:${d.line}`).join(', ')}`).join(' | '));

const assembled = texts.join('');
const target = join(root, 'client.js');
check('client.js 存在', existsSync(target));

if (existsSync(target)) {
  const current = readFileSync(target, 'utf8');
  if (current !== assembled) {
    const a = current.split('\n');
    const b = assembled.split('\n');
    let line = 0;
    while (line < a.length && line < b.length && a[line] === b[line]) line += 1;
    check('client.js 与片段拼接一致', false,
      `首个差异在第 ${line + 1} 行；改片段后运行 node scripts/build-client.mjs`);
  } else {
    check('client.js 与片段拼接一致', true, `${assembled.length} 字符`);
  }

  /* 切片只做搬运，不允许顺手改语义：产物仍必须是一个 IIFE。 */
  const loads = current.match(/window\.__ModuleLoader__\.load\(/g) || [];
  check('client.js 只注册一次', loads.length === 1, `${loads.length} 次`);
  check('client.js 是单文件 IIFE（无同包 require）',
    !/require\(\s*['"]\.\//.test(current));

  /* 加载器按包名索引 client 模块，id 与 package.json 名称不一致时三个界面
   * 会全部消失，而 Host 侧仍然显示已启用——所以这里必须钉住。 */
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8').replace(/^\uFEFF/, ''));
  const idMatch = /id:\s*'([^']+)'/.exec(current);
  check('加载器 id 与包名一致', Boolean(idMatch) && idMatch[1] === pkg.name,
    `${idMatch && idMatch[1]} vs ${pkg.name}`);
}

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`);
}
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
