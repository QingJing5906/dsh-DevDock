    /* ───────────── npm：工作区依赖检查（本地读 package.json） ───────────── */    /* ───────────── npm：工作区依赖检查（本地读 package.json） ───────────── */

/**
 * 工作区依赖检查。
 *
 * 这是 npm 模块里唯一「不需要跳去别处」的重头功能：读本目录的
 * package.json，把每个依赖的版本号拿去问 registry，然后按「已最新 /
 * 有更新 / 读取失败」分组显示。
 *
 * @param {{ctx: object, cwd: string}} props
 */
function NpmDepsSection(props) {
  const ctx = props.ctx;
  const cwd = props.cwd || '';
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    if (cwd === '') return;
    setBusy(true);
    setError('');
    try {
      const data = await api(ctx, API + '/npm/deps?path=' + encodeURIComponent(cwd));
      if (aliveRef.current) setResult(data);
    } catch (err) {
      if (aliveRef.current) { setError(err.message); setResult(null); }
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }, [ctx, cwd]);

  useEffect(() => { load(); }, [load]);

  const items = (result && result.items) || [];
  const outdated = items.filter((row) => row.outdated);
  const current = items.filter((row) => !row.outdated && row.latest);
  const failed = items.filter((row) => row.error);

  const renderRow = (row) => h('div', { key: row.group + ':' + row.name, className: 'dsh-push-npm-dep' },
    h('span', { className: 'dsh-push-npm-dep-name' }, row.name),
    h('span', { className: 'dsh-push-npm-dep-range' }, row.range),
    h('span', { className: 'dsh-push-npm-dep-latest' },
      row.error ? '—' : 'v' + row.latest),
    row.outdated
      ? h('span', { className: 'dsh-push-pill dsh-push-pill--warn' }, t('npmDepOutdated'))
      : (row.error
        ? h('span', { className: 'dsh-push-pill' }, t('npmDepUnknown'))
        : h('span', { className: 'dsh-push-pill' }, t('npmDepCurrent'))));

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmDepsTitle')),
      h('div', { className: 'dsh-push-inline' },
        result
          ? h('span', { className: 'dsh-push-row-hint' },
            t('npmDepsSummary', { total: result.total, outdated: result.outdated }))
          : null,
        h(Btn, { mini: true, disabled: busy, onClick: load },
          busy ? t('loading') : t('refresh')))),

    cwd === ''
      ? h('div', { className: 'dsh-push-hint' }, t('npmDepsNoCwd'))
      : (error
        ? h('div', { className: 'dsh-push-error' }, error)
        : (busy && result === null
          ? h('div', { className: 'dsh-push-hint' }, t('npmDepsReading'))
          : (result === null
            ? null
            : (result.total === 0
              ? h('div', { className: 'dsh-push-hint' }, t('npmDepsEmpty'))
              : h('div', { className: 'dsh-push-npm-deps' },
                outdated.length > 0
                  ? h('div', { className: 'dsh-push-npm-depgroup' },
                    h('div', { className: 'dsh-push-npm-depgroup-head' },
                      t('npmDepGroupOutdated') + ' · ' + outdated.length),
                    outdated.map(renderRow))
                  : null,
                current.length > 0
                  ? h('div', { className: 'dsh-push-npm-depgroup' },
                    h('div', { className: 'dsh-push-npm-depgroup-head' },
                      t('npmDepGroupCurrent') + ' · ' + current.length),
                    current.map(renderRow))
                  : null,
                failed.length > 0
                  ? h('div', { className: 'dsh-push-npm-depgroup' },
                    h('div', { className: 'dsh-push-npm-depgroup-head' },
                      t('npmDepGroupFailed') + ' · ' + failed.length),
                    failed.map(renderRow))
                  : null))))));
}

