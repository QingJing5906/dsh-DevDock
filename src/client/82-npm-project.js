/* ───────────── npm 工作区（仅右侧标签页：这个项目自己的事） ───────────── */

/**
 * 项目视角的 npm 面板。
 *
 * 标签页绑定的是一个目录，所以这里只讲「这个项目」：它是谁、能不能发布、
 * 依赖新不新。换一个目录就是另一套信息——这才是这个入口存在的理由。
 *
 * @param {{ctx: object, cwd: string}} props
 */
function NpmProjectPanel(props) {
  const ctx = props.ctx;
  const [manifest, setManifest] = useState(null);
  const [preflight, setPreflight] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // 目录：工作区标签页有 scope 时以它为准，否则用面板里选的。
  const dirState = useNpmDir(ctx, props.cwd || '');
  const cwd = dirState.dir;
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDone, setReviewDone] = useState(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    if (cwd === '') return;
    setBusy(true);
    setError('');
    const params = '?path=' + encodeURIComponent(cwd);
    const [deps, checks] = await Promise.all([
      api(ctx, API + '/npm/deps' + params).catch((err) => ({ __error: err.message })),
      api(ctx, API + '/npm/preflight' + params).catch((err) => ({ __error: err.message })),
    ]);
    if (!aliveRef.current) return;
    setManifest(deps && !deps.__error ? deps : null);
    setPreflight(checks && !checks.__error ? checks : null);
    if ((deps && deps.__error) || (checks && checks.__error)) {
      setError((deps && deps.__error) || (checks && checks.__error));
    }
    if (aliveRef.current) setBusy(false);
  }, [ctx, cwd]);

  useEffect(() => { load(); }, [load]);

  /* 没有目录时也要给出完整控件：目录条用来选，审查入口保留
   * （审查会提示先选目录），只有依赖目录的数据分组隐藏。
   * 之前这里直接 return，导致整个面板只剩一句提示。 */
  if (cwd === '') {
    return h('div', { className: 'dsh-push-npm-project' },
      h(NpmDirBar, { ctx, dir: cwd, onPick: dirState.pick }),
      h('div', { className: 'dsh-push-hint' }, t('npmDepsNoCwd')),
      h('div', { className: 'dsh-push-group' },
        h('div', { className: 'dsh-push-group-head' },
          h('span', null, t('npmReviewTitle')),
          h(Btn, { mini: true, onClick: () => setReviewOpen(true) }, t('npmReviewOpen'))),
        h('div', { className: 'dsh-push-row-hint' }, t('npmReviewHint'))),
      h(ProjectReviewDialog, {
        open: reviewOpen,
        ctx,
        cwd,
        onClose: () => setReviewOpen(false),
        onReviewed: (data) => setReviewDone(data),
      }));
  }

  /* 没有 package.json：给出创建入口，而不是一句死路提示。 */
  if (!busy && !manifest && !preflight && error) {
    return h('div', { className: 'dsh-push-npm-project' },
      h(NpmDirBar, { ctx, dir: cwd, onPick: dirState.pick, onClear: dirState.clear }),
      h(NpmInitCard, { ctx, cwd, onCreated: load }),
      h('div', { className: 'dsh-push-hint' }, error));
  }

  const TONE = {
    fail: 'dsh-push-sev--blocker',
    warn: 'dsh-push-sev--medium',
    info: 'dsh-push-sev--info',
    pass: 'dsh-push-sev--low',
  };

  const checks = (preflight && preflight.checks) || [];
  const checkRow = (rowItem) => h('div', { key: rowItem.id, className: 'dsh-push-npm-check' },
    h('span', { className: 'dsh-push-sev ' + (TONE[rowItem.level] || '') },
      h('span', { className: 'dsh-push-rv-dot' })),
    h('span', { className: 'dsh-push-npm-check-msg' }, rowItem.message),
    rowItem.hint ? h('span', { className: 'dsh-push-row-hint' }, rowItem.hint) : null);

  const facts = manifest
    ? h('div', { className: 'dsh-push-npm-facts' },
      packageFact(t('npmPkgName'), manifest.name || '—'),
      packageFact(t('npmPkgVersion'), manifest.version || '—'),
      packageFact(t('npmFactDeps'), String(manifest.total || 0)))
    : null;

  const verdict = preflight
    ? h('div', { className: 'dsh-push-npm-checkhead' },
      h('span', { className: 'dsh-push-row-hint' }, t('npmPreflightTitle')),
      h('span', {
        className: 'dsh-push-pill' + (preflight.publishable ? '' : ' dsh-push-pill--warn'),
      }, preflight.publishable ? t('npmPreflightOk') : t('npmPreflightBlocked')))
    : null;

  const checkList = checks.length > 0
    ? h('div', { className: 'dsh-push-npm-checks' }, checks.map(checkRow))
    : null;

  const group = h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmProjectTitle')),
      h(Btn, { mini: true, disabled: busy, onClick: load },
        busy ? t('loading') : t('refresh'))),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    facts,
    verdict,
    checkList);

  return h('div', { className: 'dsh-push-npm-project' },
    h(NpmDirBar, { ctx, dir: cwd, onPick: dirState.pick, onClear: dirState.clear }),
    group,

    /* 发布前审查：三处 npm 面板都有这个入口，行为一致。 */
    h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, t('npmReviewTitle')),
        h(Btn, { mini: true, onClick: () => setReviewOpen(true) }, t('npmReviewOpen'))),
      reviewDone
        ? h('div', { className: 'dsh-push-npm-facts' },
          packageFact(t('npmReviewFindings'), String((reviewDone.findings || []).length)),
          packageFact(t('npmReviewBlockerCount'), String((reviewDone.findings || [])
            .filter((row) => row.severity === 'blocker').length)))
        : h('div', { className: 'dsh-push-row-hint' }, t('npmReviewHint'))),

    h(NpmPackPanel, { ctx, cwd }),
    h(NpmDepsSection, { ctx, cwd }),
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

