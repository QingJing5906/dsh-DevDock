/* ───────────── Cloudflare 左栏仪表盘 ───────────── */

/**
 * Cloudflare 面板（左栏 main 页）：四块内嵌管理界面。
 *
 *   Pages  —— 项目列表、部署历史、回滚、删除
 *   Workers—— 列表、详情、删除
 *   域名   —— 列表、DNS 记录增删改查、清缓存、开发模式
 *   路由   —— Worker 路由列表、新增、删除
 *
 * 所有操作都走 Host API，因此不必打开浏览器；控制台链接只作为补充入口
 * 保留在每行末尾。
 *
 * @param {{ctx: object, reloadKey?: number}} props
 */
function CloudflarePanel(props) {
  const ctx = props.ctx;
  const [tab, setTab] = useState('pages');
  const [loading, setLoading] = useState(true);
  const [needAccount, setNeedAccount] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [accountId, setAccountId] = useState('');
  const [notice, setNotice] = useState('');

  const [projects, setProjects] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [zones, setZones] = useState([]);
  const [routes, setRoutes] = useState([]);

  // 展开的详情（同一时刻只展开一个）
  const [openProject, setOpenProject] = useState('');
  const [deployments, setDeployments] = useState(null);
  const [envs, setEnvs] = useState(null);
  const [envForm, setEnvForm] = useState({ open: false, key: '', value: '', secret: false });
  const [openZone, setOpenZone] = useState('');
  const [dns, setDns] = useState(null);
  const [zoneDetail, setZoneDetail] = useState(null);

  // 表单
  const [newProject, setNewProject] = useState({ open: false, name: '' });
  const [dnsForm, setDnsForm] = useState({ open: false, type: 'A', name: '', content: '', proxied: false, editingId: '' });
  const [routeForm, setRouteForm] = useState({ open: false, script: '', pattern: '' });
  const [deleteArm, setDeleteArm] = useState('');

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

  const run = useCallback(async (fn, label) => {
    if (label) setBusy(label);
    setError('');
    try {
      const result = await fn();
      return result;
    } catch (err) {
      if (aliveRef.current) setError(err.message);
      return null;
    } finally {
      if (aliveRef.current && label) setBusy('');
    }
  }, []);

  const loadAll = useCallback(async () => {
    setError('');
    const [p, w, z] = await Promise.all([
      run(() => api(ctx, API + '/cf/projects')),
      run(() => api(ctx, API + '/cf/workers')),
      run(() => api(ctx, API + '/cf/zones')),
    ]);
    if (!aliveRef.current) return;
    if (p === null && w === null && z === null) {
      setNeedAccount(true);
      setLoading(false);
      return;
    }
    setNeedAccount(false);
    if (p) { setProjects(p.items || []); setAccountId(p.accountId || ''); }
    if (w) setWorkers(w.items || []);
    if (z) setZones(z.items || []);
    // 路由单独取：权限不足时不影响前三块
    const r = await run(() => api(ctx, API + '/cf/routes'));
    if (aliveRef.current && r) setRoutes(r.items || []);
    if (aliveRef.current) setLoading(false);
  }, [ctx, run]);

  useEffect(() => { setLoading(true); loadAll(); }, [loadAll, props.reloadKey]);

  const openDash = (path) => {
    try {
      window.open('https://dash.cloudflare.com/' + encodeURIComponent(accountId) + '/' + path, '_blank', 'noopener');
    } catch { /* ignore */ }
  };

  /* ---------- Pages ---------- */
  const toggleProject = async (name) => {
    if (openProject === name) { setOpenProject(''); setDeployments(null); return; }
    setOpenProject(name);
    setDeployments(null);
    setEnvs(null);
    const [data, env] = await Promise.all([
      run(() => api(ctx, API + '/cf/projects/deployments?name=' + encodeURIComponent(name)), 'deployments'),
      run(() => api(ctx, API + '/cf/projects/env?name=' + encodeURIComponent(name))),
    ]);
    if (!aliveRef.current) return;
    if (data) setDeployments(data.items || []);
    if (env) setEnvs(env.production || []);
  };

  const createProject = async () => {
    const name = newProject.name.trim();
    if (!name) return;
    const ok = await run(() => api(ctx, API + '/cf/projects/create', { method: 'POST', body: { name } }), 'create');
    if (ok) {
      if (aliveRef.current) { setNewProject({ open: false, name: '' }); setNotice(t('cfCreated')); }
      await loadAll();
    }
  };

  /** 保存一条环境变量（同名覆盖）。 */
  const saveEnv = async (project) => {
    const key = envForm.key.trim();
    const value = envForm.value;
    if (!key) return;
    const vars = {};
    vars[key] = { value, type: envForm.secret ? 'secret_text' : 'plain_text' };
    const ok = await run(() => api(ctx, API + '/cf/projects/env', {
      method: 'POST',
      body: { name: project, vars },
    }), 'env');
    if (ok) {
      if (aliveRef.current) { setEnvForm({ open: false, key: '', value: '', secret: false }); setNotice(t('cfEnvSaved')); }
      const env = await run(() => api(ctx, API + '/cf/projects/env?name=' + encodeURIComponent(project)));
      if (aliveRef.current && env) setEnvs(env.production || []);
    }
  };

  const rollback = async (project, deploymentId) => {
    const ok = await run(() => api(ctx, API + '/cf/projects/rollback', {
      method: 'POST',
      body: { name: project, deploymentId },
    }), 'rollback');
    if (ok) {
      if (aliveRef.current) setNotice(t('cfRolledBack'));
      const data = await run(() => api(ctx, API + '/cf/projects/deployments?name=' + encodeURIComponent(project)));
      if (aliveRef.current && data) setDeployments(data.items || []);
    }
  };

  const deleteDeployment = async (project, deploymentId) => {
    const ok = await run(() => api(ctx, API + '/cf/projects/deployments/delete', {
      method: 'POST',
      body: { name: project, deploymentId, confirm: true },
    }), 'delete');
    if (ok) {
      const data = await run(() => api(ctx, API + '/cf/projects/deployments?name=' + encodeURIComponent(project)));
      if (aliveRef.current && data) setDeployments(data.items || []);
    }
  };

  const deleteProject = async (name) => {
    const ok = await run(() => api(ctx, API + '/cf/projects/delete', {
      method: 'POST', body: { name, confirm: true },
    }), 'delete');
    if (ok) { if (aliveRef.current) setNotice(t('cfDeleted')); await loadAll(); }
  };

  /* ---------- Workers ---------- */
  const deleteWorkerByName = async (name) => {
    const ok = await run(() => api(ctx, API + '/cf/workers/delete', {
      method: 'POST', body: { name, confirm: true },
    }), 'delete');
    if (ok) { if (aliveRef.current) setNotice(t('cfDeleted')); await loadAll(); }
  };

  /* ---------- 域名 / DNS ---------- */
  const toggleZone = async (zone) => {
    if (openZone === zone.id) { setOpenZone(''); setDns(null); setZoneDetail(null); return; }
    setOpenZone(zone.id);
    setDns(null);
    setZoneDetail(null);
    const [records, detail] = await Promise.all([
      run(() => api(ctx, API + '/cf/dns?zoneId=' + encodeURIComponent(zone.id))),
      run(() => api(ctx, API + '/cf/zones/detail?zoneId=' + encodeURIComponent(zone.id))),
    ]);
    if (!aliveRef.current) return;
    if (records) setDns(records.items || []);
    if (detail) setZoneDetail(detail.zone || null);
  };

  const reloadDns = async (zoneId) => {
    const data = await run(() => api(ctx, API + '/cf/dns?zoneId=' + encodeURIComponent(zoneId)));
    if (aliveRef.current && data) setDns(data.items || []);
  };

  const addDns = async () => {
    const zoneId = openZone;
    if (!zoneId) return;
    const name = dnsForm.name.trim();
    const content = dnsForm.content.trim();
    if (!name || !content) return;

    if (dnsForm.editingId !== '') {
      // 编辑已有记录：只提交变化的字段（整条重写会让 Cloudflare 重置 TTL）。
      const body = {
        zoneId,
        recordId: dnsForm.editingId,
        type: dnsForm.type,
        name,
        content,
        proxied: dnsForm.proxied,
      };
      const ok = await run(() => api(ctx, API + '/cf/dns/update', { method: 'POST', body }), 'dns');
      if (ok) {
        if (aliveRef.current) {
          setDnsForm({ open: false, type: 'A', name: '', content: '', proxied: false, editingId: '' });
          setNotice(t('cfDnsUpdated'));
        }
        await reloadDns(zoneId);
      }
      return;
    }

    const body = { zoneId, type: dnsForm.type, name, content, proxied: dnsForm.proxied };
    const ok = await run(() => api(ctx, API + '/cf/dns/create', { method: 'POST', body }), 'dns');
    if (ok) {
      if (aliveRef.current) {
        setDnsForm({ open: false, type: 'A', name: '', content: '', proxied: false, editingId: '' });
        setNotice(t('cfDnsAdded'));
      }
      await reloadDns(zoneId);
    }
  };

  /** 把一条记录填进表单，切换成编辑模式。 */
  const editDns = (record) => {
    setDnsForm({
      open: true,
      type: record.type,
      name: record.name,
      content: record.content,
      proxied: record.proxied,
      editingId: record.id,
    });
  };

  const removeDns = async (recordId) => {
    const zoneId = openZone;
    if (!zoneId) return;
    const ok = await run(() => api(ctx, API + '/cf/dns/delete', {
      method: 'POST', body: { zoneId, recordId, confirm: true },
    }), 'dns');
    if (ok) { if (aliveRef.current) setNotice(t('cfDnsDeleted')); await reloadDns(zoneId); }
  };

  const purge = async () => {
    const zoneId = openZone;
    if (!zoneId) return;
    const ok = await run(() => api(ctx, API + '/cf/zones/purge', { method: 'POST', body: { zoneId } }), 'purge');
    if (ok && aliveRef.current) setNotice(t('cfCachePurged'));
  };

  const toggleDevMode = async () => {
    const zoneId = openZone;
    if (!zoneId || !zoneDetail) return;
    const next = !zoneDetail.developmentMode;
    const ok = await run(() => api(ctx, API + '/cf/zones/development', {
      method: 'POST', body: { zoneId, enabled: next },
    }), 'devmode');
    if (ok && aliveRef.current) {
      setZoneDetail(Object.assign({}, zoneDetail, { developmentMode: next }));
      setNotice(next ? t('cfDevModeOn') : t('cfDevModeOff'));
    }
  };

  /* ---------- 路由 ---------- */
  const addRoute = async () => {
    const script = routeForm.script.trim();
    const pattern = routeForm.pattern.trim();
    if (!script || !pattern) return;
    const ok = await run(() => api(ctx, API + '/cf/routes/create', {
      method: 'POST', body: { script, pattern },
    }), 'route');
    if (ok) {
      if (aliveRef.current) { setRouteForm({ open: false, script: '', pattern: '' }); setNotice(t('cfRouteAdded')); }
      const r = await run(() => api(ctx, API + '/cf/routes'));
      if (aliveRef.current && r) setRoutes(r.items || []);
    }
  };

  const removeRoute = async (routeId) => {
    const ok = await run(() => api(ctx, API + '/cf/routes/delete', {
      method: 'POST', body: { routeId, confirm: true },
    }), 'route');
    if (ok) {
      const r = await run(() => api(ctx, API + '/cf/routes'));
      if (aliveRef.current && r) setRoutes(r.items || []);
    }
  };

  /* ---------- 渲染 ---------- */
  if (needAccount) {
    return h('div', { className: 'dsh-push-pickguide' },
      h(CloudflareMark, { size: 28 }),
      h('div', { className: 'dsh-push-pickguide-title' }, t('cfNeedAccount')),
      h('div', { className: 'dsh-push-pickguide-text' }, t('cfNoAccountLong')));
  }

  if (loading) {
    return h('div', { className: 'dsh-push-skel', 'aria-hidden': 'true' },
      CONTRIB_SKELETON.map((row) => h('div', { key: row, className: 'dsh-push-skel-row' })));
  }

  const armBtn = (key, onConfirm, title) => h('button', {
    type: 'button',
    className: 'dsh-push-iconbtn',
    title: deleteArm === key ? t('cfDeleteConfirm') : (title || t('cfDelete')),
    'aria-label': t('cfDelete'),
    disabled: Boolean(busy),
    onClick: () => {
      if (deleteArm !== key) { setDeleteArm(key); return; }
      setDeleteArm('');
      onConfirm();
    },
  }, h(Icon, { name: 'close', size: 12 }));

  /* Pages */
  const pagesBody = projects.length === 0
    ? h('div', { className: 'dsh-push-hint' }, t('cfEmpty'))
    : h('div', { className: 'dsh-push-rows' }, projects.map((p) => {
      const open = openProject === p.name;
      return h('div', { key: p.name, className: 'dsh-push-cf-item' },
        h('div', { className: 'dsh-push-row' },
          h('button', {
            type: 'button',
            className: 'dsh-push-cf-expand',
            title: open ? t('cfCollapse') : t('cfExpand'),
            onClick: () => toggleProject(p.name),
          }, h(Icon, { name: open ? 'chevronDown' : 'chevron', size: 11 })),
          h('div', { className: 'dsh-push-row-label' },
            h('div', { className: 'dsh-push-row-title dsh-push-mono' }, p.name),
            h('div', { className: 'dsh-push-row-hint' },
              [p.latestUrl, p.repoName ? p.repoOwner + '/' + p.repoName : null]
                .filter(Boolean).join(' · ') || t('cfNoDeployment'))),
          h('div', { className: 'dsh-push-row-control' },
            h(Btn, { mini: true, title: t('cfOpenDash'), onClick: () => openDash('workers-and-pages/view/pages/' + p.name) },
              h(Icon, { name: 'external', size: 11 })),
            armBtn('p:' + p.name, () => deleteProject(p.name)))),
        open
          ? h('div', { className: 'dsh-push-cf-sub' },
            h('div', { className: 'dsh-push-cf-sub-head' },
              h('span', null, t('cfDeployments')),
              h(Btn, {
                mini: true,
                disabled: Boolean(busy),
                onClick: () => toggleProject(p.name),
              }, t('refresh'))),
            deployments === null
              ? h('div', { className: 'dsh-push-hint' }, t('loading'))
              : deployments.length === 0
                ? h('div', { className: 'dsh-push-hint' }, t('cfNoDeployments'))
                : h('div', { className: 'dsh-push-cf-deploy-list' },
                  deployments.map((d) => h('div', { key: d.id, className: 'dsh-push-cf-deploy-row' },
                    h('span', { className: 'dsh-push-mono' }, d.shortId),
                    h('span', { className: 'dsh-push-hint' },
                      d.environment + ' · ' + relativeTime(d.createdOn)
                      + (d.branch ? ' · ' + d.branch : '')),
                    h('span', { className: 'dsh-push-page-spacer' }),
                    h(Btn, {
                      mini: true,
                      disabled: Boolean(busy),
                      title: t('cfRollback'),
                      onClick: () => rollback(p.name, d.id),
                    }, t('cfRollback')),
                    armBtn('d:' + d.id, () => deleteDeployment(p.name, d.id))))),
            h('div', { className: 'dsh-push-cf-sub-head dsh-push-cf-envhead' },
              h('span', null, t('cfEnvTitle')),
              h(Btn, {
                mini: true,
                disabled: Boolean(busy),
                onClick: () => setEnvForm({ open: !envForm.open, key: '', value: '', secret: false }),
              }, t('cfEnvAdd'))),
            envForm.open
              ? h('div', { className: 'dsh-push-form dsh-push-cf-envform' },
                h('input', {
                  className: 'dsh-push-input',
                  value: envForm.key,
                  placeholder: t('cfEnvKey'),
                  spellCheck: false,
                  onChange: (e) => setEnvForm(Object.assign({}, envForm, { key: e.target.value })),
                }),
                h('input', {
                  className: 'dsh-push-input',
                  value: envForm.value,
                  placeholder: t('cfEnvValue'),
                  spellCheck: false,
                  onChange: (e) => setEnvForm(Object.assign({}, envForm, { value: e.target.value })),
                }),
                h('div', { className: 'dsh-push-inline' },
                  h('label', { className: 'dsh-push-cf-check' },
                    h('input', {
                      type: 'checkbox',
                      checked: envForm.secret,
                      onChange: (e) => setEnvForm(Object.assign({}, envForm, { secret: e.target.checked })),
                    }),
                    t('cfEnvSecret')),
                  h('span', { className: 'dsh-push-page-spacer' }),
                  h(Btn, { kind: 'primary', mini: true, disabled: Boolean(busy), onClick: () => saveEnv(p.name) }, t('cfSave')),
                  h(Btn, { mini: true, onClick: () => setEnvForm({ open: false, key: '', value: '', secret: false }) }, t('cancel'))))
              : null,
            envs === null
              ? null
              : envs.length === 0
                ? h('div', { className: 'dsh-push-hint' }, t('cfEnvEmpty'))
                : h('div', { className: 'dsh-push-cf-envlist' },
                  envs.map((e) => h('div', { key: e.key, className: 'dsh-push-cf-envrow' },
                    h('span', { className: 'dsh-push-mono' }, e.key),
                    h('span', { className: 'dsh-push-pill dsh-push-pill--muted' },
                      e.type === 'secret_text' ? t('cfEnvSecret') : t('cfEnvPlain'))))))
          : null);
    }));

  /* Workers */
  const workersBody = workers.length === 0
    ? h('div', { className: 'dsh-push-hint' }, t('cfEmpty'))
    : h('div', { className: 'dsh-push-rows' }, workers.map((w) => h('div', { key: w.name, className: 'dsh-push-row' },
      h('div', { className: 'dsh-push-row-label' },
        h('div', { className: 'dsh-push-row-title dsh-push-mono' }, w.name),
        h('div', { className: 'dsh-push-row-hint' }, relativeTime(w.modifiedOn))),
      h('div', { className: 'dsh-push-row-control' },
        h(Btn, { mini: true, title: t('cfOpenDash'), onClick: () => openDash('workers/view/' + w.name) },
          h(Icon, { name: 'external', size: 11 })),
        armBtn('w:' + w.name, () => deleteWorkerByName(w.name))))));

  /* 域名 */
  const zonesBody = zones.length === 0
    ? h('div', { className: 'dsh-push-hint' }, t('cfEmpty'))
    : h('div', { className: 'dsh-push-rows' }, zones.map((z) => {
      const open = openZone === z.id;
      return h('div', { key: z.id, className: 'dsh-push-cf-item' },
        h('div', { className: 'dsh-push-row' },
          h('button', {
            type: 'button',
            className: 'dsh-push-cf-expand',
            title: open ? t('cfCollapse') : t('cfExpandDns'),
            onClick: () => toggleZone(z),
          }, h(Icon, { name: open ? 'chevronDown' : 'chevron', size: 11 })),
          h('div', { className: 'dsh-push-row-label' },
            h('div', { className: 'dsh-push-row-title dsh-push-mono' }, z.name),
            h('div', { className: 'dsh-push-row-hint' },
              z.status + (zoneDetail && open && zoneDetail.plan ? ' · ' + zoneDetail.plan : ''))),
          h('div', { className: 'dsh-push-row-control' },
            h(Btn, { mini: true, title: t('cfOpenDash'), onClick: () => openDash('zones/' + z.id) },
              h(Icon, { name: 'external', size: 11 })))),
        open
          ? h('div', { className: 'dsh-push-cf-sub' },
            h('div', { className: 'dsh-push-cf-sub-head' },
              h('span', null, t('cfZoneActions')),
              h('div', { className: 'dsh-push-inline' },
                h(Btn, { mini: true, disabled: Boolean(busy), onClick: purge }, t('cfPurgeCache')),
                zoneDetail
                  ? h(Btn, {
                    mini: true,
                    active: zoneDetail.developmentMode,
                    disabled: Boolean(busy),
                    onClick: toggleDevMode,
                  }, zoneDetail.developmentMode ? t('cfDevModeOnShort') : t('cfDevModeOffShort'))
                  : null,
                h(Btn, {
                  mini: true,
                  disabled: Boolean(busy),
                  onClick: () => setDnsForm({ open: true, type: 'A', name: '', content: '', proxied: false, editingId: '' }),
                }, t('cfAddDns')))),
            dnsForm.open
              ? h('div', { className: 'dsh-push-form dsh-push-cf-dnsform' },
                h('div', { className: 'dsh-push-cf-sub-head' },
                  h('span', null, dnsForm.editingId !== '' ? t('cfDnsEdit') : t('cfDnsNew'))),
                h('div', { className: 'dsh-push-inline' },
                  h('select', {
                    className: 'dsh-push-select',
                    value: dnsForm.type,
                    onChange: (e) => setDnsForm(Object.assign({}, dnsForm, { type: e.target.value })),
                  }, (dns && dns.types ? dns.types : [{ id: 'A', label: 'A' }]).map((ty) => h('option', { key: ty.id, value: ty.id }, ty.label))),
                  h('input', {
                    className: 'dsh-push-input',
                    value: dnsForm.name,
                    placeholder: t('cfDnsName'),
                    spellCheck: false,
                    onChange: (e) => setDnsForm(Object.assign({}, dnsForm, { name: e.target.value })),
                  })),
                h('input', {
                  className: 'dsh-push-input',
                  value: dnsForm.content,
                  placeholder: t('cfDnsContent'),
                  spellCheck: false,
                  onChange: (e) => setDnsForm(Object.assign({}, dnsForm, { content: e.target.value })),
                }),
                h('div', { className: 'dsh-push-inline' },
                  ['A', 'AAAA', 'CNAME'].includes(dnsForm.type)
                    ? h('label', { className: 'dsh-push-cf-check' },
                      h('input', {
                        type: 'checkbox',
                        checked: dnsForm.proxied,
                        onChange: (e) => setDnsForm(Object.assign({}, dnsForm, { proxied: e.target.checked })),
                      }),
                      t('cfDnsProxied'))
                    : null,
                  h('span', { className: 'dsh-push-page-spacer' }),
                  h(Btn, { kind: 'primary', mini: true, disabled: Boolean(busy), onClick: addDns }, t('cfCreate')),
                  h(Btn, { mini: true, onClick: () => setDnsForm({ open: false, type: 'A', name: '', content: '', proxied: false, editingId: '' }) }, t('cancel'))))
              : null,
            dns === null
              ? h('div', { className: 'dsh-push-hint' }, t('loading'))
              : dns.length === 0
                ? h('div', { className: 'dsh-push-hint' }, t('cfNoDns'))
                : h('div', { className: 'dsh-push-cf-dnslist' },
                  dns.map((r) => h('div', { key: r.id, className: 'dsh-push-cf-dnsrow' },
                    h('span', { className: 'dsh-push-pill dsh-push-pill--muted' }, r.type),
                    h('span', { className: 'dsh-push-mono' }, r.name),
                    h('span', { className: 'dsh-push-hint' }, r.content),
                    r.proxied ? h('span', { className: 'dsh-push-pill dsh-push-pill--ok' }, t('cfProxied')) : null,
                    h('span', { className: 'dsh-push-page-spacer' }),
                    h(Btn, { mini: true, title: t('cfEdit'), onClick: () => editDns(r) },
                      h(Icon, { name: 'gear', size: 10 })),
                    armBtn('r:' + r.id, () => removeDns(r.id))))))
          : null);
    }));

  /* 路由 */
  const routesBody = h('div', null,
    routeForm.open
      ? h('div', { className: 'dsh-push-form' },
        h('input', {
          className: 'dsh-push-input',
          value: routeForm.script,
          placeholder: t('cfRouteScript'),
          spellCheck: false,
          onChange: (e) => setRouteForm(Object.assign({}, routeForm, { script: e.target.value })),
        }),
        h('input', {
          className: 'dsh-push-input',
          value: routeForm.pattern,
          placeholder: t('cfRoutePattern'),
          spellCheck: false,
          onChange: (e) => setRouteForm(Object.assign({}, routeForm, { pattern: e.target.value })),
        }),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', mini: true, disabled: Boolean(busy), onClick: addRoute }, t('cfCreate')),
          h(Btn, { mini: true, onClick: () => setRouteForm({ open: false, script: '', pattern: '' }) }, t('cancel'))))
      : null,
    routes.length === 0
      ? h('div', { className: 'dsh-push-hint' }, t('cfNoRoutes'))
      : h('div', { className: 'dsh-push-rows' }, routes.map((r) => h('div', { key: r.id, className: 'dsh-push-row' },
        h('div', { className: 'dsh-push-row-label' },
          h('div', { className: 'dsh-push-row-title dsh-push-mono' }, r.pattern),
          h('div', { className: 'dsh-push-row-hint' }, '→ ' + r.script)),
        h('div', { className: 'dsh-push-row-control' },
          armBtn('rt:' + r.id, () => removeRoute(r.id)))))));

  const tabOptions = [
    { value: 'pages', label: t('cfProjectsTitle') + ' ' + projects.length },
    { value: 'workers', label: t('cfWorkersTitle') + ' ' + workers.length },
    { value: 'zones', label: t('cfZonesTitle') + ' ' + zones.length },
    { value: 'routes', label: t('cfRoutesTitle') + ' ' + routes.length },
  ];

  const actionRow = h('div', { className: 'dsh-push-inline dsh-push-cf-actions' },
    tab === 'pages'
      ? h(Btn, { mini: true, disabled: Boolean(busy), onClick: () => setNewProject({ open: !newProject.open, name: '' }) }, t('cfNewProject'))
      : null,
    tab === 'routes'
      ? h(Btn, { mini: true, disabled: Boolean(busy), onClick: () => setRouteForm({ open: !routeForm.open, script: '', pattern: '' }) }, t('cfAddRoute'))
      : null,
    h('span', { className: 'dsh-push-page-spacer' }),
    h(Btn, { mini: true, disabled: Boolean(busy), onClick: loadAll }, busy ? t('loading') : t('refresh')));

  return h('div', null,
    h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, t('cfPanelTitle')),
        h(CloudflareAccountPicker, { ctx, onError: setError, onChange: loadAll })),
      error ? h('div', { className: 'dsh-push-error' }, error) : null,
      notice ? h('div', { className: 'dsh-push-hint dsh-push-cf-notice' }, notice) : null,
      h('div', { className: 'dsh-push-modal-tabs' }, h(TabRow, { options: tabOptions, value: tab, onChange: setTab })),
      actionRow,
      newProject.open
        ? h('div', { className: 'dsh-push-form' },
          h('input', {
            className: 'dsh-push-input',
            value: newProject.name,
            placeholder: t('cfProjectName'),
            spellCheck: false,
            onChange: (e) => setNewProject({ open: true, name: e.target.value }),
          }),
          h('div', { className: 'dsh-push-hint' }, t('cfNewProjectHint')),
          h('div', { className: 'dsh-push-inline' },
            h(Btn, { kind: 'primary', mini: true, disabled: busy === 'create' || newProject.name.trim() === '', onClick: createProject }, t('cfCreate')),
            h(Btn, { mini: true, onClick: () => setNewProject({ open: false, name: '' }) }, t('cancel'))))
        : null,
      tab === 'pages' ? pagesBody
        : tab === 'workers' ? workersBody
          : tab === 'zones' ? zonesBody : routesBody));
}

