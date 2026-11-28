/* ───────────── 统一项目审查（一次覆盖 git + npm） ───────────── */

/**
 * 把审查结果整理成可复制的提示词。
 *
 * 用户原来的做法是手动把问题复制给智能体——这一步应该由界面代劳。
 *
 * @param {object[]} findings 选中的问题
 * @param {string} cwd 项目目录
 * @returns {string}
 */
function buildFixPrompt(findings, cwd) {
  const lines = [
    '请修复以下审查发现的问题。',
    '',
    '项目目录：' + (cwd || '（未指定）'),
    '需要修复 ' + findings.length + ' 处：',
    '',
  ];
  for (const [index, finding] of findings.entries()) {
    lines.push((index + 1) + '. [' + finding.severity + '] ' + finding.title);
    if (finding.file) lines.push('   文件：' + finding.file);
    if (finding.line) lines.push('   行号：' + finding.line);
    if (finding.detail) lines.push('   说明：' + finding.detail);
    lines.push('');
  }
  lines.push('要求：只修改上述问题涉及的地方，不要顺带重构无关代码。');
  lines.push('修改完成后列出每个文件改了什么。');
  return lines.join('\n');
}

/**
 * 项目级审查：一次跑完，覆盖 git 未提交改动与 npm 包内容。
 *
 * 与之前两个独立审查的区别：
 *   - 内容一次收齐，模型只看一遍，同一问题不会报两遍
 *   - 每条结果带 scope（git / npm），界面据此分组
 *   - 结果可多选，能一键复制修复提示词
 *
 * @param {{open: boolean, ctx: object, cwd: string, onClose: () => void,
 *   onReviewed?: (result: object) => void, initialStep?: string}} props
 */
