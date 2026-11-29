/* ───────────── 可选功能探测（审查插件是否已安装） ───────────── */

/**
 * 能力总线的页面级键名。
 *
 * 必须与 `dsh-devdock-core/client.js` 里的完全一致：那是跨 bundle 的唯一
 * 契约。审查插件登记能力时写这个 Map，这里读它。
 *
 * **为什么不能直接 require 审查插件**：元包必须能在「没装审查插件」的情况
 * 下正常启动。`require('dsh-devdock-review/client')` 在没装时会抛
 * MODULE_NOT_FOUND，把整个客户端带下去。
 */
const CAPABILITY_BUS_KEY = '__DEVDOCK_CAPABILITIES_v1__';

/**
 * 读一项能力；没有就返回 null。
 *
 * @param {string} id
 * @returns {object|null}
 */
function readCapability(id) {
  try {
    if (typeof window === 'undefined') return null;
    const bus = window[CAPABILITY_BUS_KEY];
    if (!bus || !(bus.map instanceof Map)) return null;
    return bus.map.get(String(id)) || null;
  } catch (err) {
    return null;
  }
}

/** 订阅能力表变化（跨 bundle）。返回退订函数。 */
function subscribeCapabilities(listener) {
  try {
    if (typeof window === 'undefined') return () => {};
    const bus = window[CAPABILITY_BUS_KEY];
    if (!bus || !(bus.listeners instanceof Set)) return () => {};
    bus.listeners.add(listener);
    return () => { try { bus.listeners.delete(listener); } catch { /* 已移除 */ } };
  } catch (err) {
    return () => {};
  }
}

/**
 * 组件里查能力。
 *
 * 返回 `null` 代表「那个插件没装」。调用方**必须**给出可读的灰色入口，
 * 而不是静默隐藏——隐藏会让人以为功能被删了。
 *
 * @param {string} id
 * @returns {object|null}
 */
function useCapability(id) {
  const [value, setValue] = useState(() => readCapability(id));
  useEffect(() => subscribeCapabilities(() => setValue(readCapability(id))), [id]);
  return value;
}

/**
 * 「功能未安装」的灰色入口。
 *
 * 与内核导出的 `FeatureMissing` 同一套类名，所以两个包的灰入口长得一样。
 *
 * @param {{label: string, hint: string, packageName?: string}} props
 */
function FeatureMissing(props) {
  const [shown, setShown] = useState(false);
  return h('div', { className: 'dsh-push-featmissing' },
    h('button', {
      type: 'button',
      className: 'dsh-push-btn dsh-push-featmissing-btn',
      // 不禁用：点下去要展开安装命令，禁用按钮点了没反应等于坏了。
      'aria-disabled': 'true',
      title: props.hint,
      onClick: () => setShown(true),
    }, h(Icon, { name: 'plus', size: 12 }), props.label),
    h('div', { className: 'dsh-push-featmissing-hint' }, props.hint),
    props.packageName && shown
      ? h('code', { className: 'dsh-push-featmissing-pkg' }, 'npm i ' + props.packageName)
      : null);
}

/* ───────────── 审查入口：一个组件同时管「可用」与「灰色」两态 ───────────── */

/**
 * 审查入口。
 *
 * **一个入口只有一种形态**，不能既有可点按钮又有灰条——那会让用户看到两个
 * 一样的「发布前审查」，其中一个点不动。这个组件把两种情况收在一处：
 *
 *   审查插件在场 → 一个真按钮，点开它的对话框
 *   审查插件缺席 → 一条灰色入口，点一下显示 `npm i dsh-devdock-review`
 *
 * 调用方用 `dialog` 选该场景该用哪个对话框：
 *
 *   `'Dialog'`        git 待推送改动（GitHub 推送面板）
 *   `'NpmDialog'`     npm 发布包内容（npm 各处面板）
 *   `'ProjectDialog'` 整个项目（一次覆盖 git + npm）
 *
 * @param {{ctx: object, path?: string, cwd?: string, status?: object,
 *   dialog?: 'Dialog'|'NpmDialog'|'ProjectDialog',
 *   label?: string, mini?: boolean, disabled?: boolean,
 *   initialResult?: object,
 *   onReviewed?: (data: object) => void}} props
 */
function ReviewEntry(props) {
  const cap = useCapability('review');
  const [open, setOpen] = useState(false);
  const kind = props.dialog || 'Dialog';
  const Dialog = cap && typeof cap[kind] === 'function' ? cap[kind] : null;

  if (!Dialog) {
    return h(FeatureMissing, {
      label: props.label || t('rvAgentReview'),
      hint: t('reviewNeedPlugin'),
      packageName: 'dsh-devdock-review',
    });
  }

  return h('span', { className: 'dsh-push-inline' },
    h(Btn, {
      mini: props.mini,
      disabled: Boolean(props.disabled),
      onClick: () => setOpen(true),
    }, h(Icon, { name: 'check', size: 12 }), props.label || t('rvAgentReview')),
    open
      ? h(Dialog, {
        open: true,
        path: props.path,
        cwd: props.cwd,
        status: props.status,
        ctx: props.ctx,
        initialResult: props.initialResult,
        onClose: () => setOpen(false),
        onReviewed: (data) => {
          setOpen(false);
          if (typeof props.onReviewed === 'function') props.onReviewed(data);
        },
      })
      : null);
}
