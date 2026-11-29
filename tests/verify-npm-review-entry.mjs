/**
 * 三处 npm 面板的审查入口与目录选择。
 *
 * 两个真实反馈：
 *  1. 找不到 agent 审查入口 —— 它当时只藏在「包管理弹窗」里，而工作区
 *     标签页显示的是「这个项目」，根本没有弹窗可开。
 *  2. 发布页显示「需要选择工作区」，却没有选择控件。
 *
 * 审查独立成插件后，入口形状变了：不再各面板自己维护 reviewOpen /
 * reviewCap，而是统一用一个 `<ReviewEntry>`——它内部探测能力，在场给真
 * 按钮、缺席给灰入口。所以断言也换成这条：
 *
 *   - 每处都有 ReviewEntry（而不是各自一套状态）
 *   - 声明了该用哪个对话框（npm 面板都用 NpmDialog）
 *   - 入口只有一份（没有既渲染按钮又渲染灰条的双入口）
 *
 * Run: node tests/verify-npm-review-entry.mjs
 */
import { readFileSync } from 'node:fs';

const src = readFileSync('client.js', 'utf8');
const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });

/** 切出一个组件的函数体。 */
function componentBody(name) {
  const start = src.indexOf('function ' + name + '(props) {');
  if (start < 0) return '';
  const end = src.indexOf('\n}\n', start);
  return end > start ? src.slice(start, end) : '';
}

/* ---- 1. 三处面板都有审查入口 ---- */
{
  const panels = ['NpmSearchPanel', 'NpmSection', 'NpmProjectPanel'];
  for (const name of panels) {
    const body = componentBody(name);
    check(name + ' 存在', body !== '');
    check(name + ' 使用统一的 ReviewEntry', body.includes('h(ReviewEntry,'));
    check(name + ' 声明用 npm 对话框', body.includes("dialog: 'NpmDialog'"));
    /* 不再各自维护打开状态：状态归 ReviewEntry 自己。 */
    check(name + ' 不再自己维护 reviewOpen',
      !body.includes('setReviewOpen'), '残留 setReviewOpen');
    check(name + ' 不再自己探测能力',
      !body.includes("useCapability('review')"), '残留 useCapability');
  }
}

/* ---- 2. 入口只有一份：不会再出现「按钮 + 灰条」并存 ---- */
{
  check('ReviewEntry 内部做了能力探测', (() => {
    const body = componentBody('ReviewEntry');
    return body.includes("useCapability('review')") && body.includes('FeatureMissing');
  })());
  check('ReviewEntry 缺席时渲染灰入口（不是死按钮）', (() => {
    const body = componentBody('ReviewEntry');
    // 缺席分支必须直接 return FeatureMissing，而不是渲染一个按钮
    return /if \(!Dialog\) \{\s*return h\(FeatureMissing/.test(body);
  })());
  check('ReviewEntry 在场时才渲染按钮', (() => {
    const body = componentBody('ReviewEntry');
    return /h\(Btn,/.test(body) && body.indexOf('h(Btn,') > body.indexOf('if (!Dialog)');
  })());
}

/* ---- 3. 灰入口可点击并提示安装 ---- */
{
  check('FeatureMissing 不再是无反应的死按钮', (() => {
    const body = componentBody('FeatureMissing');
    return !/disabled: true/.test(body) && body.includes('onClick');
  })());
  check('FeatureMissing 点击后展开安装命令', (() => {
    const body = componentBody('FeatureMissing');
    return body.includes('shown') && body.includes("'npm i ' + props.packageName");
  })());
  check('灰入口有安装提示文案', src.includes('reviewNeedPlugin'));
}

/* ---- 4. 目录选择：三处都能选 ---- */
{
  const panels = ['NpmSearchPanel', 'NpmSection', 'NpmProjectPanel'];
  for (const name of panels) {
    const body = componentBody(name);
    check(name + ' 使用 useNpmDir', body.includes('useNpmDir('));
    check(name + ' 有目录控件', body.includes('NpmDirBar'));
  }

  check('NpmDirBar 组件存在', src.includes('function NpmDirBar('));
  check('useNpmDir 组件存在', src.includes('function useNpmDir('));
  check('目录选择调用官方 uiWorkspace', src.includes("ctx.get('uiWorkspace')"));
  check('目录持久化到偏好', src.includes("writeViewPref('npmDir'"));
}

/* ---- 5. 发布行不再只显示「需要选择工作区」 ---- */
{
  const body = componentBody('NpmPublishRow');
  check('发布行自己解析目录', body.includes('useNpmDir('));
  check('发布行有目录条', body.includes('NpmDirBar'));
  check('发布行不再只是干瘪提示',
    !/const cwd = props\.cwd \|\| '';[\s\S]{0,80}?npmPublishNeedWorkspace/.test(body));
}

/* ---- 6. 工作区面板没目录时给选择入口，而不是一句提示 ---- */
{
  const body = componentBody('NpmProjectPanel');
  check('没目录时提供选择入口',
    /cwd === ''[\s\S]{0,400}?NpmDirBar/.test(body));
}

/* ---- 7. 三处共用同一个目录偏好（不会各记各的） ---- */
{
  const occurrences = (src.match(/useNpmDir\(/g) || []).length;
  check('三处面板都通过 useNpmDir 取目录', occurrences >= 4, occurrences + ' 处调用');

  const defs = (src.match(/function useNpmDir\(/g) || []).length;
  check('只有一个 useNpmDir 实现', defs === 1, defs + ' 处定义');

  const useStart = src.indexOf('function useNpmDir(');
  const useEnd = src.indexOf('\n}\n', useStart);
  const useBody = useStart >= 0 && useEnd > useStart ? src.slice(useStart, useEnd) : '';
  const writes = (src.match(/writeViewPref\('npmDir'/g) || []).length;
  const writesInside = (useBody.match(/writeViewPref\('npmDir'/g) || []).length;
  check('目录偏好只在 useNpmDir 内写入', writes === writesInside,
    writes + ' 总写入 / ' + writesInside + ' 在 useNpmDir 内');
}

/* ---- 8. 文案齐全 ---- */
{
  check('目录相关文案', src.includes('npmNoDirYet: "还没有选择目录"'));
  check('审查摘要文案', src.includes('npmReviewSummary'));
  check('中英双语', src.includes('npmNoDirYet: "No folder selected"'));
}

/* ---- 9. 包管理弹窗的发布页 ---- */
{
  const body = componentBody('NpmPackageModal');
  check('发布弹窗存在', body !== '');
  check('发布弹窗自己解析目录', body.includes('useNpmDir('));
  check('发布弹窗的发布页有目录条', body.includes('NpmDirBar'));
  check('发布弹窗有审查入口', body.includes('h(ReviewEntry,'));
  check('不再只有一句「需要选择工作区」',
    !/!cwd\s*\n?\s*\? h\('div', \{ className: 'dsh-push-error' \}, t\('npmPublishNeedWorkspace'\)\)/.test(body));
}

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  const state = c.ok ? 'ok  ' : 'FAIL';
  console.log(state + ' ' + c.label + (c.detail ? ' - ' + c.detail : ''));
}
console.log('\n' + (checks.length - failed) + ' passed, ' + failed + ' failed');
process.exit(failed === 0 ? 0 : 1);
