/**
 * 勘察：把元包 Host 类按方法切开，标出每个方法属于哪个模块。
 *
 * 只读，不改任何东西。输出一张精确的行号表，供迁移脚本使用。
 */
import { readFileSync } from 'node:fs';

const FILE = 'src/host/index.js';
const lines = readFileSync(FILE, 'utf8').split('\n');

/** 找方法声明行（2 空格缩进，`name(...) {` 或 `#name(...) {`）。 */
function methodStarts() {
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^ {2}(async )?(#?)([A-Za-z_$][\w$]*)\([^)]*\)\s*\{\s*$/.exec(lines[i]);
    if (m) out.push({ line: i + 1, index: i, name: m[3], isPrivate: m[2] === '#' });
  }
  return out;
}

/** 方法结束行：从声明往下，第一个 `  }` 且它是该缩进层唯一闭合。 */
function methodEnd(startIndex) {
  // 用花括号配平，起点取声明行的 `{`
  let depth = 0;
  for (let i = startIndex; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) return i + 1;
      }
    }
  }
  return lines.length;
}

const starts = methodStarts();
const methods = starts.map((s, k) => {
  const end = methodEnd(s.index);
  // 往上吃掉 JSDoc
  let head = s.line;
  let j = s.index - 1;
  while (j >= 0 && lines[j].trim() === '') j -= 1;
  if (j >= 0 && lines[j].trim().endsWith('*/')) {
    let k2 = j;
    while (k2 >= 0 && !lines[k2].trim().startsWith('/**')) k2 -= 1;
    if (k2 >= 0) head = k2 + 1;
  }
  return { name: s.name, isPrivate: s.isPrivate, from: head, to: end };
});

/** 归类。 */
function owner(m) {
  const n = m.name;
  if (/^(repo|release|contributions|notification)/.test(n)) return 'github';
  if (/^(local|push|runner|secrets|scrub|requireAccount|touch|tokenForRemote|githubHttpsToken|runnerAndSecrets|pickRemote|resolvePushTarget|safeRemotes|remoteRepo|remoteForRepo|toolReleaseTarget)/.test(n)) return 'git';
  if (/^npm/.test(n)) return 'npm';
  if (/cloudflare|Cloudflare/.test(n)) return 'cloudflare';
  if (/^review/.test(n)) return 'review';
  return 'core';
}

const groups = {};
for (const m of methods) {
  const o = owner(m);
  (groups[o] ||= []).push(m);
}

for (const [o, list] of Object.entries(groups)) {
  console.log(`\n=== ${o} (${list.length}) ===`);
  for (const m of list) {
    console.log(`  ${String(m.from).padStart(5)}-${String(m.to).padStart(5)}  ${m.isPrivate ? '#' : ' '}${m.name}`);
  }
}

// 存一份给迁移脚本用
import { writeFileSync } from 'node:fs';
writeFileSync('_methods.json', JSON.stringify(methods, null, 1), 'utf8');
console.log('\n已写出 _methods.json');
