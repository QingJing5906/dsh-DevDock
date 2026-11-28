/* ───────────── Cloudflare 模块：账号卡片 + 概览 ───────────── */

/** 大数字缩写：1234 -> 1.2k，1234567 -> 1.2M。 */
function formatCount(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return '—';
  if (v < 1000) return String(v);
  if (v < 1e6) return (v / 1000).toFixed(v < 1e4 ? 1 : 0) + 'k';
  if (v < 1e9) return (v / 1e6).toFixed(1) + 'M';
  return (v / 1e9).toFixed(1) + 'B';
}

/** 由 CloudflareAccountCards 等刷新。 */
const cloudflareAccountCache = [];

/**
 * Cloudflare 账号卡片（设置页用）。
 *
 * 两种登录方式：Global API Key（邮箱 + Key，全权限免勾选）与 API Token
 * （可细粒度，需勾权限）。默认 Global Key —— 用户不必逐个勾权限组。
 *
 * @param {{ctx: object, onChanged?: () => void}} props
 */
function CloudflareAccountCards(props) {
  const ctx = props.ctx;
  const [data, setData] = useState(null);
  const [adding, setAdding] = useState(false);
  const [authKind, setAuthKind] = useState(() => readViewPref('cf.authKind', 'global'));
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await api(ctx, API + '/cf/accounts');
      cloudflareAccountCache.length = 0;
      if (next && Array.isArray(next.accounts)) cloudflareAccountCache.push(...next.accounts);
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
    const mail = String(email || '').trim();
    if (value === '') return;
    if (authKind === 'global' && mail === '') return;
    const body = authKind === 'global'
      ? { authKind: 'global', email: mail, key: value }
      : { authKind: 'token', token: value };
    await api(ctx, API + '/cf/account', { method: 'POST', body });
    if (aliveRef.current) { setToken(''); setEmail(''); setAdding(false); }
  });

  const list = (data && data.accounts) || [];
  const activeId = data ? data.activeId : null;

  const tokenField = h('input', {
    className: 'dsh-push-input dsh-push-acc-token',
    type: 'password',
    value: token,
    placeholder: authKind === 'global' ? t('cfKeyPlaceholder') : t('cfTokenPlaceholder'),
    spellCheck: false,
    onChange: (e) => setToken(e.target.value),
  });

  const kindSwitch = h('div', { className: 'dsh-push-inline' },
    h(Btn, {
      mini: true,
      active: authKind === 'global',
      onClick: () => { setAuthKind('global'); writeViewPref('cf.authKind', 'global'); },
    }, t('cfAuthGlobal')),
    h(Btn, {
      mini: true,
      active: authKind === 'token',
      onClick: () => { setAuthKind('token'); writeViewPref('cf.authKind', 'token'); },
    }, t('cfAuthToken')));

  const emailField = h('input', {
    className: 'dsh-push-input',
    type: 'email',
    value: email,
    placeholder: t('cfEmailPlaceholder'),
    spellCheck: false,
    onChange: (e) => setEmail(e.target.value),
  });

  const addPanel = h('div', { className: 'dsh-push-acc-panel' },
    kindSwitch,
    authKind === 'global' ? emailField : null,
    tokenField,
    h('div', { className: 'dsh-push-hint' }, authKind === 'global' ? t('cfGlobalHint') : t('cfTokenHint')),
    h('div', { className: 'dsh-push-inline' },
      h(Btn, {
        kind: 'primary',
        disabled: busy === 'add' || token.trim() === '' || (authKind === 'global' && email.trim() === ''),
        onClick: add,
      }, t('cfAdd')),
      h(Btn, { disabled: Boolean(busy), onClick: () => { setAdding(false); setToken(''); setEmail(''); } }, t('cancel')),
      h('button', {
        type: 'button',
        className: 'dsh-push-linklike',
        onClick: () => { try { window.open('https://dash.cloudflare.com/profile/api-tokens', '_blank'); } catch { /* ignore */ } },
      }, t('cfTokenPage'))));

  const addRow = h('button', {
    type: 'button',
    className: 'dsh-push-acc-addrow',
    onClick: () => setAdding(true),
  }, h(Icon, { name: 'plus', size: 12 }), t('cfAdd'));

  const emptyCard = h('button', {
    type: 'button',
    className: 'dsh-push-acc-card dsh-push-acc-card--empty',
    onClick: () => setAdding(true),
  },
    h(CloudflareMark, { size: 20 }),
    h('span', { className: 'dsh-push-acc-card-empty' }, t('cfAdd')),
    h('span', { className: 'dsh-push-acc-card-hint' }, t('cfNoAccountHint')));

  const accountCard = (account) => h('div', {
    key: account.id,
    className: 'dsh-push-acc-card',
  },
    h(CloudflareMark, { size: 22 }),
    h('div', { className: 'dsh-push-acc-card-main' },
      h('div', { className: 'dsh-push-acc-card-name' }, account.login),
      h('div', { className: 'dsh-push-acc-card-sub' },
        h('span', { className: 'dsh-push-acc-card-login' },
          account.authKind === 'global' ? t('cfAuthGlobalShort') : t('cfAuthTokenShort')),
        account.accountName
          ? h('span', { className: 'dsh-push-acc-card-login' }, account.accountName)
          : null,
        account.id === activeId
          ? h('span', { className: 'dsh-push-pill' }, t('cfCurrent'))
          : null)),
    h('div', { className: 'dsh-push-inline' },
      account.id === activeId
        ? null
        : h(Btn, {
          mini: true,
          disabled: Boolean(busy),
          onClick: () => run('switch', () => api(ctx, API + '/cf/account/active', {
            method: 'POST',
            body: { id: account.id },
          })),
        }, t('cfSwitch')),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('cfRemove'),
        'aria-label': t('cfRemove'),
        disabled: Boolean(busy),
        onClick: () => run('remove', () => api(ctx, API + '/cf/account/remove', {
          method: 'POST',
          body: { id: account.id },
        })),
      }, h(Icon, { name: 'close', size: 12 }))));

  return h('div', { className: 'dsh-push-cf-accounts' },
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    list.length === 0
      ? (adding ? addPanel : emptyCard)
      : h('div', { className: 'dsh-push-acc-cards' },
        list.map(accountCard),
        adding ? addPanel : addRow));
}

