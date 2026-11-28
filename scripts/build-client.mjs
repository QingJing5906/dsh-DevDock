/**
 * 把 `src/client/*.js` 片段按文件名顺序拼回 `client.js`。
 *
 * 为什么要拼而不是直接拆成多个模块：宿主客户端加载器只认包名级别的
 * 模块表，同一个包内不能 `require('./另一个文件')`（见 docs/CONTRIBUTING.md
 * 「客户端为什么是单文件」）。所以磁盘上按职责拆开方便维护，交付给宿主
 * 的仍然必须是**一个自包含的 IIFE**。
 *
 * 两条硬约束：
 *   1. 片段按文件名排序拼接，顺序即语义顺序——文件名前缀是 00/10/20…
 *      这样的两位数，插入新片段时留出空档；
 *   2. 拼接结果必须与仓库里的 `client.js` 完全一致，否则说明有人直接改了
 *      `client.js` 而没改片段。`--check` 用来在测试里卡住这种情况。
 *
 * 用法：
 *   node scripts/build-client.mjs           # 写出 client.js
 *   node scripts/build-client.mjs --check   # 只校验，不一致则退出码 1
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'src', 'client');
const OUT = join(root, 'client.js');

/** 片段一律是 `.js` 普通片段，不是 ES 模块：它们共享同一个函数作用域。 */
function fragments() {
  if (!existsSync(SRC)) throw new Error(`缺少片段目录：${SRC}`);
  const files = readdirSync(SRC).filter((name) => name.endsWith('.js')).sort();
  if (files.length === 0) throw new Error(`片段目录为空：${SRC}`);
  return files;
}

/**
 * 每个片段必须以换行结尾、不能以空行开头。末尾的空行是合法的——它正是
 * 两个小节之间的那一行空白，去掉反而会把函数粘在一起。
 */
function readFragment(name) {
  const text = readFileSync(join(SRC, name), 'utf8');
  if (!text.endsWith('\n')) throw new Error(`${name}: 文件必须以换行结尾`);
  if (text.startsWith('\n')) throw new Error(`${name}: 文件不能以空行开头`);
  return text;
}

const files = fragments();
const assembled = files.map(readFragment).join('');

if (process.argv.includes('--check')) {
  if (!existsSync(OUT)) {
    console.error('client.js 不存在：先运行 node scripts/build-client.mjs');
    process.exit(1);
  }
  const current = readFileSync(OUT, 'utf8');
  if (current !== assembled) {
    // 给出第一处差异的行号，否则 13000 行的文件根本没法定位。
    const a = current.split('\n');
    const b = assembled.split('\n');
    let line = 0;
    while (line < a.length && line < b.length && a[line] === b[line]) line += 1;
    console.error(`client.js 与 src/client 片段不一致，首个差异在第 ${line + 1} 行：`);
    console.error(`  client.js : ${JSON.stringify((a[line] ?? '<文件结束>').slice(0, 120))}`);
    console.error(`  片段拼接  : ${JSON.stringify((b[line] ?? '<文件结束>').slice(0, 120))}`);
    console.error('改片段后运行 node scripts/build-client.mjs 重新生成；不要直接手改 client.js。');
    process.exit(1);
  }
  console.log(`client.js 与 ${files.length} 个片段一致（${assembled.length} 字符）`);
  process.exit(0);
}

writeFileSync(OUT, assembled, 'utf8');
console.log(`已用 ${files.length} 个片段生成 client.js（${assembled.length} 字符）`);
