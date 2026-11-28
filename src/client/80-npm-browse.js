/* ───────────── npm 浏览（仅左侧栏：找包、看包） ───────────── */

/** 版本行：包详情里共用。 */
function renderVersionRow(row) {
  return h('div', { key: row.version, className: 'dsh-push-npm-version' },
    h('span', { className: 'dsh-push-mono' }, row.version),
    row.isLatest ? h('span', { className: 'dsh-push-pill' }, t('npmLatest')) : null,
    row.deprecated ? h('span', { className: 'dsh-push-pill dsh-push-pill--warn' }, t('npmDeprecated')) : null,
    h('span', { className: 'dsh-push-hint' }, relativeTime(row.publishedAt)));
}

/**
 * 包搜索与详情。
 *
 * 左侧栏的职责是「看和找」，不是「管」：没有账号增删，只有一个搜索框和
 * 自己的包。没登录时给一句去设置里添加的提示，而不是再复制一份登录表单。
 *
 * @param {{ctx: object, available: boolean}} props
 */
function NpmSearchPanel(props) {
  const ctx = props.ctx;
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openName, setOpenName] = useState('');
  const [detail, setDetail] = useState(null);
  // 列表 / 卡片，与 GitHub 面板同样的两种密度；偏好各自独立保存。
  const [viewMode, setViewMode] = useState(() => readViewPref('npm.panel', 'list'));
  const [cardSize, setCardSize] = useState(() => readViewPref('npm.panel.size', 'small'));
  const [managePkg, setManagePkg] = useState(null);
  // 目录 + 发布前审查：侧栏没有 scope，自己记一个目录。
  const dirState = useNpmDir(ctx, props.cwd || '');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDone, setReviewDone] = useState(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const search = useCallback(async (text) => {
    const value = String(text || '').trim();
    if (value === '') return;
    setBusy(true);
    setError('');
    setOpenName('');
    setDetail(null);
    try {
      const params = new URLSearchParams({ q: value, size: '30' });
      const data = await api(ctx, API + '/npm/search?' + params.toString());
      if (aliveRef.current) setItems((data && data.items) || []);
    } catch (err) {
      if (aliveRef.current) { setError(err.message); setItems(null); }
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }, [ctx]);

  /* 没输关键词时先显示「自己的包」，那是最可能的默认意图。 */
  const loadMine = useCallback(async () => {
    if (!props.available) { setItems(null); return; }
    setBusy(true);
    setError('');
    try {
      const data = await api(ctx, API + '/npm/packages?size=30');
      if (aliveRef.current) setItems((data && data.items) || []);
    } catch (err) {
      if (aliveRef.current && err.code !== 'NO_ACCOUNT') setError(err.message);
      if (aliveRef.current) setItems(null);
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }, [ctx, props.available]);

  useEffect(() => { loadMine(); }, [loadMine]);

  const open = async (name) => {
    if (openName === name) { setOpenName(''); setDetail(null); return; }
    setOpenName(name);
    setDetail(null);
    try {
      const data = await api(ctx, API + '/npm/package?name=' + encodeURIComponent(name));
      if (aliveRef.current) setDetail(data && data.pkg ? data.pkg : null);
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    }
  };

  const detailBlock = (pkg) => h('div', { className: 'dsh-push-npm-detail' },
    h('div', { className: 'dsh-push-npm-facts' },
      packageFact(t('npmFactVersions'), String(detail.versionCount)),
      packageFact(t('npmFactSize'), formatBytes(detail.unpackedSize)),
      packageFact(t('npmFactLicense'), detail.license || '—'),
      packageFact(t('npmFactDeps'), String(Object.keys(detail.dependencies || {}).length))),
    h('div', { className: 'dsh-push-npm-install' },
      h('code', { className: 'dsh-push-mono' }, 'npm i ' + detail.name + '@' + detail.latestVersion),
      h(Btn, {
        mini: true,
        onClick: () => copyText('npm i ' + detail.name + '@' + detail.latestVersion),
      }, t('npmCopyInstall'))),
    detail.versions.slice(0, 8).map(renderVersionRow));

  const row = (pkg) => h('div', { key: pkg.name, className: 'dsh-push-row' },
    h('div', {
      className: 'dsh-push-row-main dsh-push-npm-browse-main',
      onClick: () => open(pkg.name),
    },
      h('span', { className: 'dsh-push-mono' }, pkg.name),
      h('span', { className: 'dsh-push-hint' }, pkg.version ? 'v' + pkg.version : ''),
      pkg.date ? h('span', { className: 'dsh-push-hint' }, relativeTime(pkg.date)) : null),
    pkg.description
      ? h('div', { className: 'dsh-push-row-hint dsh-push-npm-browse-desc' }, pkg.description)
      : null,
    openName === pkg.name && detail ? detailBlock(pkg) : null);

  const searchRow = h('div', { className: 'dsh-push-search dsh-push-search--compact dsh-push-npm-searchrow' },
    h(Icon, { name: 'search', size: 13 }),
    h('input', {
      type: 'text',
      value: query,
      placeholder: t('npmSearchPlaceholder'),
      onChange: (e) => setQuery(e.target.value),
      onKeyDown: (e) => {
        if (e.key !== 'Enter') return;
        setTerm(query.trim());
        search(query);
      },
    }),
    query.trim() === ''
      ? null
      : h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('npmSearchAction'),
        onClick: () => { setTerm(query.trim()); search(query); },
      }, h(Icon, { name: 'search', size: 12 })));

  const viewSwitch = h(ViewSwitch, {
    mode: viewMode,
    size: cardSize,
    onMode: (next) => { setViewMode(next); writeViewPref('npm.panel', next); },
    onSize: (next) => { setCardSize(next); writeViewPref('npm.panel.size', next); },
  });

  const meta = h('div', { className: 'dsh-push-row-hint dsh-push-npm-searchmeta' },
    busy
      ? t('loading')
      : (term === ''
        ? t('npmMineTitle')
        : t('npmSearchResult', { q: term, n: (items || []).length })));

  const rows = items || [];
  const emptyHint = term === '' ? t('npmNoPackages') : t('npmSearchEmpty');
  const body = rows.length === 0
    ? (busy ? null : h('div', { className: 'dsh-push-empty' }, emptyHint))
    : (viewMode === 'card'
      ? h('div', {
        key: 'npm-cards',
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
        expanded: openName === pkg.name,
        onToggle: () => open(pkg.name),
        onManage: () => setManagePkg(pkg),
      }))));

  const reviewBar = h('div', { className: 'dsh-push-inline dsh-push-npm-reviewbar' },
    h('span', { className: 'dsh-push-row-hint' },
      reviewDone
        ? t('npmReviewSummary', {
          n: (reviewDone.findings || []).length,
          b: (reviewDone.findings || []).filter((row) => row.severity === 'blocker').length,
        })
        : t('npmReviewHintShort')),
    h('span', { className: 'dsh-push-page-spacer' }),
    h(Btn, { mini: true, onClick: () => setReviewOpen(true) }, t('npmReviewOpen')));

  return h('div', { className: 'dsh-push-npm-browse' },
    searchRow,
    // 目录条始终显示：没有目录时它是「选择目录」的入口，
    // 而不是让用户面对一个没有出口的提示。
    h(NpmDirBar, {
      ctx,
      dir: dirState.dir,
      onPick: dirState.pick,
      onClear: dirState.clear,
      compact: true,
    }),
    reviewBar,
    viewSwitch,
    props.available ? null : h('div', { className: 'dsh-push-hint' }, t('npmNeedLogin')),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    meta,
    body,
    h(NpmPackageModal, {
      open: Boolean(managePkg),
      ctx,
      pkg: managePkg,
      cwd: props.cwd || '',
      onClose: () => setManagePkg(null),
      onChanged: () => { if (term === '') loadMine(); else search(term); },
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
 * 目录里还没有 package.json 时显示的一张卡片。
 *
 * 之前这里只写「没有 package.json」，然后就没有下一步——一个空目录等于
 * 走到死路。现在直接给出创建入口：填个名字就能开始。
 *
 * @param {{ctx: object, cwd: string, onCreated: () => void}} props
 */
function NpmInitCard(props) {
  const ctx = props.ctx;
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      await api(ctx, API + '/npm/init', {
        method: 'POST',
        body: { path: props.cwd, name: name.trim() },
      });
      if (typeof props.onCreated === 'function') props.onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmInitTitle'))),
    h('div', { className: 'dsh-push-npm-init' },
      h('div', { className: 'dsh-push-hint' }, t('npmInitHint')),
      h('div', { className: 'dsh-push-inline' },
        h('input', {
          className: 'dsh-push-input',
          type: 'text',
          value: name,
          placeholder: t('npmInitNamePlaceholder'),
          spellCheck: false,
          style: { width: '220px' },
          onChange: (e) => setName(e.target.value),
        }),
        h(Btn, { kind: 'primary', disabled: busy, onClick: create },
          busy ? t('loading') : t('npmInitAction'))),
      error ? h('div', { className: 'dsh-push-error' }, error) : null));
}

/**
 * 打包审查：把 npm 会收进包里的文件列出来，按体积倒序。
 *
 * 打包前能看见「哪些文件进去了」是本插件相对命令行的主要价值——
 * `npm pack --dry-run` 的输出是给人扫一眼的，不是给界面用的。
 *
 * @param {{ctx: object, cwd: string}} props
 */
function NpmPackPanel(props) {
  const ctx = props.ctx;
  const cwd = props.cwd || '';
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const inspect = useCallback(async () => {
    if (cwd === '') return;
    setBusy(true);
    setError('');
    try {
      const data = await api(ctx, API + '/npm/pack?path=' + encodeURIComponent(cwd));
      setReport(data);
    } catch (err) {
      setError(err.message);
      setReport(null);
    } finally {
      setBusy(false);
    }
  }, [ctx, cwd]);

  useEffect(() => { inspect(); }, [inspect]);

  const build = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await api(ctx, API + '/npm/pack', {
        method: 'POST',
        body: { path: cwd },
      });
      setNotice(t('npmPacked', { file: data.filename }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const files = (report && report.files) || [];
  const top = files.slice(0, 12);

  const row = (entry) => h('div', { key: entry.path, className: 'dsh-push-npm-packfile' },
    h('span', { className: 'dsh-push-mono' }, entry.path),
    h('span', { className: 'dsh-push-hint' }, formatBytes(entry.size)));

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmPackTitle')),
      h('div', { className: 'dsh-push-inline' },
        report
          ? h('span', { className: 'dsh-push-row-hint' },
            t('npmPackSummary', { n: report.totalFiles, size: formatBytes(report.size) }))
          : null,
        h(Btn, { mini: true, disabled: busy, onClick: inspect }, t('refresh')))),

    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    notice ? h('div', { className: 'dsh-push-ok' }, notice) : null,

    report
      ? h('div', { className: 'dsh-push-npm-pack' },
        h('div', { className: 'dsh-push-npm-facts' },
          packageFact(t('npmPackFiles'), String(report.totalFiles)),
          packageFact(t('npmPackSize'), formatBytes(report.size)),
          packageFact(t('npmPackUnpacked'), formatBytes(report.unpackedSize))),
        h('div', { className: 'dsh-push-npm-packfiles' }, top.map(row)),
        files.length > top.length
          ? h('div', { className: 'dsh-push-row-hint' },
            t('npmPackMore', { n: files.length - top.length }))
          : null,
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', disabled: busy, onClick: build },
            busy ? t('loading') : t('npmPackAction'))))
      : (busy ? h('div', { className: 'dsh-push-hint' }, t('loading')) : null),
    h(NpmPublishRow, { ctx, cwd }));
}