/**
 * 设置页的 Cloudflare 信息面板。
 *
 * 不是一个孤零零的计数条：把「有多少资源 / 域名状态 / 最近部署 / 用量」
 * 全部平铺出来，用户不用切到左栏就能判断账号是否健康、最近有没有上线。
 *
 * 数据来自 `GET /cf/dashboard`（聚合）+ `GET /cf/usage`（用量，可降级）。
 *
 * @param {{ctx: object, reloadKey?: number}} props
 */
function CloudflareOverviewCard(props) {
  const ctx = props.ctx;
  const [data, setData] = useState(null);
  const [usage, setUsage] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    setError('');
    try {
      const next = await api(ctx, API + '/cf/dashboard');
      if (aliveRef.current) setData(next);
    } catch (err) {
      if (aliveRef.current) setData(null);
      if (err.code !== 'NO_ACCOUNT' && aliveRef.current) setError(err.message);
      return;
    }
    // 用量与仪表盘分开取：用量失败不该让整张卡空掉。
    try {
      const u = await api(ctx, API + '/cf/usage');
      if (aliveRef.current) setUsage(u);
    } catch {
      if (aliveRef.current) setUsage({ unavailable: true, message: '用量数据暂不可用' });
    }
  }, [ctx]);

  useEffect(() => { load(); }, [load, props.reloadKey]);

  const refresh = async () => {
    setBusy(true);
    await load();
    if (aliveRef.current) setBusy(false);
  };

  const dash = (path) => 'https://dash.cloudflare.com/'
    + encodeURIComponent(data ? data.accountId : '') + '/' + path;

  const openDash = (path) => {
    try { window.open(dash(path), '_blank', 'noopener'); } catch { /* ignore */ }
  };

  const counts = data ? data.counts : null;
  const cells = [
    { key: 'pages', label: t('cfOverviewPages'), value: counts ? counts.pages : null, path: 'workers-and-pages' },
    { key: 'workers', label: t('cfOverviewWorkers'), value: counts ? counts.workers : null, path: 'workers-and-pages' },
    { key: 'zones', label: t('cfOverviewZones'), value: counts ? counts.zones : null, path: 'domains' },
    { key: 'routes', label: t('cfOverviewRoutes'), value: counts ? counts.routes : null, path: 'workers-and-pages' },
  ];

  const countGrid = h('div', { className: 'dsh-push-cf-stat-grid' },
    cells.map((cell) => h('button', {
      key: cell.key,
      type: 'button',
      className: 'dsh-push-cf-stat',
      title: t('cfOpenDash'),
      onClick: () => openDash(cell.path),
    },
      h('span', { className: 'dsh-push-cf-stat-value' }, cell.value === null ? '—' : String(cell.value)),
      h('span', { className: 'dsh-push-cf-stat-label' }, cell.label))));

  /* 域名状态：active / pending 一眼看出有没有解析没生效的域名。 */
  const zoneBlock = data && data.zones
    ? h('div', { className: 'dsh-push-cf-mini' },
      h('div', { className: 'dsh-push-cf-mini-head' },
        h('span', null, t('cfZoneStatus')),
        data.zones.pending > 0
          ? h('span', { className: 'dsh-push-pill dsh-push-pill--warn' },
            t('cfZonePendingCount', { n: data.zones.pending }))
          : null),
      data.zones.items.length === 0
        ? h('div', { className: 'dsh-push-hint' }, t('cfEmpty'))
        : h('div', { className: 'dsh-push-cf-zone-list' },
          data.zones.items.map((z) => h('div', { key: z.id, className: 'dsh-push-cf-zone-row' },
            h('span', { className: 'dsh-push-mono' }, z.name),
            h('span', {
              className: 'dsh-push-pill ' + (z.status === 'active'
                ? 'dsh-push-pill--ok' : 'dsh-push-pill--warn'),
            }, z.status)))))
    : null;

  /* 最近部署：哪次上线、什么时候、成功没有。 */
  const deployBlock = data && data.recentDeployments && data.recentDeployments.length > 0
    ? h('div', { className: 'dsh-push-cf-mini' },
      h('div', { className: 'dsh-push-cf-mini-head' }, h('span', null, t('cfRecentDeployments'))),
      h('div', { className: 'dsh-push-cf-deploy-list' },
        data.recentDeployments.map((d) => h('div', { key: d.project + d.id, className: 'dsh-push-cf-deploy-row' },
          h('span', { className: 'dsh-push-mono' }, d.project),
          h('span', { className: 'dsh-push-hint' }, relativeTime(d.createdOn)),
          h('span', {
            className: 'dsh-push-pill ' + (d.isSkipped ? 'dsh-push-pill--warn' : 'dsh-push-pill--ok'),
          }, d.isSkipped ? t('cfDeploySkipped') : t('cfDeployOk'))))))
    : null;

  /* 用量：GraphQL 可能因权限失败，失败就整块隐藏而不是显示错误。 */
  const usageBlock = usage && usage.unavailable !== true
    ? h('div', { className: 'dsh-push-cf-mini' },
      h('div', { className: 'dsh-push-cf-mini-head' },
        h('span', null, t('cfUsageTitle')),
        h('span', { className: 'dsh-push-hint' }, t('cfUsageHint'))),
      h('div', { className: 'dsh-push-cf-usage-grid' },
        h('div', { className: 'dsh-push-cf-usage-cell' },
          h('span', { className: 'dsh-push-cf-usage-value' }, formatCount(usage.workers.requests)),
          h('span', { className: 'dsh-push-cf-usage-label' }, t('cfUsageWorkerRequests'))),
        h('div', { className: 'dsh-push-cf-usage-cell' },
          h('span', { className: 'dsh-push-cf-usage-value' }, formatCount(usage.workers.errors)),
          h('span', { className: 'dsh-push-cf-usage-label' }, t('cfUsageWorkerErrors'))),
        h('div', { className: 'dsh-push-cf-usage-cell' },
          h('span', { className: 'dsh-push-cf-usage-value' }, formatCount(usage.pagesFunctions.requests)),
          h('span', { className: 'dsh-push-cf-usage-label' }, t('cfUsagePagesRequests')))))
    : null;

  const warnings = data && data.warnings && data.warnings.length > 0
    ? h('div', { className: 'dsh-push-hint dsh-push-cf-warn' },
      t('cfPartialWarn') + '：' + data.warnings.join('；'))
    : null;

  const body = data === null && error === ''
    ? h('div', { className: 'dsh-push-hint' }, t('cfOverviewLoading'))
    : h('div', { className: 'dsh-push-cf-dashboard' },
      countGrid,
      zoneBlock,
      deployBlock,
      usageBlock,
      warnings);

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, data && data.accountName ? data.accountName : t('cfOverviewTitle')),
      h('div', { className: 'dsh-push-inline' },
        h(Btn, { mini: true, onClick: () => openDash(''), title: t('cfOpenDash') },
          h(Icon, { name: 'external', size: 11 })),
        h(Btn, { mini: true, disabled: busy, onClick: refresh }, busy ? t('loading') : t('refresh')))),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    body);
}

