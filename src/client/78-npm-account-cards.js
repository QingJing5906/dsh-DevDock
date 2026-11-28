/* ───────────── npm 账号卡片（仅设置页） ───────────── */

/**
 * npm 账号管理。
 *
 * 只出现在设置页：账号是「一处管理、处处使用」的东西，在侧栏和标签页里
 * 再放一份同样的增删界面既重复，也容易让人误以为它们各自独立。
 *
 * 卡片复用 GitHub 账号卡片那套类名，所以两个平台的账号区视觉天然一致。
 *
 * @param {{ctx: object, onChanged?: () => void}} props
 */
function NpmAccountCards(props) {
  const ctx = props.ctx;
  const [data, setData] = useState(null);
  const [adding, setAdding] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await api(ctx, API + '/npm/accounts');
      // 同一份数据也写进同步缓存，侧栏用它决定是否提示「去设置里添加」。
      npmAccountCache.length = 0;
      if (next && Array.isArray(next.accounts)) npmAccountCache.push(...next.accounts);
      if (aliveRef.current) setData(next || { accounts: [], activeId: null });
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    }
  }, [ctx]);

  useEffect(() => { load(); }, [load]);

  const run = async (label, action) => {
    setBusy(label);
    setError('');
    try {
      await action();
      await load();
      if (typeof props.onChanged === 'function') props.onChanged();
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy('');
    }
  };

  const add = () => run('add', async () => {
    const value = String(token || '').trim();
    if (value === '') return;
    await api(ctx, API + '/npm/account', { method: 'POST', body: { token: value } });
    if (aliveRef.current) { setToken(''); setAdding(false); }
  });

  const list = (data && data.accounts) || [];
  const activeId = data ? data.activeId : null;

  const tokenField = h('input', {
    className: 'dsh-push-input dsh-push-acc-token',
    type: 'password',
    value: token,
    placeholder: t('npmTokenPlaceholder'),
    spellCheck: false,
    onChange: (e) => setToken(e.target.value),
  });

  const addPanel = h('div', { className: 'dsh-push-acc-panel' },
    tokenField,
    h('div', { className: 'dsh-push-inline' },
      h(Btn, { kind: 'primary', disabled: busy === 'add' || token.trim() === '', onClick: add },
        t('npmAddSave')),
      h(Btn, { disabled: Boolean(busy), onClick: () => { setAdding(false); setToken(''); } },
        t('cancel'))));

  const addRow = h('button', {
    type: 'button',
    className: 'dsh-push-acc-addrow',
    onClick: () => setAdding(true),
  }, h(Icon, { name: 'plus', size: 12 }), t('npmAddAccount'));

  const emptyCard = h('button', {
    type: 'button',
    className: 'dsh-push-acc-card dsh-push-acc-card--empty',
    onClick: () => setAdding(true),
  },
    h(NpmMark, { size: 20 }),
    h('span', { className: 'dsh-push-acc-card-empty' }, t('npmAdd')),
    h('span', { className: 'dsh-push-acc-card-hint' }, t('npmNoAccountHint')));

  const accountCard = (account) => h('div', {
    key: account.id,
    className: 'dsh-push-acc-card',
  },
    h(NpmMark, { size: 22 }),
    h('div', { className: 'dsh-push-acc-card-main' },
      h('div', { className: 'dsh-push-acc-card-name' }, account.login),
      h('div', { className: 'dsh-push-acc-card-sub' },
        h('span', { className: 'dsh-push-acc-card-login' },
          account.tokenKind === 'classic' ? t('npmTokenClassic') : t('npmTokenGranular')),
        account.id === activeId
          ? h('span', { className: 'dsh-push-pill' }, t('npmCurrent'))
          : null)),
    h('div', { className: 'dsh-push-inline' },
      account.id === activeId
        ? null
        : h(Btn, {
          mini: true,
          disabled: Boolean(busy),
          onClick: () => run('switch', () => api(ctx, API + '/npm/account/active', {
            method: 'POST',
            body: { id: account.id },
          })),
        }, t('npmSwitch')),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('npmRemove'),
        'aria-label': t('npmRemove'),
        disabled: Boolean(busy),
        onClick: () => run('remove', () => api(ctx, API + '/npm/account/remove', {
          method: 'POST',
          body: { id: account.id },
        })),
      }, h(Icon, { name: 'close', size: 12 }))));

  /* 渲染顺序：账号卡片 → 添加表单（adding 时）。
   * 关键点：adding 一旦为 true 就必须出现输入框，与「当前有几个账号」无关。
   * 之前把空卡片和添加表单绑在互斥分支里，导致点了空卡片没反应。 */
  const stackChildren = list.map(accountCard);
  if (adding) {
    stackChildren.push(addPanel);
  } else if (list.length === 0) {
    stackChildren.push(emptyCard);
  } else {
    stackChildren.push(addRow);
  }

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmAccountSection')),
      h('span', { className: 'dsh-push-row-hint' }, t('npmReadOnly'))),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    h('div', { className: 'dsh-push-acc-stack' }, stackChildren));
}

