/* ───────────── npm 设置页：账号卡片 + 我的包 ───────────── */

/**
 * 设置页的 npm 一页。
 *
 * 这里是唯一能增删账号的地方；包列表是这个账号名下的包。侧栏负责找包，
 * 工作区标签页负责当前项目，三者内容不重复。
 *
 * @param {{ctx: object, reloadKey?: number}} props
 */
function NpmSection(props) {
  const ctx = props.ctx;
  const [packages, setPackages] = useState(null);
  // 与左侧栏各自记住视图偏好：设置页更宽，默认用卡片。
  const [viewMode, setViewMode] = useState(() => readViewPref('npm.section', 'card'));
  const [cardSize, setCardSize] = useState(() => readViewPref('npm.section.size', 'small'));
  const [managePkg, setManagePkg] = useState(null);
  // 设置页同样自己记一个目录；三处共用同一个偏好键。
  const dirState = useNpmDir(ctx, '');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDone, setReviewDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const loadPackages = useCallback(async () => {
    try {
      const data = await api(ctx, API + '/npm/packages?size=30');
      if (aliveRef.current) setPackages(data ? data.items : []);
    } catch (err) {
      if (aliveRef.current && err.code !== 'NO_ACCOUNT') setError(err.message);
      if (aliveRef.current) setPackages(null);
    }
  }, [ctx]);

  useEffect(() => { loadPackages(); }, [loadPackages, props.reloadKey]);

  const refresh = async () => {
    setBusy(true);
    await loadPackages();
    if (aliveRef.current) setBusy(false);
  };

  const pkgRow = (pkg) => h('div', { key: pkg.name, className: 'dsh-push-row dsh-push-npm-pkgrow' },
    h('div', { className: 'dsh-push-row-main' },
      h('span', { className: 'dsh-push-mono' }, pkg.name),
      h('span', { className: 'dsh-push-hint' }, pkg.version ? 'v' + pkg.version : ''),
      h('span', { className: 'dsh-push-hint' }, relativeTime(pkg.date))),
    h('div', { className: 'dsh-push-inline' },
      h(Btn, { mini: true, onClick: () => copyText('npm i ' + pkg.name) },
        t('npmCopyInstall'))));

  const rows = packages || [];
  const list = rows.length === 0
    ? h('div', { className: 'dsh-push-hint' }, t('npmNoPackages'))
    : (viewMode === 'card'
      ? h('div', {
        key: 'npm-section-cards',
        className: 'dsh-push-repocards'
          + (cardSize === 'large' ? ' dsh-push-repocards--large' : ''),
      }, rows.map((pkg) => h(NpmPackageCard, {
        key: pkg.name,
        pkg,
        size: cardSize,
        onOpen: () => setManagePkg(pkg),
        onManage: () => setManagePkg(pkg),
      })))
      : h('div', { className: 'dsh-push-rows' }, rows.map((pkg) => h(NpmPackageRow, {
        key: pkg.name,
        pkg,
        expanded: false,
        onToggle: () => setManagePkg(pkg),
        onManage: () => setManagePkg(pkg),
      }))));

  const viewSwitch = h(ViewSwitch, {
    mode: viewMode,
    size: cardSize,
    onMode: (next) => { setViewMode(next); writeViewPref('npm.section', next); },
    onSize: (next) => { setCardSize(next); writeViewPref('npm.section.size', next); },
  });

  return h('div', { className: 'dsh-push-npm-settings' },
    h(NpmAccountCards, { ctx, onChanged: loadPackages }),
    h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, t('npmPackagesSection')),
        h(Btn, { mini: true, disabled: busy, onClick: refresh },
          busy ? t('loading') : t('refresh')),
        h(Btn, { mini: true, onClick: () => setReviewOpen(true) }, t('npmReviewOpen'))),
      viewSwitch,
      error ? h('div', { className: 'dsh-push-error' }, error) : null,
      list),
    h(NpmDirBar, { ctx, dir: dirState.dir, onPick: dirState.pick, onClear: dirState.clear }),
    h(NpmPackageModal, {
      open: Boolean(managePkg),
      ctx,
      pkg: managePkg,
      cwd: '',
      onClose: () => setManagePkg(null),
      onChanged: loadPackages,
    }),
    h(ProjectReviewDialog, {
      open: reviewOpen,
      ctx,
      cwd: dirState.dir,
      onClose: () => setReviewOpen(false),
      onReviewed: (data) => setReviewDone(data),
    }));
}

/**
 * npm 是否已登录（同步判断，仅用于渲染一个提示条）。
 *
 * 这里的同步缓存是刻意的：侧栏在渲染时需要立刻知道「该不该提示去设置里
 * 添加账号」，而那次请求不是渲染的关键路径。真的操作仍由各面板自己请求。
 *
 * @returns {boolean}
 */
function npmLoggedIn() {
  return npmAccountCache.length > 0;
}

/** 由 NpmAccountCards / NpmSearchPanel 刷新。 */
const npmAccountCache = [];

/**
 * 读取账号列表并更新缓存。
 * @param {object} ctx
 * @returns {Promise<object[]>}
 */
async function npmRefreshAccounts(ctx) {
  try {
    const data = await api(ctx, API + '/npm/accounts');
    npmAccountCache.length = 0;
    if (data && Array.isArray(data.accounts)) npmAccountCache.push(...data.accounts);
    return npmAccountCache;
  } catch {
    return npmAccountCache;
  }
}