function ProjectReviewDialog(props) {
  const ctx = props.ctx;
  const [step, setStep] = useState('configure');
  const [presets, setPresets] = useState({ builtin: [], custom: [], categories: [] });
  const [models, setModels] = useState({ providers: [], default: null });
  const [picked, setPicked] = useState({});
  const [customPrompt, setCustomPrompt] = useState('');
  const [modelValue, setModelValue] = useState({ provider: '', model: '', reasoningEffort: '' });
  const [includeGit, setIncludeGit] = useState(true);
  const [includePack, setIncludePack] = useState(true);
  const [result, setResult] = useState(props.initialResult || null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  /* 结果页里被勾选的问题（用于一键复制修复提示词）。 */
  const [chosenFindings, setChosenFindings] = useState({});
  const [copied, setCopied] = useState(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  /* 打开时若已带结果（用户点了摘要卡片），直接进结果页。 */
  useEffect(() => {
    if (!props.open) return;
    if (props.initialResult) {
      setResult(props.initialResult);
      setStep('result');
    } else if (!result) {
      setStep(props.initialStep || 'configure');
    }
  }, [props.open, props.initialResult, props.initialStep, result]);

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
        setModels({ providers: (data && data.providers) || [], default: (data && data.default) || null });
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

  useEffect(() => {
    if (!running) return undefined;
    const startedAt = Date.now();
    setElapsedMs(0);
    const timer = setInterval(() => {
      if (aliveRef.current) setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  const togglePreset = (id) => setPicked((prev) => ({ ...prev, [id]: !prev[id] }));
  const allPresets = [...presets.builtin, ...presets.custom];
  const selectedIds = Object.keys(picked).filter((id) => picked[id]);
  const providerList = models.providers || [];
  const activeProvider = providerList.find((row) => row.id === modelValue.provider);
  const modelList = (activeProvider && activeProvider.models) || [];

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    setChosenFindings({});
    setStep('running');
    try {
      const data = await api(ctx, API + '/review/project', {
        method: 'POST',
        body: {
          path: props.cwd,
          presetIds: selectedIds,
          customPrompt: customPrompt.trim(),
          provider: modelValue.provider,
          model: modelValue.model,
          reasoningEffort: modelValue.reasoningEffort || undefined,
          includeGit,
          includePack,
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

  const close = () => {
    setRunning(false);
    setError('');
    props.onClose();
  };

  if (!props.open) return null;

  /* ---- 配置页 ---- */
  const configureBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('pjReviewTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button', className: 'dsh-push-iconbtn',
        title: t('rvClose'), 'aria-label': t('rvClose'), onClick: close,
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

    /* 审查范围：这是「统一入口」的核心，一个开关决定覆盖哪些内容。 */
    h('div', { className: 'dsh-push-rv-sub', key: 'scope' },
      h('span', { className: 'dsh-push-rv-sub-label' }, t('pjScope')),
      h('label', { className: 'dsh-push-inline' },
        h('input', {
          type: 'checkbox', checked: includeGit,
          onChange: (e) => setIncludeGit(e.target.checked),
        }),
        h('span', { className: 'dsh-push-row-hint' }, t('pjScopeGit'))),
      h('label', { className: 'dsh-push-inline' },
        h('input', {
          type: 'checkbox', checked: includePack,
          onChange: (e) => setIncludePack(e.target.checked),
        }),
        h('span', { className: 'dsh-push-row-hint' }, t('pjScopeNpm')))),

    h('div', { className: 'dsh-push-rv-divider', key: 'd1' }),

    h('div', { className: 'dsh-push-rv-scroll', key: 'presets' },
      presets.categories.map((category) => {
        const inCategory = allPresets.filter((preset) => preset.category === category.id);
        if (inCategory.length === 0) return null;
        return h('div', { className: 'dsh-push-rv-group', key: category.id },
          h('div', { className: 'dsh-push-rv-group-head' }, category.label || category.title),
          h('div', { className: 'dsh-push-rv-cards' }, inCategory.map((preset) => {
            const on = Boolean(picked[preset.id]);
            return h('button', {
              key: preset.id, type: 'button',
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
      h('div', { className: 'dsh-push-rv-custom-head' }, h('span', null, t('rvCustomPrompt'))),
      h('textarea', {
        className: 'dsh-push-rv-textarea',
        placeholder: t('rvCustomPlaceholder'),
        value: customPrompt,
        onChange: (e) => setCustomPrompt(e.target.value),
      })),

    props.cwd === ''
      ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'nodir' }, t('pjNeedDir'))
      : null,
    error ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'err' }, error) : null,
  ];

  /* ---- 运行中 ---- */
  const runningBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('pjReviewRunning')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button', className: 'dsh-push-iconbtn',
        title: t('rvClose'), 'aria-label': t('rvClose'), onClick: close,
      }, h(Icon, { name: 'close', size: 13 }))),
    h('div', { className: 'dsh-push-rv-scroll', key: 'body' },
      h('div', { className: 'dsh-push-npm-reviewrunning' },
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot' + (includeGit ? ' is-done' : '') }),
          h('span', null, t('pjStepGit'))),
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot' + (includePack ? ' is-done' : '') }),
          h('span', null, t('pjStepNpm'))),
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot is-active' }),
          h('span', null, modelValue.model
            ? t('pjStepModel', { model: modelValue.model })
            : t('pjStepRules'))),
        h('div', { className: 'dsh-push-npm-elapsed' },
          t('npmReviewElapsed', { s: Math.floor(elapsedMs / 1000) })),
        h('div', { className: 'dsh-push-hint' }, t('pjWaitHint')))),
  ];

  /* ---- 结果页：可多选 + 一键复制修复提示词 ---- */
  const findings = (result && result.findings) || [];
  const chosenList = findings.filter((row, index) => chosenFindings[index]);
  const toggleFinding = (index) => setChosenFindings((prev) => ({ ...prev, [index]: !prev[index] }));
  const allChosen = findings.length > 0 && chosenList.length === findings.length;

  const copyFix = async () => {
    const target = chosenList.length > 0 ? chosenList : findings;
    const ok = await copyText(buildFixPrompt(target, props.cwd));
    if (aliveRef.current) {
      setCopied(ok);
      setTimeout(() => { if (aliveRef.current) setCopied(false); }, 2000);
    }
  };

  const findingCard = (finding, index) => h('label', {
    key: index,
    className: 'dsh-push-rv-finding ' + (SEVERITY_TONE[finding.severity] || '')
      + (chosenFindings[index] ? ' is-picked' : ''),
  },
    h('input', {
      type: 'checkbox',
      className: 'dsh-push-rv-finding-pick',
      checked: Boolean(chosenFindings[index]),
      onChange: () => toggleFinding(index),
    }),
    h('span', { className: 'dsh-push-rv-finding-body' },
      h('span', { className: 'dsh-push-rv-finding-head' },
        h('span', { className: 'dsh-push-rv-sev' },
          h('span', { className: 'dsh-push-rv-dot' }),
          t(SEVERITY_LABEL[finding.severity] || 'rvSeverityInfo')),
        finding.scope
          ? h('span', { className: 'dsh-push-pill dsh-push-pill--idle' }, finding.scope)
          : null,
        h('span', { className: 'dsh-push-rv-finding-title' }, finding.title)),
      finding.detail ? h('span', { className: 'dsh-push-rv-finding-detail' }, finding.detail) : null,
      finding.file ? h('span', { className: 'dsh-push-rv-finding-file' }, finding.file) : null));

  const resultBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('pjReviewResult')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button', className: 'dsh-push-iconbtn',
        title: t('rvClose'), 'aria-label': t('rvClose'), onClick: close,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-summary', key: 'summary' }, (result && result.summary) || ''),

    result && result.degraded
      ? h('div', { className: 'dsh-push-rv-muted', key: 'degraded' }, t('rvDegraded'))
      : null,

    result && (result.skipped || []).length > 0
      ? h('div', { className: 'dsh-push-rv-muted', key: 'skipped' },
        t('pjSkipped') + ' ' + result.skipped.map((row) => row.scope + '：' + row.reason).join('；'))
      : null,

    h('div', { className: 'dsh-push-rv-scroll', key: 'findings' },
      findings.length === 0
        ? h('div', { className: 'dsh-push-ok' }, t('rvNoFindings'))
        : h('div', { className: 'dsh-push-rv-findings' }, findings.map(findingCard))),
  ];

  /* ---- footer ---- */
  const configureFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'count' },
      selectedIds.length > 0 ? t('rvSelected', { n: selectedIds.length }) : t('rvSelectionEmpty')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'cancel', onClick: close }, t('rvCancel')),
    h(Btn, {
      key: 'run', kind: 'primary',
      disabled: running || props.cwd === '',
      onClick: run,
    }, t('pjRun')),
  ];

  const runningFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'busy' }, t('rvRunningFooter')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'cancel', onClick: close }, t('rvCancel')),
  ];

  const resultFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'count' },
      chosenList.length > 0
        ? t('pjChosen', { n: chosenList.length })
        : t('pjChooseHint')),
    /* 全选/取消全选：问题多时不用一个个点。 */
    findings.length > 1
      ? h(Btn, {
        key: 'all',
        mini: true,
        onClick: () => {
          const next = {};
          if (!allChosen) findings.forEach((row, index) => { next[index] = true; });
          setChosenFindings(next);
        },
      }, allChosen ? t('pjChooseNone') : t('pjChooseAll'))
      : null,
    h(Btn, {
      key: 'copy',
      mini: true,
      disabled: findings.length === 0,
      onClick: copyFix,
    }, copied ? t('pjCopied') : t('pjCopyPrompt')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'again', onClick: () => { setResult(null); setStep('configure'); } }, t('rvRunAgain')),
    h(Btn, { key: 'done', kind: 'primary', onClick: close }, t('rvDone')),
  ];

  return h(Modal, {
    open: props.open,
    bare: true,
    wide: true,
    onClose: close,
    footer: step === 'result' ? resultFooter : (step === 'running' ? runningFooter : configureFooter),
  }, step === 'running' ? runningBody : (step === 'result' ? resultBody : configureBody));
}

