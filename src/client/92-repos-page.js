    /* ───────────── B2. main page: remote repositories ───────────────────── */

    function ReposPage(props) {
            const ctx = props.ctx;
      const [density] = useDensity();
      // 本入口自己的平台记忆；切走再回来保持原选择。
      const [platform, setPlatform] = useState(() => readPlatform('panel'));
      const [npmReload, setNpmReload] = useState(0);
      const switchPlatform = (id) => {
        setPlatform(id);
        writePlatform('panel', id);
      }; const [state, setState] = useState(null);
      const [repos, setRepos] = useState([]);
      const [query, setQuery] = useState('');
      const [search, setSearch] = useState('');
      const [onlyPrivate, setOnlyPrivate] = useState(false);
      const [page, setPage] = useState(1);
      const [hasMore, setHasMore] = useState(false);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [expanded, setExpanded] = useState('');
      const [detail, setDetail] = useState(null);
      const [detailError, setDetailError] = useState('');
      const [deleteArm, setDeleteArm] = useState('');
      const [form, setForm] = useState({ name: '', description: '', isPrivate: true });
      const [notice, setNotice] = useState('');
      // Same contract as the settings-side list: the NAME opens the dialog,
      // the rest of the row expands the inline detail.
      const [manageRepo, setManageRepo] = useState(null);
      // List vs. cards on this page, remembered independently of the settings
      // page because the two surfaces have different widths.
      const [viewMode, setViewMode] = useState(() => readViewPref('page', 'card'));
      const [cardSize, setCardSize] = useState(() => readViewPref('page.size', 'small'));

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

      const loadState = useCallback(async () => {
        try {
          const next = await api(ctx, API + '/state');
          if (aliveRef.current) setState(next);
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      }, [ctx]);

      const loadRepos = useCallback(async (nextPage, term) => {
        setLoading(true);
        setError('');
        try {
          const params = new URLSearchParams();
          params.set('page', String(nextPage));
          if (term) params.set('q', term);
          params.set('affiliation', 'owner,collaborator,organization_member');
          params.set('sort', 'updated');
          const data = await api(ctx, API + '/repos?' + params.toString());
          if (!aliveRef.current) return;
          const items = (data && data.items) || [];
          setRepos((prev) => (nextPage === 1 ? items : prev.concat(items)));
          setPage(nextPage);
          setHasMore(Boolean(data && data.hasMore));
        } catch (err) {
          if (aliveRef.current) {
            setError(err.message);
            if (nextPage === 1) setRepos([]);
          }
        } finally {
          if (aliveRef.current) setLoading(false);
        }
      }, [ctx]);

      useEffect(() => { loadState(); loadRepos(1, ''); }, [loadState, loadRepos]);

      // Cards on this page need the language mix as well.
      // The language cache lives outside React, so filling it does not
      // repaint anything by itself. Bump a counter when the fetch settles;
      // the re-render then picks the data up through languageOf().
      const [, bumpLang] = useState(0);
      useEffect(() => {
        if (repos.length === 0) return undefined;
        let live = true;
        prefetchLanguages(ctx, repos).then(() => {
          if (live) bumpLang((n) => n + 1);
        });
        return () => { live = false; };
      }, [ctx, repos]);

      const runSearch = () => {
        setSearch(query.trim());
        setExpanded('');
        setDetail(null);
        loadRepos(1, query.trim());
      };

      const accounts = (state && state.accounts) || [];
      const activeId = state ? state.activeAccountId : null;
      const active = accounts.find((a) => a.id === activeId) || null;
      const loggedIn = accounts.length > 0;

      const activate = async (accountId) => {
        if (!accountId) return;
        try {
          await api(ctx, API + '/accounts/activate', { method: 'POST', body: { accountId } });
          await loadState();
          await loadRepos(1, search);
          setExpanded('');
          setDetail(null);
        } catch (err) {
          setError(err.message);
        }
      };

      const toggleDetail = async (repo) => {
        if (expanded === repo.fullName) {
          setExpanded('');
          setDetail(null);
          return;
        }
        setExpanded(repo.fullName);
        setDetail(null);
        setDetailError('');
        try {
          const params = new URLSearchParams();
          params.set('owner', repo.owner);
          params.set('name', repo.name);
          const data = await api(ctx, API + '/repos/detail?' + params.toString());
          if (aliveRef.current) setDetail(data);
        } catch (err) {
          if (aliveRef.current) setDetailError(err.message);
        }
      };

      const createRepo = async () => {
        const name = form.name.trim();
        if (!name) {
          setNotice(t('tabInitNameRequired'));
          return;
        }
        try {
          await api(ctx, API + '/repos/create', {
            method: 'POST',
            body: { name, private: form.isPrivate, description: form.description, autoInit: false },
          });
          setForm({ name: '', description: '', isPrivate: true });
          setNotice(t('tabDone', { label: t('repoCreate') }));
          await loadRepos(1, search);
        } catch (err) {
          setError(err.message);
        }
      };

      const deleteRepo = async (repo) => {
        setDeleteArm('');
        try {
          await api(ctx, API + '/repos/delete', {
            method: 'POST',
            // §3c requires an explicit confirmation for destructive repo
            // actions; these surfaces already arm a two-step confirm in the
            // UI, so the flag records the user's intent rather than bypassing
            body: { owner: repo.owner, name: repo.name, confirm: true },
          });
          setNotice(t('tabDone', { label: t('repoDelete') }));
          setExpanded('');
          setDetail(null);
          await loadRepos(1, search);
        } catch (err) {
          setError(err.message);
        }
      };

      const copyClone = async (repo) => {
        const ok = await copyText(repo.cloneUrl || '');
        if (aliveRef.current) setNotice(ok ? t('copied') : t('copyFailed'));
      };

      const visibleRepos = onlyPrivate ? repos.filter((r) => r.private) : repos;

      const renderRepo = (repo) => {
        const open = expanded === repo.fullName;
        const armed = deleteArm === repo.fullName;
        return h('div', { className: 'dsh-push-repo', key: repo.fullName },
          h('div', { className: 'dsh-push-repo-head', onClick: () => toggleDetail(repo) },
            h(Icon, { name: 'chevron', size: 12 }),
            // Same split as the settings list: name → management dialog,
            // rest of the row → inline detail.
            h('button', {
              type: 'button',
              className: 'dsh-push-repo-name dsh-push-repo-name--link',
              title: repo.fullName + ' — ' + t('manageOpen'),
              onClick: (event) => {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
                setManageRepo(repo);
              },
            }, repo.fullName),
            repo.private ? h('span', { className: 'dsh-push-pill' }, t('repoPrivateBadge')) : null,
            h('span', { className: 'dsh-push-repo-meta' }, repo.defaultBranch),
            h('span', { className: 'dsh-push-repo-meta', title: repo.updatedAt || '' },
              t('repoUpdated') + ' ' + relativeTime(repo.updatedAt))),

          repo.description
            ? h('div', { className: 'dsh-push-repo-desc', title: repo.description }, repo.description)
            : null,

          open
            ? h('div', { className: 'dsh-push-repo-detail' },
              h('div', { className: 'dsh-push-row-hint' },
                t('repoDefaultBranch') + ': ' + repo.defaultBranch
                + (repo.language ? ' · ' + repo.language : '')
                + (typeof repo.stars === 'number' ? ' · ' + repo.stars : '')),

              h('div', { className: 'dsh-push-section-sub', style: { padding: 0 } }, t('repoBranches')),
              detail && Array.isArray(detail.branches) && detail.branches.length > 0
                ? h('div', { className: 'dsh-push-chips' }, detail.branches.map((branch) => h('span', {
                  className: 'dsh-push-pill',
                  key: branch.name,
                  title: branch.sha || '',
                }, branch.name)))
                : h('div', { className: 'dsh-push-row-hint' }, detailError || t('repoNoDetail')),

              h('div', { className: 'dsh-push-actions' },
                h(Btn, { onClick: () => setManageRepo(repo) }, t('manageOpen')),
                h('a', {
                  className: 'dsh-push-btn',
                  href: repo.htmlUrl,
                  target: '_blank',
                  rel: 'noreferrer',
                }, h(Icon, { name: 'external', size: 12 }), t('repoOpen')),
                h(Btn, { onClick: () => copyClone(repo) }, t('repoClone')),
                armed
                  ? h(Btn, { kind: 'danger', onClick: () => deleteRepo(repo) }, t('repoDeleteConfirm'))
                  : h(Btn, { kind: 'danger', onClick: () => setDeleteArm(repo.fullName) }, t('repoDelete')),
                armed ? h(Btn, { onClick: () => setDeleteArm('') }, t('cancel')) : null),

              armed
                ? h('div', { className: 'dsh-push-dangerbox' },
                  h('div', { className: 'dsh-push-error' }, t('repoDeleteWarn')))
                : null)
            : null);
      };

      /* npm 视图：面板头部保留同一个切换器，正文换成 npm 的账号与包列表。
       * 两个平台共用同一个入口，入口数量不随平台增加。 */
      /* 左侧栏的 npm 只负责「找包 / 看包」：这里没有账号管理，那是设置页的
       * 职责。三个入口各做一件事，才不会变成三份一样的界面。 */
      if (platform === 'npm') {
        return h('div', { className: 'dsh-push-root dsh-push-page dsh-push-page--panel', style: densityStyle(density) },
          h('div', { className: 'dsh-push-page-head' },
            h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
            h('span', { className: 'dsh-push-page-spacer' }),
            // 和 GitHub 面板一样，头部显示并能切换当前账号。
            h(NpmAccountPicker, {
              ctx,
              onChange: () => setNpmReload((n) => n + 1),
            }),
            h(Btn, { mini: true, onClick: () => setNpmReload((n) => n + 1), title: t('refresh') },
              h(Icon, { name: 'refresh', size: 12 }))),
          h('div', { className: 'dsh-push-page-body' },
            h(NpmSearchPanel, {
              ctx,
              available: Boolean(npmLoggedIn()),
              reloadKey: npmReload,
            })));
      }

      if (platform === 'cloudflare') {
        return h('div', { className: 'dsh-push-root dsh-push-page dsh-push-page--panel', style: densityStyle(density) },
          h('div', { className: 'dsh-push-page-head' },
            h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
            h('span', { className: 'dsh-push-page-spacer' }),
            h(Btn, { mini: true, onClick: () => setNpmReload((n) => n + 1), title: t('refresh') },
              h(Icon, { name: 'refresh', size: 12 }))),
          h('div', { className: 'dsh-push-page-body' },
            h(CloudflarePanel, { ctx, reloadKey: npmReload })));
      }

      return h('div', { className: 'dsh-push-root dsh-push-page dsh-push-page--panel', style: densityStyle(density) },
        h('div', { className: 'dsh-push-page-head' },
          // 标题位置放平台切换器：它同时说明「现在看的是哪个平台」和
          // 「可以切到哪」，比一个静态标题信息量更大。
          h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
          h('span', { className: 'dsh-push-page-spacer' }),
          loggedIn && active
            ? h('span', { className: 'dsh-push-inline' },
              h(Avatar, { url: active.avatarUrl, login: active.login, size: 20 }),
              h('span', { className: 'dsh-push-repo-meta' }, active.login))
            : h('span', { className: 'dsh-push-pill dsh-push-pill--idle' }, t('repoNoLogin')),
          loggedIn
            ? h('select', {
              className: 'dsh-push-select',
              value: activeId || '',
              'aria-label': t('repoSwitchLabel'),
              onChange: (e) => activate(e.target.value),
            }, accounts.map((account) => h('option', { key: account.id, value: account.id }, account.login)))
            : null),

        h('div', { className: 'dsh-push-page-toolbar' },
          h('div', { className: 'dsh-push-search' },
            h(Icon, { name: 'search', size: 13 }),
            h('input', {
              type: 'text',
              value: query,
              placeholder: t('pageSearchPlaceholder'),
              onChange: (e) => setQuery(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') runSearch(); },
            })),
          h('div', { className: 'dsh-push-seg' },
            h('button', {
              type: 'button',
              className: onlyPrivate ? '' : 'dsh-push-seg-on',
              onClick: () => setOnlyPrivate(false),
            }, t('filterAll')),
            h('button', {
              type: 'button',
              className: onlyPrivate ? 'dsh-push-seg-on' : '',
              onClick: () => setOnlyPrivate(true),
            }, t('filterPrivate'))),
          h(Btn, { onClick: () => { loadState(); loadRepos(1, search); } }, t('refresh'))),

        h('div', { className: 'dsh-push-inline', style: { padding: '0 0 8px' } },
          h(ViewSwitch, {
            mode: viewMode,
            size: cardSize,
            onMode: (next) => { setViewMode(next); writeViewPref('page', next); },
            onSize: (next) => { setCardSize(next); writeViewPref('page.size', next); },
          })),

        h('div', { className: 'dsh-push-page-body' },
          !loggedIn
            ? h('div', { className: 'dsh-push-empty' },
              h(GithubMark, { size: 28 }),
              h('div', { style: { marginTop: '8px' } }, t('repoNoAccount')))
            : loading && repos.length === 0
              ? h('div', { className: 'dsh-push-empty' }, t('loading'))
              : error
                ? h('div', { className: 'dsh-push-empty' }, h('div', { className: 'dsh-push-error' }, error))
                : visibleRepos.length === 0
                  ? h('div', { className: 'dsh-push-empty' }, search ? t('repoEmpty') : t('repoNoRepos'))
                  : (viewMode === 'card'
                    ? h('div', {
                      key: 'page-cards',
                      className: 'dsh-push-repocards'
                        + (cardSize === 'large' ? ' dsh-push-repocards--large' : ''),
                    }, visibleRepos.map((repo) => h(RepoCard, {
                      key: repo.fullName,
                      repo,
                      size: cardSize,
                      languages: languageOf(repo),
                      onOpen: () => setManageRepo(repo),
                      onManage: () => setManageRepo(repo),
                    })))
                    : visibleRepos.map(renderRepo)),

          hasMore
            ? h('div', { style: { padding: '10px 0' } },
              h(Btn, { disabled: loading, onClick: () => loadRepos(page + 1, search) }, t('repoLoadMore')))
            : null),

        /* bottom action row: create / notices */
        h('div', { className: 'dsh-push-page-foot' },
          h('span', { className: 'dsh-push-page-title' }, t('repoNew')),
          h('input', {
            className: 'dsh-push-input',
            type: 'text',
            placeholder: t('repoName'),
            value: form.name,
            style: { width: '150px' },
            disabled: !loggedIn,
            onChange: (e) => setForm(Object.assign({}, form, { name: e.target.value })),
          }),
          h('label', { className: 'dsh-push-inline' },
            h(Switch, {
              checked: form.isPrivate,
              label: t('repoPrivate'),
              onChange: (next) => setForm(Object.assign({}, form, { isPrivate: next })),
            }),
            h('span', { className: 'dsh-push-row-hint' }, t('repoPrivate'))),
          h('input', {
            className: 'dsh-push-input',
            type: 'text',
            placeholder: t('repoDesc'),
            value: form.description,
            style: { width: '200px' },
            disabled: !loggedIn,
            onChange: (e) => setForm(Object.assign({}, form, { description: e.target.value })),
          }),
          h(Btn, { kind: 'primary', disabled: !loggedIn, onClick: createRepo }, t('repoCreate')),
          h('span', { className: 'dsh-push-page-spacer' }),
          notice ? h('span', { className: 'dsh-push-ok' }, notice) : null,
          error ? h('span', { className: 'dsh-push-error', title: error }, error) : null),

        /* management dialog — same component the settings page uses */
        h(RepoManageModal, {
          open: Boolean(manageRepo),
          repo: manageRepo,
          ctx,
          onClose: () => setManageRepo(null),
          onChanged: () => { loadRepos(1, search); },
          onDeleted: () => {
            setManageRepo(null);
            setNotice(t('manageClosed'));
            setExpanded('');
            setDetail(null);
            loadRepos(1, search);
          },
        }));
    }

