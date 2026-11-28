/* ───────────── Cloudflare 工作区标签页（部署） ───────────── */

/**
 * 工作区标签页的 Cloudflare 一页：项目级部署。
 * @param {{ctx: object, scope?: {cwd: string, repoRoot?: string}}} props
 */
function CloudflareWorkspaceTab(props) {
  const ctx = props.ctx;
  const cwd = (props.scope && (props.scope.repoRoot || props.scope.cwd)) || '';
  const [kind, setKind] = useState(null);
  const [detecting, setDetecting] = useState(false);
  const [projects, setProjects] = useState(null);
  const [project, setProject] = useState('');
  const [workerName, setWorkerName] = useState('');
  const [branch, setBranch] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [initOpen, setInitOpen] = useState(false);
  const [initName, setInitName] = useState('');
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

  const detect = useCallback(async () => {
    if (!cwd) return;
    setDetecting(true);
    setError('');
    try {
      const data = await api(ctx, API + '/cf/detect?path=' + encodeURIComponent(cwd));
      if (aliveRef.current) setKind(data && data.kind ? data.kind.type : null);
    } catch (err) {
      if (aliveRef.current) { setError(err.message); setKind(null); }
    } finally {
      if (aliveRef.current) setDetecting(false);
    }
  }, [ctx, cwd]);

  const loadProjects = useCallback(async () => {
    try {
      const data = await api(ctx, API + '/cf/projects');
      if (!aliveRef.current) return;
      const items = data.items || [];
      setProjects(items);
      if (items.length === 1) setProject(items[0].name);
    } catch (err) {
      if (aliveRef.current && err.code !== 'NO_ACCOUNT') setError(err.message);
      if (aliveRef.current) setProjects([]);
    }
  }, [ctx]);

  useEffect(() => { detect(); loadProjects(); }, [detect, loadProjects]);

  const deploy = async () => {
    setBusy('deploy');
    setError('');
    setResult(null);
    try {
      const body = {
        path: cwd,
        kind,
        project: kind === 'pages' ? project.trim() : undefined,
        name: kind === 'worker' ? workerName.trim() : undefined,
        branch: kind === 'pages' && branch.trim() !== '' ? branch.trim() : undefined,
      };
      const data = await api(ctx, API + '/cf/deploy', { method: 'POST', body });
      if (aliveRef.current) setResult(data);
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy('');
    }
  };

  const initWorker = async () => {
    setBusy('init');
    setError('');
    try {
      const data = await api(ctx, API + '/cf/worker/init', {
        method: 'POST',
        body: { path: cwd, name: initName.trim() || undefined },
      });
      if (aliveRef.current) {
        setInitOpen(false);
        setInitName('');
        setNotice(data.created.length > 0 ? t('cfWorkerInited') : t('cfNothingToDo'));
      }
      await detect();
      if (aliveRef.current) setWorkerName(data.name);
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy('');
    }
  };

  const copyUrl = async (url) => {
    const ok = await copyText(url);
    if (aliveRef.current) setNotice(ok ? t('copied') : t('copyFailed'));
  };

  if (!cwd) {
    return h('div', { className: 'dsh-push-pickguide' },
      h(CloudflareMark, { size: 28 }),
      h('div', { className: 'dsh-push-pickguide-title' }, t('cfNeedDir')),
      h('div', { className: 'dsh-push-pickguide-text' }, t('cfNeedDirHint')));
  }

  const kindHint = detecting
    ? h('div', { className: 'dsh-push-hint' }, t('cfDetecting'))
    : kind === 'pages'
      ? h('div', { className: 'dsh-push-cf-kind' }, t('cfDetectPages'))
      : kind === 'worker'
        ? h('div', { className: 'dsh-push-cf-kind' }, t('cfDetectWorker'))
        : h('div', { className: 'dsh-push-cf-empty-state' },
          h('div', { className: 'dsh-push-hint' }, t('cfNotAProject')),
          h('div', { className: 'dsh-push-hint' }, t('cfNotAProjectHint')));

  /* 不是可部署项目时，直接给一条「新建 Worker 项目」的路。 */
  const initBlock = kind === null && !detecting
    ? (initOpen
      ? h('div', { className: 'dsh-push-form' },
        h('input', {
          className: 'dsh-push-input',
          value: initName,
          placeholder: t('cfWorkerNameLabel'),
          spellCheck: false,
          onChange: (e) => setInitName(e.target.value),
        }),
        h('div', { className: 'dsh-push-hint' }, t('cfCreateWorkerHint')),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', mini: true, disabled: busy === 'init', onClick: initWorker }, t('cfWorkerInit')),
          h(Btn, { mini: true, onClick: () => { setInitOpen(false); setInitName(''); } }, t('cancel'))))
      : h('div', { className: 'dsh-push-inline' },
        h(Btn, { mini: true, onClick: () => setInitOpen(true) }, t('cfCreateWorker'))))
    : null;

  const projectSelect = kind === 'pages' && projects && projects.length > 0
    ? h('select', {
      className: 'dsh-push-select',
      value: project,
      onChange: (e) => setProject(e.target.value),
    },
      h('option', { value: '' }, t('cfPickProject')),
      projects.map((p) => h('option', { key: p.name, value: p.name }, p.name)))
    : null;

  const deployForm = kind === null
    ? null
    : h('div', { className: 'dsh-push-group' },
      kind === 'pages'
        ? (projectSelect || h('input', {
          className: 'dsh-push-input',
          value: project,
          placeholder: t('cfProjectName'),
          spellCheck: false,
          onChange: (e) => setProject(e.target.value),
        }))
        : h('input', {
          className: 'dsh-push-input',
          value: workerName,
          placeholder: t('cfNeedWorker'),
          spellCheck: false,
          onChange: (e) => setWorkerName(e.target.value),
        }),
      kind === 'pages'
        ? h('input', {
          className: 'dsh-push-input',
          value: branch,
          placeholder: t('cfBranchOptional'),
          spellCheck: false,
          onChange: (e) => setBranch(e.target.value),
        })
        : null,
      h('div', { className: 'dsh-push-inline' },
        h(Btn, {
          kind: 'primary',
          disabled: Boolean(busy) || (kind === 'pages' && project.trim() === '') || (kind === 'worker' && workerName.trim() === ''),
          onClick: deploy,
        }, busy === 'deploy' ? t('cfDeploying') : t('cfDeployAction')),
        h(Btn, { disabled: Boolean(busy), onClick: () => setReviewOpen(true) }, t('cfReviewOpen'))));

  const deployUrl = result
    ? (result.kind === 'pages' ? (result.deployment && result.deployment.url) : result.url)
    : '';

  const resultBlock = result
    ? h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, result.kind === 'pages' ? t('cfDeployedPages') : t('cfDeployedWorker'))),
      deployUrl
        ? h('div', { className: 'dsh-push-cf-deploy-url' },
          h('a', {
            href: deployUrl,
            target: '_blank',
            rel: 'noopener',
            className: 'dsh-push-mono',
            title: deployUrl,
          }, deployUrl),
          h(Btn, { mini: true, onClick: () => copyUrl(deployUrl) }, t('copy')))
        : null,
      result.dashUrl
        ? h('div', { className: 'dsh-push-inline' },
          h(Btn, { mini: true, onClick: () => { try { window.open(result.dashUrl, '_blank', 'noopener'); } catch { /* ignore */ } } }, t('cfDeployOpenDash')))
        : null)
    : null;

  return h('div', null,
    h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, t('cfDeployTitle')),
        h(Btn, { mini: true, disabled: detecting, onClick: () => { detect(); loadProjects(); } },
          detecting ? t('cfDetecting') : t('refresh'))),
      kindHint,
      initBlock,
      h('div', { className: 'dsh-push-hint dsh-push-cf-path', title: cwd }, cwd)),
    deployForm,
    resultBlock,
    notice ? h('div', { className: 'dsh-push-hint' }, notice) : null,
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    h(CloudflareReviewDialog, {
      open: reviewOpen,
      ctx,
      cwd,
      kind,
      onClose: () => setReviewOpen(false),
      onReviewed: () => {},
    }));
}

