/* ───────────── npm 模块：账号与包 ───────────── */

/**
 * DevDock 的 npm 模块。
 *
 * 只做只读的事：认账号、列自己维护的包、看某个包的版本与 dist-tags。
 * 刻意不做发布——npm 的发布强制 2FA，非交互场景拿不到 OTP，做一个
 * "点了没反应"的发布按钮比不做更糟。
 *
 * @param {{ctx: object}} props
 */
/**
 * npm 账号选择器（面板头部用）。
 *
 * 和 GitHub 面板头部的行为一致：显示当前账号、可以就地切换、切换后通知
 * 父级重新读取数据。没有账号时不渲染空下拉，而是给一条去设置添加入口。
 *
 * @param {{ctx: object, onChange?: () => void, compact?: boolean}} props
 */
function NpmAccountPicker(props) {
  const ctx = props.ctx;
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await api(ctx, API + '/npm/accounts');
      setData(next || { accounts: [], activeId: null });
      npmAccountCache.length = 0;
      if (next && Array.isArray(next.accounts)) npmAccountCache.push(...next.accounts);
    } catch {
      setData({ accounts: [], activeId: null });
    }
  }, [ctx]);

  useEffect(() => { load(); }, [load]);

  const switchTo = async (id) => {
    if (!id) return;
    setBusy(true);
    try {
      await api(ctx, API + '/npm/account/active', { method: 'POST', body: { id } });
      await load();
      if (typeof props.onChange === 'function') props.onChange();
    } catch (err) {
      // 失败时不做乐观更新：界面停在旧账号，错误交给上层提示。
      if (typeof props.onError === 'function') props.onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const list = (data && data.accounts) || [];
  if (list.length === 0) return null;
  const activeId = data ? data.activeId : null;

  return h('div', { className: 'dsh-push-npm-picker' },
    h(NpmMark, { size: 14 }),
    h('select', {
      className: 'dsh-push-select dsh-push-npm-picker-select',
      value: activeId || '',
      'aria-label': t('npmAccountSwitch'),
      disabled: busy,
      onChange: (e) => switchTo(e.target.value),
    }, list.map((account) => h('option', {
      key: account.id,
      value: account.id,
    }, account.login))));
}

