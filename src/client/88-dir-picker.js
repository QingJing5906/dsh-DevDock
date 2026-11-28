/* ───────────── Git 目录选择（工作区标签页） ───────────── */

/**
 * 目录条：显示当前 Git 面板指向哪个目录，并提供「选择目录 / 跟随会话」。
 *
 * 会话目录经常是「装了几个仓库的容器」，根目录没有 .git，Git 面板只会显示
 * 「不是仓库」。这条目录条把「换一个目录看」变成一次点击。
 *
 * @param {{dir: string, source: string, onPick: () => void, onClear: () => void,
 *   compact?: boolean}} props
 */
function DirPickerBar(props) {
  const dir = props.dir || '';
  const picked = props.source === 'picked';
  return h('div', { className: 'dsh-push-npm-dirbar' + (props.compact ? ' dsh-push-npm-dirbar--compact' : '') },
    h(Icon, { name: 'branch', size: 12 }),
    dir === ''
      ? h('span', { className: 'dsh-push-npm-dirbar-empty' }, t('gitDirNone'))
      : h('span', { className: 'dsh-push-npm-dirbar-path', title: dir }, dir),
    picked
      ? h('span', { className: 'dsh-push-pill dsh-push-pill--muted' }, t('gitDirPicked'))
      : null,
    h('span', { className: 'dsh-push-page-spacer' }),
    h(Btn, { mini: true, onClick: props.onPick },
      picked || dir === '' ? t('gitDirPick') : t('gitDirChange')),
    picked ? h(Btn, { mini: true, onClick: props.onClear }, t('gitDirReset')) : null);
}

/**
 * Git 标签页使用的目录：默认跟随会话，选过之后以选中的为准。
 * @param {object} ctx
 * @param {string} scopeDir
 * @returns {{dir: string, override: string, pick: () => Promise<string>,
 *   clear: () => void, source: 'scope'|'picked'|'none'}}
 */
function useTabDir(ctx, scopeDir) {
  const [own, setOwn] = useState(() => readViewPref('gitDir', ''));
  const dir = own !== '' ? own : (scopeDir || '');
  const source = own !== '' ? 'picked' : (scopeDir ? 'scope' : 'none');

  const pick = async () => {
    let chosen = null;
    try {
      const workspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : null;
      if (workspace && typeof workspace.pickDirectory === 'function') {
        chosen = await workspace.pickDirectory();
      }
    } catch { /* 用户取消或服务不可用 */ }
    if (typeof chosen === 'string' && chosen !== '') {
      setOwn(chosen);
      writeViewPref('gitDir', chosen);
      return chosen;
    }
    return '';
  };

  const clear = () => {
    setOwn('');
    writeViewPref('gitDir', '');
  };

  return { dir, override: own, pick, clear, source };
}