/**
 * 设置页的 Cloudflare 一页：账号卡片 + 项目概览。
 * @param {{ctx: object, reloadKey?: number}} props
 */
function CloudflareSection(props) {
  const ctx = props.ctx;
  const [reloadKey, setReloadKey] = useState(0);
  return h('div', { className: 'dsh-push-npm-settings' },
    h(CloudflareAccountCards, { ctx, onChanged: () => setReloadKey((n) => n + 1) }),
    h(CloudflareOverviewCard, { ctx, reloadKey }));
}

/**
 * Cloudflare 账户下拉（一个凭据可能属于多个账户）。
 * @param {{ctx: object, onChange?: () => void, onError?: (m: string) => void}} props
 */
function CloudflareAccountPicker(props) {
  const ctx = props.ctx;
  const [accounts, setAccounts] = useState([]);
  const [activeAccountId, setActiveAccountId] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAccountList = useCallback(async () => {
    try {
      const next = await api(ctx, API + '/cf/accounts/list');
      if (next && Array.isArray(next.items)) setAccounts(next.items);
      if (next && next.activeAccountId) setActiveAccountId(next.activeAccountId);
    } catch { /* 保留旧值 */ }
  }, [ctx]);

  useEffect(() => { loadAccountList(); }, [loadAccountList]);

  const switchTo = async (accountId, accountName) => {
    if (!accountId) return;
    setBusy(true);
    try {
      await api(ctx, API + '/cf/account/select', { method: 'POST', body: { accountId, accountName } });
      setActiveAccountId(accountId);
      if (typeof props.onChange === 'function') props.onChange();
    } catch (err) {
      if (typeof props.onError === 'function') props.onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (accounts.length === 0) return null;
  return h('div', { className: 'dsh-push-cf-picker', title: t('cfSelectAccountHint') },
    h(CloudflareMark, { size: 14 }),
    h('span', { className: 'dsh-push-hint' }, t('cfSelectAccount')),
    h('select', {
      className: 'dsh-push-select',
      value: activeAccountId,
      disabled: busy,
      onChange: (e) => {
        const row = accounts.find((a) => a.id === e.target.value);
        switchTo(e.target.value, row ? row.name : '');
      },
    }, accounts.map((account) => h('option', {
      key: account.id,
      value: account.id,
    }, account.name || account.id))));
}