/**
 * 部署前审查弹窗（Cloudflare 版）。
 * @param {{ctx: object, open: boolean, cwd: string, kind: string|null,
 *   onClose: () => void, onReviewed?: (data: object) => void}} props
 */
function CloudflareReviewDialog(props) {
  const ctx = props.ctx;
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => {
    if (props.open) { setResult(null); setError(''); }
  }, [props.open]);

  if (!props.open) return null;

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    try {
      const data = await api(ctx, API + '/cf/review', {
        method: 'POST',
        body: { path: props.cwd, kind: props.kind || undefined },
      });
      if (aliveRef.current) {
        setResult(data);
        if (typeof props.onReviewed === 'function') props.onReviewed(data);
      }
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setRunning(false);
    }
  };

  const findings = result ? result.findings || [] : [];
  const blockers = findings.filter((f) => f.severity === 'blocker').length;

  const body = running
    ? h('div', { className: 'dsh-push-hint' }, t('rvRunning'))
    : result
      ? h('div', { className: 'dsh-push-cf-review' },
        blockers > 0 ? h('div', { className: 'dsh-push-error' }, t('cfReviewBlocker')) : null,
        findings.length === 0
          ? h('div', { className: 'dsh-push-hint' }, t('cfReviewNone'))
          : h('div', { className: 'dsh-push-rv-findings' },
            findings.map((f, i) => h('div', { key: i, className: 'dsh-push-rv-finding' },
              h('span', { className: 'dsh-push-rv-sev dsh-push-rv-sev--' + f.severity },
                h('span', { className: 'dsh-push-rv-dot' }),
                t(SEVERITY_LABEL[f.severity] || 'rvSeverityInfo')),
              h('span', { className: 'dsh-push-rv-finding-body' },
                h('span', { className: 'dsh-push-rv-finding-head' },
                  h('span', { className: 'dsh-push-rv-finding-title' }, f.title)),
                f.detail ? h('span', { className: 'dsh-push-rv-finding-detail' }, f.detail) : null,
                f.file ? h('span', { className: 'dsh-push-rv-finding-file' }, f.file) : null)))),
        h('div', { className: 'dsh-push-hint' }, result.summary))
      : h('div', { className: 'dsh-push-hint' }, t('cfReviewHint'));

  return h(Modal, {
    open: true,
    onClose: props.onClose,
    title: t('cfReviewOpen'),
    footer: [
      h(Btn, { key: 'run', kind: 'primary', disabled: running, onClick: run }, running ? t('rvRunning') : t('pjRun')),
      h(Btn, { key: 'close', onClick: props.onClose }, t('close')),
    ],
  },
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    body);
}

