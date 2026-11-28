/* ───────────── npm 包卡片 + 管理弹窗（对齐 GitHub 的列表/卡片） ───────────── */

/**
 * 一张包卡片。
 *
 * 结构与 RepoCard 一致：固定的最小高度、描述只占两行、指标固定在底部，
 * 这样一排卡片永远对齐。npm 没有 star/fork，对应的位置放版本数、体积
 * 和最近发布时间——同样是「一眼能比的三个数字」。
 *
 * @param {{pkg: object, size: string, onOpen: () => void, onManage: () => void}} props
 */
function NpmPackageCard(props) {
  const pkg = props.pkg || {};
  const large = props.size === 'large';
  const canInstall = typeof pkg.name === 'string' && pkg.name !== '';

  return h('div', {
    className: 'dsh-push-pkgcard' + (large ? ' dsh-push-pkgcard--large' : ''),
  },
    h('div', { className: 'dsh-push-pkgcard-head' },
      h('span', { className: 'dsh-push-pkgcard-name', title: pkg.name }, pkg.name),
      pkg.version
        ? h('span', { className: 'dsh-push-pill dsh-push-pill--idle' }, 'v' + pkg.version)
        : null),

    h('div', { className: 'dsh-push-pkgcard-meta' },
      h(Icon, { name: 'branch', size: 11 }),
      h('span', null, pkg.date ? t('npmUpdated') + ' ' + relativeTime(pkg.date) : t('npmNoDate'))),

    h('div', { className: 'dsh-push-pkgcard-desc' },
      pkg.description || h('span', { className: 'dsh-push-rv-muted' }, t('npmNoDescription'))),

    h('div', { className: 'dsh-push-pkgcard-metrics' },
      h('span', { className: 'dsh-push-pkgcard-metric' },
        h(Icon, { name: 'branch', size: 11 }),
        h('span', null, pkg.versions || '—')),
      pkg.license
        ? h('span', { className: 'dsh-push-pkgcard-metric' }, pkg.license)
        : null,
      pkg.owned === false
        ? h('span', { className: 'dsh-push-pkgcard-metric dsh-push-rv-muted' }, t('npmNotMine'))
        : null),

    h('div', { className: 'dsh-push-pkgcard-actions' },
      h(Btn, { mini: true, onClick: props.onManage }, t('manageOpen')),
      canInstall
        ? h(Btn, {
          mini: true,
          onClick: () => copyText('npm i ' + pkg.name),
        }, t('npmCopyInstall'))
        : null));
}

/**
 * npm 包的列表行。
 *
 * 与 RepoCard 的列表模式对应：名字点开管理弹窗，其余部分展开详情。
 */
function NpmPackageRow(props) {
  const pkg = props.pkg || {};
  const open = Boolean(props.expanded);
  return h('div', { className: 'dsh-push-repo' },
    h('div', { className: 'dsh-push-repo-head', onClick: props.onToggle },
      h(Icon, { name: 'chevron', size: 12 }),
      h('button', {
        type: 'button',
        className: 'dsh-push-repo-name dsh-push-repo-name--link',
        title: pkg.name + ' — ' + t('manageOpen'),
        onClick: (event) => {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          props.onManage();
        },
      }, pkg.name),
      pkg.version ? h('span', { className: 'dsh-push-pill' }, 'v' + pkg.version) : null,
      h('span', { className: 'dsh-push-repo-meta' },
        pkg.date ? relativeTime(pkg.date) : '—')),

    pkg.description
      ? h('div', { className: 'dsh-push-repo-desc', title: pkg.description }, pkg.description)
      : null,

    open
      ? h('div', { className: 'dsh-push-repo-detail' },
        h('div', { className: 'dsh-push-row-hint' },
          t('npmFactVersions') + ': ' + (pkg.versions || '—')
          + (pkg.license ? ' · ' + pkg.license : '')),

        h('div', { className: 'dsh-push-npm-install' },
          h('code', { className: 'dsh-push-mono' }, 'npm i ' + pkg.name),
          h(Btn, { mini: true, onClick: () => copyText('npm i ' + pkg.name) },
            t('npmCopyInstall'))),

        h('div', { className: 'dsh-push-actions' },
          h(Btn, { onClick: props.onManage }, t('manageOpen')),
          pkg.links && pkg.links.npm
            ? h('a', {
              className: 'dsh-push-btn',
              href: pkg.links.npm,
              target: '_blank',
              rel: 'noreferrer',
            }, h(Icon, { name: 'external', size: 12 }), t('repoOpen'))
            : null))
      : null);
}

/**
 * npm 包管理弹窗。
 *
 * 意图与 RepoManageModal 完全对齐：一个居中弹窗，顶部是包名与状态，下面
 * 分「概览 / 版本 / 设置」三页。发布新版本也在这里，因为「发布」本就是
 * 这个包的一个动作，而不是一个独立页面。
 *
 * 与 GitHub 那个弹窗的差别只在字段：npm 没有协作者/分支，换成 dist-tags
 * 与依赖；发布用版本号 + 标签，而不是 tag + release notes。
 *
 * @param {{open: boolean, ctx: object, pkg: object, cwd?: string, onClose: () => void, onChanged?: () => void}} props
 */