/**
 * 发布到 npm。
 *
 * 需要 2FA 的账号在第一次发布时会拿到 EOTP；那时把验证码输入框摆出来，
 * 而不是让用户对着一个红字错误自己猜。
 *
 * @param {{ctx: object, cwd: string}} props
 */
function NpmPublishRow(props) {
  const ctx = props.ctx;
  // 发布必须有真实目录。没有时这个组件自己负责让用户选一个，
  // 而不是只显示一句「需要选择工作区」。
  const dirState = useNpmDir(ctx, props.cwd || '');
  const cwd = dirState.dir;
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [needOtp, setNeedOtp] = useState(false);

  const publish = async () => {
    if (cwd === '') return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await api(ctx, API + '/npm/publish', {
        method: 'POST',
        body: { path: cwd, otp: otp.trim() },
      });
      setNotice(t('npmPublished', { name: data.name, version: data.version }));
      setNeedOtp(false);
      setOtp('');
    } catch (err) {
      // 需要验证码时把输入框露出来，其余错误原样显示。
      if (err.code === 'UNAUTHORIZED') setNeedOtp(true);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return h('div', { className: 'dsh-push-npm-publish' },
    h(NpmDirBar, {
      ctx,
      dir: cwd,
      onPick: dirState.pick,
      onClear: dirState.clear,
    }),
    h('div', { className: 'dsh-push-row-hint' }, t('npmPublishHint')),
    needOtp
      ? h('div', { className: 'dsh-push-inline' },
        h('input', {
          className: 'dsh-push-input',
          type: 'text',
          value: otp,
          placeholder: t('npmOtpPlaceholder'),
          inputMode: 'numeric',
          maxLength: 8,
          style: { width: '110px' },
          onChange: (e) => setOtp(e.target.value),
        }))
      : null,
    h('div', { className: 'dsh-push-inline' },
      h(Btn, {
        kind: 'primary',
        disabled: busy || (needOtp && otp.trim() === ''),
        onClick: publish,
      }, busy ? t('loading') : t('npmPublishAction'))),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    notice ? h('div', { className: 'dsh-push-ok' }, notice) : null);
}

