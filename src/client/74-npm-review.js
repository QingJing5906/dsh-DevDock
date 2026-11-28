/* ───────────── npm 发布前审查（复用 GitHub 那套选择方式） ───────────── */

/**
 * 发布前审查对话框。
 *
 * 选择方式与 GitHub 的推送前审查完全一致：勾选审查项、选模型与思考强度、
 * 可加自定义要求。差别只在审查对象——那边看 git diff，这里看「即将发布
 * 的包内容」。
 *
 * 复用同一个 /review/presets 与 /review/models 数据源，所以用户在设置里
 * 保存的自定义预设，两边都能用。
 *
 * @param {{open: boolean, ctx: object, cwd: string, onClose: () => void,
 *   onReviewed?: (result: object) => void}} props
 */
function NpmReviewDialog(props) {
  const ctx = props.ctx;
  const [step, setStep] = useState('configure');
  const [presets, setPresets] = useState({ builtin: [], custom: [], categories: [] });
  const [models, setModels] = useState({ providers: [], default: null });
  const [picked, setPicked] = useState({});
  const [customPrompt, setCustomPrompt] = useState('');
  const [modelValue, setModelValue] = useState({ provider: '', model: '', reasoningEffort: '' });
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  // 已用时间：让「还在跑」和「卡死了」可以区分。
  const [elapsedMs, setElapsedMs] = useState(0);
  /* 运行期间每秒刷新已用时间。清理函数确保关闭后不再计时。
   * 这个计时器是「让人理解在等什么」的关键：
   * 没有它，界面停在同一个画面，用户无法区分「还在跑」与「卡死了」。 */
  useEffect(() => {
    if (!running) return undefined;
    const startedAt = Date.now();
    setElapsedMs(0);
    const timer = setInterval(() => {
      if (aliveRef.current) setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  /* 每次打开都重新拉目录：设置里刚改的预设应当立即可见。 */
  useEffect(() => {
    if (!props.open) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const data = await api(ctx, API + '/review/presets');
        if (cancelled || !aliveRef.current) return;
        setPresets({
          builtin: (data && data.builtin) || [],
          custom: (data && data.custom) || [],
          categories: (data && data.categories) || [],
        });
      } catch (err) {
        if (!cancelled && aliveRef.current) setError(err.message);
      }
      try {
        const data = await api(ctx, API + '/review/models');
        if (cancelled || !aliveRef.current) return;
        setModels({
          providers: (data && data.providers) || [],
          default: (data && data.default) || null,
        });
        if (data && data.default) {
          setModelValue({
            provider: data.default.provider || '',
            model: data.default.model || '',
            reasoningEffort: data.default.reasoningEffort || '',
          });
        }
      } catch { /* 没有模型也能只跑规则扫描 */ }
    })();
    return () => { cancelled = true; };
  }, [ctx, props.open]);

  const reset = () => {
    setStep('configure');
    setResult(null);
    setError('');
    setRunning(false);
  };

  const togglePreset = (id) => setPicked((prev) => ({ ...prev, [id]: !prev[id] }));

  const allPresets = [...presets.builtin, ...presets.custom];
  const selectedIds = Object.keys(picked).filter((id) => picked[id]);

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    setStep('running');
    try {
      const data = await api(ctx, API + '/npm/review/run', {
        method: 'POST',
        body: {
          path: props.cwd,
          presetIds: selectedIds,
          customPrompt: customPrompt.trim(),
          provider: modelValue.provider,
          model: modelValue.model,
          reasoningEffort: modelValue.reasoningEffort || undefined,
        },
      });
      if (!aliveRef.current) return;
      setResult(data);
      setStep('result');
      if (typeof props.onReviewed === 'function') props.onReviewed(data);
    } catch (err) {
      if (!aliveRef.current) return;
      setError(err.message);
      setStep('configure');
    } finally {
      if (aliveRef.current) setRunning(false);
    }
  };

  if (!props.open) return null;

  const providerList = models.providers || [];
  const activeProvider = providerList.find((row) => row.id === modelValue.provider);
  const modelList = (activeProvider && activeProvider.models) || [];

  /* ---- 配置页：结构与 GitHub 的 ReviewDialog 一致 ---- */
  const configureBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('npmReviewTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-sub', key: 'model' },
      h('span', { className: 'dsh-push-rv-sub-label' }, t('rvModel')),
      h('select', {
        className: 'dsh-push-select',
        value: modelValue.provider,
        onChange: (e) => setModelValue({ provider: e.target.value, model: '', reasoningEffort: '' }),
      },
        h('option', { value: '' }, t('rvNoModel')),
        providerList.map((row) => h('option', { key: row.id, value: row.id }, row.name || row.id))),
      h('select', {
        className: 'dsh-push-select',
        value: modelValue.model,
        disabled: modelList.length === 0,
        onChange: (e) => setModelValue(Object.assign({}, modelValue, { model: e.target.value, reasoningEffort: '' })),
      },
        h('option', { value: '' }, '—'),
        modelList.map((row) => h('option', { key: row.id, value: row.id }, row.name || row.id)))),

    h('div', { className: 'dsh-push-rv-divider', key: 'd1' }),

    /* 唯一可滚动的区域：预设可能很多，其余部分保持不动、页脚始终可达。 */
    h('div', { className: 'dsh-push-rv-scroll', key: 'presets' },
      presets.categories.map((category) => {
        const inCategory = allPresets.filter((preset) => preset.category === category.id);
        if (inCategory.length === 0) return null;
        return h('div', { className: 'dsh-push-rv-group', key: category.id },
          h('div', { className: 'dsh-push-rv-group-head' }, category.label || category.title),
          h('div', { className: 'dsh-push-rv-cards' }, inCategory.map((preset) => {
            const on = Boolean(picked[preset.id]);
            return h('button', {
              key: preset.id,
              type: 'button',
              className: 'dsh-push-rv-card' + (on ? ' is-on' : ''),
              'aria-pressed': on ? 'true' : 'false',
              onClick: () => togglePreset(preset.id),
            },
              h('span', { className: 'dsh-push-rv-card-check' },
                on ? h(Icon, { name: 'check', size: 11 }) : null),
              h('span', { className: 'dsh-push-rv-card-main' },
                h('span', { className: 'dsh-push-rv-card-title' }, preset.title),
                h('span', { className: 'dsh-push-rv-card-desc' }, preset.description || '')));
          })));
      })),

    h('div', { className: 'dsh-push-rv-divider', key: 'd2' }),

    h('div', { className: 'dsh-push-rv-custom', key: 'custom' },
      h('div', { className: 'dsh-push-rv-custom-head' },
        h('span', null, t('rvCustomPrompt'))),
      h('textarea', {
        className: 'dsh-push-rv-textarea',
        placeholder: t('rvCustomPlaceholder'),
        value: customPrompt,
        onChange: (e) => setCustomPrompt(e.target.value),
      })),

    props.cwd === ''
      ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'nodir' }, t('npmReviewNeedDir'))
      : null,
    error ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'err' }, error) : null,
  ];

  const configureFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'count' },
      selectedIds.length > 0
        ? t('rvSelected', { n: selectedIds.length })
        : t('rvSelectionEmpty')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h('span', { className: 'dsh-push-rv-muted', key: 'busyhint' },
      running ? t('rvRunningFooter') : ''),
    h(Btn, { key: 'cancel', onClick: props.onClose }, t('rvCancel')),
    h(Btn, {
      key: 'run',
      kind: 'primary',
      disabled: running || props.cwd === '',
      onClick: run,
    }, running ? t('rvRunning') : t('rvRun')),
  ];

  /* ---- 结果页 ---- */
  const findings = (result && result.findings) || [];
  const blockers = findings.filter((row) => row.severity === 'blocker').length;

  const resultBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('npmReviewResultTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-summary', key: 'summary' },
      (result && result.summary) || ''),

    result && result.degraded
      ? h('div', { className: 'dsh-push-rv-muted', key: 'degraded' }, t('rvDegraded'))
      : null,
    props.cwd === ''
      ? null
      : null,

    h('div', { className: 'dsh-push-rv-scroll', key: 'findings' },
      findings.length === 0
        ? h('div', { className: 'dsh-push-ok' }, t('rvNoFindings'))
        : h('div', { className: 'dsh-push-rv-findings' }, findings.map((finding, index) => h('div', {
          key: (finding.id || finding.file || 'f') + ':' + index,
          className: 'dsh-push-rv-finding ' + (SEVERITY_TONE[finding.severity] || ''),
        },
          h('div', { className: 'dsh-push-rv-finding-head' },
            h('span', { className: 'dsh-push-rv-sev' },
              h('span', { className: 'dsh-push-rv-dot' }),
              t(SEVERITY_LABEL[finding.severity] || 'rvSeverityInfo')),
            h('span', { className: 'dsh-push-rv-finding-title' }, finding.title)),
          finding.detail
            ? h('div', { className: 'dsh-push-rv-finding-detail' }, finding.detail)
            : null,
          finding.file
            ? h('div', { className: 'dsh-push-rv-finding-file' }, finding.file)
            : null)))),

    blockers > 0
      ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'blocked' }, t('npmReviewBlocker'))
      : null,
  ];

  const resultFooter = [
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'again', onClick: reset }, t('rvRunAgain')),
    h(Btn, { key: 'done', kind: 'primary', onClick: () => { reset(); props.onClose(); } }, t('rvDone')),
  ];

  /* ---- 运行中：说明正在做什么，并显示已用时间 ---- */
  const runningBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('npmReviewRunningTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-scroll', key: 'body' },
      h('div', { className: 'dsh-push-npm-reviewrunning' },
        /* 三步说明：用户能对上「现在到哪一步了」。 */
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot is-done' }),
          h('span', null, t('npmReviewStep1'))),
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot is-done' }),
          h('span', null, t('npmReviewStep2'))),
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot is-active' }),
          h('span', null,
            modelValue.model
              ? t('npmReviewStep3Model', { model: modelValue.model })
              : t('npmReviewStep3Rules'))),

        h('div', { className: 'dsh-push-npm-elapsed' },
          t('npmReviewElapsed', { s: Math.floor(elapsedMs / 1000) })),

        h('div', { className: 'dsh-push-hint' }, t('npmReviewWaitHint')),

        /* 没有模型时会很快，有模型则可能需要几十秒。 */
        modelValue.model
          ? h('div', { className: 'dsh-push-row-hint' }, t('npmReviewSlowHint'))
          : null)),
  ];

  return h(Modal, {
    open: props.open,
    // bare：对话框自己渲染头部（标题 + 关闭），避免出现两条标题栏。
    bare: true,
    wide: true,
    onClose: () => { reset(); props.onClose(); },
    footer: step === 'result' ? resultFooter : configureFooter,
  }, step === 'running' ? runningBody
    : (step === 'result' ? resultBody : configureBody));
}
