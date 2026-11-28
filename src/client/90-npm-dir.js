/* ───────────── npm 目录选择（三处面板共用） ───────────── */

/**
 * 目录条：显示当前目录，或提示选一个。
 *
 * 发布与打包都依赖一个真实目录，但三处 npm 面板拿不到它的方式不同
 * （侧栏没有 scope、设置页没有 scope、工作区标签页有 scope）。
 * 这里统一成一个控件：有 dir 时显示路径，没有时给「选择目录」。
 *
 * @param {{ctx: object, dir: string, onPick: () => void, onClear?: () => void,
 *   compact?: boolean}} props
 */
function NpmDirBar(props) {
  const dir = props.dir || '';
  return h('div', { className: 'dsh-push-npm-dirbar' + (props.compact ? ' dsh-push-npm-dirbar--compact' : '') },
    h(Icon, { name: 'branch', size: 12 }),
    dir === ''
      ? h('span', { className: 'dsh-push-npm-dirbar-empty' }, t('npmNoDirYet'))
      : h('span', { className: 'dsh-push-npm-dirbar-path', title: dir }, dir),
    h('span', { className: 'dsh-push-page-spacer' }),
    h(Btn, { mini: true, onClick: props.onPick },
      dir === '' ? t('headerPickDirBig') : t('npmChangeDir')),
    dir !== '' && typeof props.onClear === 'function'
      ? h(Btn, { mini: true, onClick: props.onClear }, t('headerClearDir'))
      : null);
}

/**
 * 读取并持久化 npm 面板使用的目录。
 *
 * 工作区标签页有 scope 时以 scope 为准（它跟随当前会话），否则用用户
 * 在本面板里选过的值。这样三处行为一致，又不会互相打架。
 *
 * @param {object} ctx
 * @param {string} scopeDir 来自 props.scope 的目录，可能为空
 * @returns {{dir: string, pick: () => Promise<void>, clear: () => void}}
 */
function useNpmDir(ctx, scopeDir) {
  const [own, setOwn] = useState(() => readViewPref('npmDir', ''));
  const dir = scopeDir && scopeDir !== '' ? scopeDir : own;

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
      writeViewPref('npmDir', chosen);
    }
  };

  const clear = () => {
    setOwn('');
    writeViewPref('npmDir', '');
  };

  return { dir, pick, clear };
}

/** 一条「标签 : 值」的事实，用于包详情顶部。 *//** 一条「标签 : 值」的事实，用于包详情顶部。 */
function packageFact(label, value) {
  return h('span', { className: 'dsh-push-npm-fact', key: label },
    h('span', { className: 'dsh-push-npm-fact-label' }, label),
    h('span', { className: 'dsh-push-npm-fact-value' }, value));
}

/** 字节数 → 人类可读；未知时给破折号而不是 0B。 */
function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

/** 复制到剪贴板：统一走 25-utils.js 的 copyText，这里不再重复定义。 */

