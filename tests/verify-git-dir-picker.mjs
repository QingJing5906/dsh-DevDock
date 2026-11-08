/**
 * Git 标签页的目录选择（本工作区场景的回归测试）。
 *
 * 背景：会话目录常常是「装了几个仓库的容器」——根目录没有 .git，真正的仓库
 * 在子目录里（这个工作区就是：根目录无 .git，仓库在 dsh-devdock/）。此前 Git
 * 面板只会显示「不是仓库」，用户没有任何补救入口。本测试钉住三件事：
 *
 *   1. 目录偏好有独立的存储键，不与会话目录混用；
 *   2. 「不是仓库」状态里确实出现了目录选择入口与说明；
 *   3. 选择后会覆盖会话目录，并能一键恢复「跟随会话」。
 *
 * Run: node tests/verify-git-dir-picker.mjs
 */
import { readFileSync } from 'node:fs';

const client = readFileSync('client.js', 'utf8');
const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });

/* ---- 1. 目录来源与偏好 ---- */
{
  check('存在 useTabDir 钩子', client.includes('function useTabDir(ctx, scopeDir)'));
  check('目录偏好使用独立键 gitDir', client.includes("readViewPref('gitDir', '')"));
  check('写入偏好也用同一键', client.includes("writeViewPref('gitDir', chosen)"));
  check('Git 目录不再直接等于 scope 目录',
    !client.includes("const cwd = (props.scope && (props.scope.repoRoot || props.scope.cwd)) || '';\n\n      const [status, setStatus]"),
    'scope 必须先经过 useTabDir');

  // 选了就覆盖，没选才跟随会话
  // DirPickerBar 定义在 useTabDir 之前，所以切片要从钩子开头切到它自己的结尾。
  const hookStart = client.indexOf('function useTabDir(ctx, scopeDir)');
  const hook = client.slice(
    hookStart,
    client.indexOf('\nfunction ', hookStart + 10),
  );
  check('选中目录优先于会话目录', /const dir = own !== '' \? own : \(scopeDir \|\| ''\)/.test(hook));
  check('source 区分 picked / scope / none',
    hook.includes("'picked'") && hook.includes("'scope'") && hook.includes("'none'"));
  check('clear 能把偏好清空（恢复跟随会话）', hook.includes("writeViewPref('gitDir', '')"));
  check('用宿主 uiWorkspace 的原生目录选择框',
    hook.includes("ctx.get('uiWorkspace')") && hook.includes('pickDirectory'));
}

/* ---- 2. 界面入口 ---- */
{
  check('存在目录条组件', client.includes('function DirPickerBar(props)'));
  check('「不是仓库」提示里给出补救说明', client.includes("t('tabNotRepoHint')"));
  // 空态与正常态各挂一次，保证任何状态下都能换目录
  const bars = (client.match(/h\(DirPickerBar, \{/g) || []).length;
  check('目录条在两种状态下都出现', bars === 2, `${bars} 处`);
  check('目录条提供选择动作', client.includes("t('gitDirPick')") || client.includes("t('gitDirChange')"));
  check('目录条提供恢复跟随会话', client.includes("t('gitDirReset')"));
}

/* ---- 3. 文案完整（zh / en 都要有） ---- */
{
  const zhStart = client.indexOf('zh: {');
  const enStart = client.indexOf('en: {');
  const zh = client.slice(zhStart, enStart);
  const enEnd = client.indexOf('errForbidden', enStart);
  const en = client.slice(enStart, enEnd);
  for (const key of ['tabNotRepoHint', 'gitDirPick', 'gitDirChange', 'gitDirReset', 'gitDirPicked', 'gitDirNone']) {
    check(`文案 ${key} 有中文`, new RegExp(`\\b${key}:`).test(zh));
    check(`文案 ${key} 有英文`, new RegExp(`\\b${key}:`).test(en));
  }
}

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`);
}
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