function NpmPackageModal(props) {
  const ctx = props.ctx;
  const pkg = props.pkg || {};
  const name = typeof pkg.name === 'string' ? pkg.name : '';
  // 从包列表打开时没有目录，所以这个弹窗自己解析一个：
  // 有 props.cwd 用它，否则用用户在目录条里选的。
  const dirState = useNpmDir(ctx, props.cwd || '');
  const cwd = dirState.dir;
  const open = Boolean(props.open && name !== '');

  const [tab, setTab] = useState('overview');
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  /* 发布表单 */
  const [publishVersion, setPublishVersion] = useState('');
  const [publishTag, setPublishTag] = useState('latest');
  const [otp, setOtp] = useState('');
  const [needOtp, setNeedOtp] = useState(false);
  const [publishArm, setPublishArm] = useState(false);
  /* 发布前审查：与 GitHub 推送一致的两步流程。 */
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDone, setReviewDone] = useState(null);

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => { if (aliveRef.current) setNotice(''); }, TOAST_MS);
    return () => clearTimeout(id);
  }, [notice]);

  const load = useCallback(async () => {
    if (name === '') return;
    setLoading(true);
    setError('');
    try {
      const data = await api(ctx, API + '/npm/package?name=' + encodeURIComponent(name));
      if (!aliveRef.current) return;
      const info = data && data.pkg ? data.pkg : null;
      setDetail(info);
      // 发布版本默认填「下一个补丁版」，省掉一次手算。
      if (info && info.latestVersion) {
        const parts = String(info.latestVersion).split('.');
        const patch = Number(parts[2] || 0);
        if (Number.isFinite(patch)) {
          setPublishVersion(parts[0] + '.' + parts[1] + '.' + (patch + 1));
        }
      }
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, [ctx, name]);

  useEffect(() => {
    if (!open) return;
    setTab('overview');
    setDetail(null);
    setError('');
    setNotice('');
    setPublishArm(false);
    setNeedOtp(false);
    setOtp('');
    load();
  }, [open, load]);

  const publish = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await api(ctx, API + '/npm/publish', {
        method: 'POST',
        body: { path: cwd, otp: otp.trim(), tag: publishTag.trim() },
      });
      if (aliveRef.current) {
        setNotice(t('npmPublished', { name: data.name, version: data.version }));
        setPublishArm(false);
        setNeedOtp(false);
        setOtp('');
      }
      await load();
      if (typeof props.onChanged === 'function') props.onChanged();
    } catch (err) {
      if (err.code === 'UNAUTHORIZED') setNeedOtp(true);
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  };

  if (!open) return null;

  const facts = detail
    ? h('div', { className: 'dsh-push-npm-facts' },
      packageFact(t('npmFactVersions'), String(detail.versionCount)),
      packageFact(t('npmFactSize'), formatBytes(detail.unpackedSize)),
      packageFact(t('npmFactFiles'), detail.fileCount === null ? '—' : String(detail.fileCount)),
      packageFact(t('npmFactLicense'), detail.license || '—'),
      packageFact(t('npmFactDeps'), String(Object.keys(detail.dependencies || {}).length)))
    : null;

  const overview = h('div', { className: 'dsh-push-modal-page' },
    facts,
    detail
      ? h('div', { className: 'dsh-push-npm-install' },
        h('code', { className: 'dsh-push-mono' }, 'npm i ' + detail.name + '@' + detail.latestVersion),
        h(Btn, {
          mini: true,
          onClick: () => copyText('npm i ' + detail.name + '@' + detail.latestVersion),
        }, t('npmCopyInstall')))
      : null,
    detail && Object.keys(detail.distTags || {}).length > 0
      ? h('div', { className: 'dsh-push-field' },
        h('span', { className: 'dsh-push-field-label' }, t('npmDistTags')),
        h('div', { className: 'dsh-push-chips' },
          Object.entries(detail.distTags).map(([tag, version]) =>
            h('span', { key: tag, className: 'dsh-push-pill' }, tag + ' → ' + version))))
      : null,
    detail && Object.keys(detail.dependencies || {}).length > 0
      ? h('div', { className: 'dsh-push-field' },
        h('span', { className: 'dsh-push-field-label' }, t('npmDepsOfLatest')),
        h('div', { className: 'dsh-push-npm-depnames' },
          Object.entries(detail.dependencies).slice(0, 30).map(([dep, range]) =>
            h('span', { key: dep, className: 'dsh-push-pill dsh-push-pill--idle' },
              dep + ' ' + range))))
      : null,
    detail && detail.repository
      ? h('div', { className: 'dsh-push-row-hint' }, detail.repository)
      : null);

  const versions = h('div', { className: 'dsh-push-modal-page' },
    detail
      ? h('div', { className: 'dsh-push-npm-versions' },
        detail.versions.map(renderVersionRow))
      : h('div', { className: 'dsh-push-hint' }, loading ? t('loading') : '—'));

  /* 发布页：这是「发布版本」的入口，也是这个弹窗存在的主要理由之一。 */
  const publishPage = h('div', { className: 'dsh-push-modal-page' },
    /* 目录条放在最上面：没有目录时它就是「选择目录」的入口，
     * 而不是让用户对着一句错误提示束手无策。 */
    h(NpmDirBar, {
      ctx,
      dir: cwd,
      onPick: dirState.pick,
      onClear: dirState.clear,
    }),
    h('div', { className: 'dsh-push-hint' }, t('npmPublishHint')),

    h('div', { className: 'dsh-push-field' },
      h('span', { className: 'dsh-push-field-label' }, t('npmPublishTag')),
      h('input', {
        className: 'dsh-push-input',
        type: 'text',
        value: publishTag,
        spellCheck: false,
        style: { width: '160px' },
        onChange: (e) => setPublishTag(e.target.value),
      })),

    needOtp
      ? h('div', { className: 'dsh-push-field' },
        h('span', { className: 'dsh-push-field-label' }, t('npmOtpPlaceholder')),
        h('input', {
          className: 'dsh-push-input',
          type: 'text',
          value: otp,
          inputMode: 'numeric',
          maxLength: 8,
          style: { width: '120px' },
          onChange: (e) => setOtp(e.target.value),
        }))
      : null,

    h('div', { className: 'dsh-push-row-hint' },
      t('npmPublishVersionNote', { version: publishVersion || '—' })),
    /* 审查入口：和 GitHub 推送面板一样，先看清楚再发。 */
    h('div', { className: 'dsh-push-inline' },
      h(Btn, { mini: true, disabled: busy || !cwd, onClick: () => setReviewOpen(true) },
        t('npmReviewOpen'))),

    /* 摘要可点击：直接看结果，不必重新跑一次审查。 */
    reviewDone
      ? h('button', {
        type: 'button',
        className: 'dsh-push-npm-reviewsummary',
        onClick: () => setReviewOpen(true),
      },
        h('div', { className: 'dsh-push-npm-facts' },
          packageFact(t('npmReviewFindings'), String((reviewDone.findings || []).length)),
          packageFact(t('npmReviewBlockerCount'), String((reviewDone.findings || [])
            .filter((row) => row.severity === 'blocker').length))),
        h('span', { className: 'dsh-push-row-hint' }, t('pjViewResult')))
      : null,

    /* 发布是不可逆写操作：走两步确认，和删除仓库那个模式一致。 */
    publishArm
      ? h('div', { className: 'dsh-push-actions' },
        h(Btn, {
          kind: 'danger',
          disabled: busy,
          onClick: publish,
        }, busy ? t('loading') : t('npmPublishConfirm')),
        h(Btn, { disabled: busy, onClick: () => setPublishArm(false) }, t('cancel')))
      : h('div', { className: 'dsh-push-actions' },
        h(Btn, {
          kind: 'primary',
          disabled: busy || !cwd,
          onClick: () => setPublishArm(true),
        }, t('npmPublishAction'))),

    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    notice ? h('div', { className: 'dsh-push-ok' }, notice) : null);

  const page = tab === 'overview' ? overview : (tab === 'versions' ? versions : publishPage);

  return h(Modal, {
    open,
    onClose: props.onClose,
    title: name,
    wide: true,
    footer: [
      h('div', { className: 'dsh-push-modal-status', key: 'status' },
        loading ? h('span', { className: 'dsh-push-row-hint' }, t('loading')) : null,
        notice ? h('div', { className: 'dsh-push-ok' }, notice) : null),
      h(Btn, { key: 'refresh', mini: true, onClick: load }, t('refresh')),
      h(Btn, { key: 'close', onClick: props.onClose }, t('close')),
    ],
  },
    h('div', { className: 'dsh-push-modal-tabs' },
      h(Segmented, {
        value: tab,
        onChange: setTab,
        options: [
          { value: 'overview', label: t('npmTabOverview') },
          { value: 'versions', label: t('npmTabVersions') },
          { value: 'publish', label: t('npmTabPublish') },
        ],
      })),
    h('div', { className: 'dsh-push-modal-body' },
      error && tab !== 'publish' ? h('div', { className: 'dsh-push-error' }, error) : null,
      page),
    h(ProjectReviewDialog, {
      open: reviewOpen,
      ctx,
      cwd,
      // 已有结果时直接进结果页：摘要是「看结果」，不是「再跑一次」。
      initialResult: reviewDone,
      onClose: () => setReviewOpen(false),
      onReviewed: (data) => setReviewDone(data),
    }));
}

