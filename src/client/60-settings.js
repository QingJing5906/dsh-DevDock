    /* ─────────────────── A. settings.section: accounts + connection ─────── */

    /** The active account as a card; clicking anywhere toggles the dropdown. */
    function AccountCard(props) {
      const account = props.account;
      const scopes = account && Array.isArray(account.scopes) ? account.scopes : [];
      const name = (account && (account.name || account.login)) || '';
      return h('button', {
        type: 'button',
        className: 'dsh-push-acc-card',
        'aria-expanded': props.open ? 'true' : 'false',
        onClick: props.onToggle,
      },
        h(Avatar, { url: account && account.avatarUrl, login: account && account.login, size: 40 }),
        h('span', { className: 'dsh-push-acc-card-main' },
          h('span', { className: 'dsh-push-acc-card-name' }, name),
          h('span', { className: 'dsh-push-acc-card-sub' },
            h('span', { className: 'dsh-push-acc-card-login' }, '@' + ((account && account.login) || '')),
            // A fine-grained token reports no scopes at all, which is not the
            // same thing as "no permission" — say what is actually known.
            scopes.length === 0
              ? h('span', { className: 'dsh-push-pill dsh-push-pill--muted' }, t('scopeUnknown'))
              : h('span', {
                className: 'dsh-push-pill',
                title: scopes.join(', '),
              }, scopes[0] + (scopes.length > 1 ? ' +' + (scopes.length - 1) : '')))),
        // A direct way to the account's GitHub profile. It sits LEFT of the
        // chevron because the chevron owns the card's own expand action, and a
        // second click target inside the card must not look like part of it.
        account && account.htmlUrl
          ? h('a', {
            className: 'dsh-push-acc-card-profile',
            href: account.htmlUrl,
            target: '_blank',
            rel: 'noreferrer',
            title: t('accountOpenProfile'),
            'aria-label': t('accountOpenProfile'),
            onClick: (event) => { if (event) event.stopPropagation(); },
          }, h(Icon, { name: 'external', size: 12 }))
          : null,
        h('span', { className: 'dsh-push-chevron' + (props.open ? ' dsh-push-chevron--open' : '') },
          h(Icon, { name: 'chevron', size: 14 })));
    }

    /** One account row: pick it, or arm-then-remove it. */
    function AccountRow(props) {
      const account = props.account;
      return h('div', {
        className: 'dsh-push-acc-row' + (props.active ? ' dsh-push-acc-row--active' : ''),
      },
        h('button', {
          type: 'button',
          className: 'dsh-push-acc-row-main',
          onClick: props.onPick,
          title: account.login,
        },
          h(Avatar, { url: account.avatarUrl, login: account.login, size: 24 }),
          h('span', { className: 'dsh-push-acc-row-login' }, account.login),
          props.active ? h('span', { className: 'dsh-push-pill dsh-push-pill--active' }, t('current')) : null),
        h('button', {
          type: 'button',
          className: props.armed ? 'dsh-push-btn dsh-push-btn--danger dsh-push-btn--mini' : 'dsh-push-iconbtn',
          title: props.armed ? t('confirmRemove') : t('remove'),
          'aria-label': props.armed ? t('confirmRemove') : t('remove'),
          onClick: props.onRemove,
        }, props.armed
          ? h('span', null, t('confirmRemoveInline'))
          : h(Icon, { name: 'close', size: 12 })));
    }

    /** Token + device-code sign-in, shown inside the card in add mode. */
    function AddAccountPanel(props) {
      const device = props.device;
      const token = props.token || '';
      return h('div', { className: 'dsh-push-acc-panel' },
        h('div', { className: 'dsh-push-inline' },
          h('input', {
            className: 'dsh-push-input dsh-push-acc-token',
            type: 'password',
            placeholder: t('tokenPlaceholder'),
            value: token,
            autoComplete: 'off',
            spellCheck: false,
            onChange: (e) => props.onToken(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') props.onAdd(); },
          }),
          h(Btn, {
            kind: 'primary',
            disabled: props.busy || !token.trim(),
            onClick: props.onAdd,
          }, t('tokenAdd'))),
        h('div', { className: 'dsh-push-hint' }, t('tokenHint')),
        h('div', { className: 'dsh-push-divider' }),
        h('div', { className: 'dsh-push-inline' },
          device
            ? h(Btn, { onClick: props.onStopDevice }, t('cancelDevice'))
            : h(Btn, { disabled: props.busy, onClick: props.onStartDevice }, t('deviceLogin')),
          h('span', { className: 'dsh-push-hint' }, t('deviceHint'))),

        device
          ? h('div', { className: 'dsh-push-device' },
            h('div', { className: 'dsh-push-hint' }, t('deviceOpenHint')),
            h('div', { className: 'dsh-push-inline' },
              h('span', { className: 'dsh-push-device-code dsh-push-mono' }, device.userCode),
              h(Btn, { mini: true, onClick: props.onCopy }, t('copyCode'))),
            device.verificationUri
              ? h('a', {
                className: 'dsh-push-link',
                href: device.verificationUri,
                target: '_blank',
                rel: 'noreferrer',
              }, device.verificationUri)
              : null,
            h('div', { className: 'dsh-push-hint' }, t('deviceWaiting')))
          : null,

        props.deviceError ? h('div', { className: 'dsh-push-error' }, props.deviceError) : null,
        props.deviceNotice ? h('div', { className: 'dsh-push-ok' }, props.deviceNotice) : null,

        h('div', { className: 'dsh-push-inline' },
          h(Btn, { onClick: props.onClose }, t('cancel'))));
    }

    /** (a) GitHub-style contribution heatmap for the active account. */
    function ContributionsSection(props) {
      const ctx = props.ctx;
      const login = props.login;
      const [data, setData] = useState(null);
      const [days, setDays] = useState([]);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');

      const aliveRef = useRef(true);
      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
          const next = await api(ctx, API + '/contributions?login=' + encodeURIComponent(login)
            + '&days=365');
          if (!aliveRef.current) return;
          setData(next || {});
          setDays((next && (next.days || next.contributions)) || []);
        } catch (err) {
          if (!aliveRef.current) return;
          setData(null);
          setDays([]);
          setError(err.message);
        } finally {
          if (aliveRef.current) setLoading(false);
        }
      }, [ctx, login]);

      useEffect(() => { load(); }, [load]);

      const unavailable = Boolean(data && data.unavailable === true);
      const total = data && typeof data.total === 'number' ? data.total : 0;
      const weeks = buildContributionWeeks(days);

      let body;
      if (loading && !data) {
        body = h('div', { className: 'dsh-push-contrib-skel', 'aria-hidden': 'true' },
          CONTRIB_SKELETON.map((row) => h('div', { key: row, className: 'dsh-push-contrib-skel-row' })));
      } else if (error) {
        body = h('div', { className: 'dsh-push-error' }, error);
      } else if (unavailable) {
        // A token without `read:user` cannot read the calendar; that is a
        // normal state, not a failure, so it renders as one muted line.
        body = h('div', { className: 'dsh-push-inline' },
          h('span', { className: 'dsh-push-hint' }, data.message || t('contribTitle')),
          h('a', {
            className: 'dsh-push-link',
            href: TOKEN_URL,
            target: '_blank',
            rel: 'noreferrer',
          }, t('contribToken')));
      } else {
        body = h('div', { className: 'dsh-push-contrib-grid' },
          weeks.map((column, columnIndex) => h('div', {
            className: 'dsh-push-contrib-week',
            key: columnIndex,
          }, column.map((day) => {
            const level = contributionLevel(day.count);
            return h('div', {
              key: day.date,
              className: 'dsh-push-contrib-day' + (level > 0 ? ' dsh-push-contrib--l' + level : ''),
              title: day.date + ' · ' + t('contribCell', { n: day.count }),
            });
          }))));
      }

      return h('div', { className: 'dsh-push-side' },
        h('div', { className: 'dsh-push-side-head' },
          h('span', { className: 'dsh-push-side-title' }, t('contribTitle')),
          data && !unavailable && total >= 0
            ? h('span', { className: 'dsh-push-pill' }, t('contribTotal', { n: total }))
            : null,
          h('span', { className: 'dsh-push-page-spacer' }),
          h(Btn, { mini: true, title: t('refresh'), onClick: load },
            h(Icon, { name: 'refresh', size: 11 }))),
        body);
    }

    /** (b) Recent notifications for the active account. */
    function NotificationsSection(props) {
      const ctx = props.ctx;
      const [items, setItems] = useState([]);
      const [unreadCount, setUnreadCount] = useState(0);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [busyId, setBusyId] = useState('');

      const aliveRef = useRef(true);
      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
          // `all=false` only asks GitHub for the unread threads the section shows.
          const data = await api(ctx, API + '/notifications?all=false&limit=8');
          if (!aliveRef.current) return;
          const list = (data && (data.items || data.notifications)) || [];
          setItems(list);
          setUnreadCount(typeof (data && data.unreadCount) === 'number'
            ? data.unreadCount
            : list.filter((item) => item && item.unread).length);
        } catch (err) {
          if (!aliveRef.current) return;
          setItems([]);
          setUnreadCount(0);
          setError(err.message);
        } finally {
          if (aliveRef.current) setLoading(false);
        }
      }, [ctx]);

      useEffect(() => { load(); }, [load]);

      const markRead = async (item) => {
        if (!item || busyId === item.id) return;
        setBusyId(item.id);
        setError('');
        try {
          await api(ctx, API + '/notifications/read', { method: 'POST', body: { id: item.id } });
          if (!aliveRef.current) return;
          setItems((prev) => prev.map((row) => (
            row.id === item.id ? Object.assign({}, row, { unread: false }) : row
          )));
          setUnreadCount((prev) => Math.max(0, prev - 1));
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        } finally {
          if (aliveRef.current) setBusyId('');
        }
      };

      const openItem = (item) => {
        if (!item || !item.url) return;
        if (typeof window === 'undefined' || typeof window.open !== 'function') return;
        window.open(item.url, '_blank', 'noopener');
      };

      const rows = items.map((item) => {
        const meta = [notificationRepo(item), item.updatedAt ? relativeTime(item.updatedAt) : '']
          .filter(Boolean).join(' · ');
        return h('div', {
          className: 'dsh-push-note' + (item.unread ? ' dsh-push-note--unread' : ''),
          key: String(item.id),
          title: item.title || '',
          onClick: () => openItem(item),
        },
          h('span', { className: 'dsh-push-note-dot' + (item.unread ? ' dsh-push-note-dot--on' : '') }),
          h('div', { className: 'dsh-push-note-main' },
            h('div', { className: 'dsh-push-note-head' },
              h('span', { className: 'dsh-push-note-title' }, item.title || ''),
              h('span', { className: 'dsh-push-note-chip' }, notificationLabel(item.type))),
            meta ? h('div', { className: 'dsh-push-note-meta' }, meta) : null),
          item.unread
            ? h('div', { className: 'dsh-push-note-actions' },
              h(Btn, {
                mini: true,
                disabled: busyId === item.id,
                title: t('notifRead'),
                onClick: () => markRead(item),
              }, t('notifRead')))
            : null);
      });

      return h('div', { className: 'dsh-push-side' },
        h('div', { className: 'dsh-push-side-head' },
          h('span', { className: 'dsh-push-side-title' }, t('notifTitle')),
          unreadCount > 0
            ? h('span', { className: 'dsh-push-pill dsh-push-pill--active' }, String(unreadCount))
            : null,
          h('span', { className: 'dsh-push-page-spacer' }),
          h(Btn, { mini: true, title: t('refresh'), onClick: load },
            h(Icon, { name: 'refresh', size: 11 }))),
        error ? h('div', { className: 'dsh-push-error' }, error) : null,
        items.length === 0
          ? h('div', { className: 'dsh-push-hint' }, loading ? t('loading') : t('notifEmpty'))
          : rows);
    }

    /** (c) Repository management, compact: at most eight rows plus "view all". */
    function ReposSection(props) {
      const ctx = props.ctx;
      const [state, setState] = useState(null);
      const [repos, setRepos] = useState([]);
      const [query, setQuery] = useState('');
      const [search, setSearch] = useState('');
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [expanded, setExpanded] = useState('');
      const [detail, setDetail] = useState(null);
      const [detailError, setDetailError] = useState('');
      const [deleteArm, setDeleteArm] = useState('');
      const [form, setForm] = useState({ name: '', description: '', isPrivate: true });
      const [notice, setNotice] = useState('');
      // Which half of the account the list is showing. Private is the default
      // because that is usually where the working repos live.
      const [visibility, setVisibility] = useState('private');
      // List vs. cards, remembered independently of the settings page because
      // List vs. cards, and the card size. Remembered per surface so switching
      // away and back does not reset a deliberate choice.
      const [viewMode, setViewMode] = useState(() => readViewPref('section', 'card'));
      const [cardSize, setCardSize] = useState(() => readViewPref('section.size', 'small'));
      // The repository whose management dialog is open, if any. It is kept as
      // the repo OBJECT rather than a flag + id so the dialog can paint its
      // header before `/repos/manage` answers.
      const [manageRepo, setManageRepo] = useState(null);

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

      const loadRepos = useCallback(async (term) => {
        setLoading(true);
        setError('');
        try {
          const params = new URLSearchParams();
          params.set('page', '1');
          if (term) params.set('q', term);
          params.set('affiliation', 'owner,collaborator,organization_member');
          params.set('sort', 'updated');
          const data = await api(ctx, API + '/repos?' + params.toString());
          if (!aliveRef.current) return;
          setRepos((data && data.items) || []);
        } catch (err) {
          if (!aliveRef.current) return;
          setError(err.message);
          setRepos([]);
        } finally {
          if (aliveRef.current) setLoading(false);
        }
      }, [ctx]);

      useEffect(() => { loadState(); loadRepos(''); }, [loadState, loadRepos]);

      // Cards need each repo's language mix, which the list payload does not
      // carry. Without this, every card bar on the settings page stayed in the
      // empty state while the README promised a proportion bar.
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
        loadRepos(query.trim());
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
          if (!aliveRef.current) return;
          setForm({ name: '', description: '', isPrivate: true });
          setNotice(t('tabDone', { label: t('repoCreate') }));
          await loadRepos(search);
        } catch (err) {
          if (aliveRef.current) setError(err.message);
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
          if (!aliveRef.current) return;
          setNotice(t('tabDone', { label: t('repoDelete') }));
          setExpanded('');
          setDetail(null);
          await loadRepos(search);
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      };

      const copyClone = async (repo) => {
        const ok = await copyText(repo.cloneUrl || '');
        if (aliveRef.current) setNotice(ok ? t('copied') : t('copyFailed'));
      };

      const loggedIn = Boolean(state && (state.accounts || []).length > 0);
      // Private and public repos are managed separately: the API returns one
      // mixed list, so the split is applied here and the two tallies are shown
      // on the control itself, letting the user see the shape of the account
      // without switching tabs.
      const privateCount = repos.filter((repo) => repo.private).length;
      const publicCount = repos.length - privateCount;
      const visible = visibility === 'private'
        ? repos.filter((repo) => repo.private)
        : repos.filter((repo) => !repo.private);
      const shown = visible.slice(0, SIDE_REPO_LIMIT);

      const renderRepo = (repo) => {
        const open = expanded === repo.fullName;
        const armed = deleteArm === repo.fullName;
        return h('div', { className: 'dsh-push-repo', key: repo.fullName },
          h('div', { className: 'dsh-push-repo-head', onClick: () => toggleDetail(repo) },
            h(Icon, { name: 'chevron', size: 12 }),
            // The NAME is a button of its own: clicking a repository's name
            // opens the management dialog, while clicking anywhere else on the
            // row still expands the quick branch list. The row's own handler
            // is cancelled so the two never fire together.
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
            h('span', { className: 'dsh-push-page-spacer' }),
            /* Metrics sit to the RIGHT of the name, before the timestamp, and
               are single-line with a fixed line-height: the row keeps exactly
               the height it had before. */
            h(RepoMetrics, { repo, size: 10, className: 'dsh-push-row-stats' }),
            h('span', { className: 'dsh-push-repo-meta', title: repo.updatedAt || '' },
              relativeTime(repo.updatedAt))),

          open
            ? h('div', { className: 'dsh-push-repo-detail' },
              h('div', { className: 'dsh-push-row-hint' },
                t('repoDefaultBranch') + ': ' + repo.defaultBranch
                + (repo.language ? ' · ' + repo.language : '')),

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

      return h('div', { className: 'dsh-push-side' },
        h('div', { className: 'dsh-push-side-head' },
          h('span', { className: 'dsh-push-side-title' }, t('sideRepos')),
          h('span', { className: 'dsh-push-page-spacer' }),
          h(Btn, { mini: true, onClick: props.onOpenAll }, t('openAll'))),

        h('div', { className: 'dsh-push-inline' },
          h('div', { className: 'dsh-push-search dsh-push-search--compact' },
            h(Icon, { name: 'search', size: 12 }),
            h('input', {
              type: 'text',
              value: query,
              placeholder: t('pageSearchPlaceholder'),
              disabled: !loggedIn,
              onChange: (e) => setQuery(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') runSearch(); },
            })),
          h(Btn, { disabled: !loggedIn, onClick: runSearch }, t('refresh'))),

        /* Private vs public get their own lists rather than one mixed feed:
           they are managed differently (a delete is far riskier on the public
           side), and the counts make the split visible at a glance. */
        h('div', { className: 'dsh-push-inline dsh-push-segrow' },
          h(Segmented, {
            value: visibility,
            onChange: (next) => {
              setVisibility(next);
              setExpanded('');
              setDetail(null);
            },
            options: [
              { value: 'private', label: t('repoPrivate'), count: privateCount },
              { value: 'public', label: t('repoPublic'), count: publicCount },
            ],
          })),

        h('div', { className: 'dsh-push-inline dsh-push-segrow' },
          h(ViewSwitch, {
            mode: viewMode,
            size: cardSize,
            onMode: (next) => { setViewMode(next); writeViewPref('section', next); },
            onSize: (next) => { setCardSize(next); writeViewPref('section.size', next); },
          })),

        !loggedIn
          ? h('div', { className: 'dsh-push-hint' }, t('repoNoAccount'))
          : loading && repos.length === 0
            ? h('div', { className: 'dsh-push-hint' }, t('loading'))
            : error
              ? h('div', { className: 'dsh-push-error' }, error)
              : shown.length === 0
                ? h('div', { className: 'dsh-push-hint' },
                  search
                    ? t('repoEmpty')
                    : (visibility === 'private' ? t('repoNonePrivate') : t('repoNonePublic')))
                : (viewMode === 'card'
                  ? h('div', {
                    className: 'dsh-push-repocards'
                      + (cardSize === 'large' ? ' dsh-push-repocards--large' : ''),
                  }, shown.map((repo) => h(RepoCard, {
                    key: repo.fullName,
                    repo,
                    size: cardSize,
                    languages: languageOf(repo),
                    // ReposSection owns its own manage dialog; calling a
                    // prop that SettingsSection never passes crashed the click.
                    onOpen: () => setManageRepo(repo),
                    onManage: () => setManageRepo(repo),
                  })))
                  : shown.map(renderRepo)),

        visible.length > SIDE_REPO_LIMIT
          ? h('div', { className: 'dsh-push-inline' },
            h('span', { className: 'dsh-push-hint' },
              t('sideReposTruncated', { n: SIDE_REPO_LIMIT })),
            h(Btn, { mini: true, onClick: props.onOpenAll }, t('openAll')))
          : null,

        h('div', { className: 'dsh-push-inline' },
          h('input', {
            className: 'dsh-push-input',
            type: 'text',
            placeholder: t('repoName'),
            value: form.name,
            disabled: !loggedIn,
            style: { flex: '1 1 140px', width: 'auto' },
            onChange: (e) => setForm(Object.assign({}, form, { name: e.target.value })),
          }),
          h('label', { className: 'dsh-push-inline' },
            h(Switch, {
              checked: form.isPrivate,
              label: t('repoPrivate'),
              onChange: (next) => setForm(Object.assign({}, form, { isPrivate: next })),
            }),
            h('span', { className: 'dsh-push-row-hint' }, t('repoPrivate'))),
          h(Btn, { kind: 'primary', disabled: !loggedIn, onClick: createRepo }, t('repoCreate'))),

        notice ? h('div', { className: 'dsh-push-ok' }, notice) : null,

        /* The management dialog lives inside this section's tree, so it
           inherits the theme tokens and unmounts with the page. */
        h(RepoManageModal, {
          open: Boolean(manageRepo),
          repo: manageRepo,
          ctx,
          onClose: () => setManageRepo(null),
          // A mutation can change the list (a rename, a visibility flip), so
          // the list and the account document are re-read on every change.
          onChanged: () => { loadRepos(search); },
          onDeleted: () => {
            setManageRepo(null);
            setNotice(t('manageClosed'));
            setExpanded('');
            setDetail(null);
            loadRepos(search);
          },
        }));
    }

    function SettingsSection(props) {
            const ctx = props.ctx;
      // 字号与间距的全局缩放，四档界面共用同一个值。
      const [density, setDensity] = useDensity();
      // 设置页自己也记一个平台；三个入口互不影响。
      const [platform, setPlatform] = useState(() => readPlatform('settings'));
      const switchPlatform = (id) => {
        setPlatform(id);
        writePlatform('settings', id);
      }; const [state, setState] = useState(null);
      const [draft, setDraft] = useState({ oauthClientId: '', gitPath: '', defaultRemote: 'origin', showPrivate: true });
      const [error, setError] = useState('');
      const [busy, setBusy] = useState(false);
      const [savedAt, setSavedAt] = useState(0);
      const [token, setToken] = useState('');
      const [removeArmed, setRemoveArmed] = useState('');
      const [device, setDevice] = useState(null);
      const [deviceError, setDeviceError] = useState('');
      const [deviceNotice, setDeviceNotice] = useState('');
      const [open, setOpen] = useState(false);
      const [addMode, setAddMode] = useState(false);
      // Global options are collapsed by default: they are set once and then
      // never touched again, so they must not push the account panels down.
      const [connOpen, setConnOpen] = useState(false);


      const aliveRef = useRef(true);
      const pollRef = useRef(null);
      const seededRef = useRef(false);

      useEffect(() => {
        aliveRef.current = true;
        return () => {
          aliveRef.current = false;
          if (pollRef.current) clearTimeout(pollRef.current);
          pollRef.current = null;
        };
      }, []);

      const load = useCallback(async () => {
        try {
          const next = await api(ctx, API + '/state');
          if (aliveRef.current) {
            setState(next);
            setError('');
          }
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      }, [ctx]);

      useEffect(() => { load(); }, [load]);

      // Seed the editable draft once: a later /state refresh (after adding an
      // account, say) must not overwrite whatever is still being typed here.
      useEffect(() => {
        if (!state || seededRef.current) return;
        seededRef.current = true;
        setDraft({
          oauthClientId: (state.settings && state.settings.oauthClientId) || '',
          gitPath: (state.settings && state.settings.gitPath) || '',
          defaultRemote: (state.settings && state.settings.defaultRemote) || 'origin',
          showPrivate: !(state.settings && state.settings.showPrivate === false),
        });
      }, [state]);

      useEffect(() => {
        if (!savedAt) return undefined;
        const id = setTimeout(() => { if (aliveRef.current) setSavedAt(0); }, 2000);
        return () => clearTimeout(id);
      }, [savedAt]);

      /** POST through the shared helper, folding failures into the inline error. */
      const post = useCallback(async (path, body) => {
        setBusy(true);
        setError('');
        try {
          return await api(ctx, API + path, { method: 'POST', body });
        } catch (err) {
          if (aliveRef.current) setError(err.message);
          return null;
        } finally {
          if (aliveRef.current) setBusy(false);
        }
      }, [ctx]);

      const stopPoll = useCallback(() => {
        if (pollRef.current) clearTimeout(pollRef.current);
        pollRef.current = null;
        setDevice(null);
      }, []);

      /**
       * Device flow (RFC 8628): the host starts it and relays GitHub's poll
       * answer. `slow_down` is GitHub asking us to back off, so the interval
       * grows instead of the poll stopping; the deadline comes from expiresIn
       * because GitHub silently drops an expired device code.
       */
      const startDevice = useCallback(async () => {
        if (pollRef.current) clearTimeout(pollRef.current);
        pollRef.current = null;
        setDevice(null);
        setDeviceError('');
        setDeviceNotice('');
        setError('');
        setBusy(true);
        let started = null;
        try {
          started = await api(ctx, API + '/accounts/device/start', { method: 'POST', body: {} });
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        } finally {
          if (aliveRef.current) setBusy(false);
        }
        if (!started || !aliveRef.current) return;

        setDevice(started);
        const deadline = Date.now() + Math.max(10, Number(started.expiresIn) || 900) * 1000;
        let interval = Math.max(5, Number(started.interval) || 5) * 1000;

        const tick = async () => {
          if (!aliveRef.current) return;
          let result = null;
          try {
            result = await api(ctx, API + '/accounts/device/poll', {
              method: 'POST',
              body: { deviceCode: started.deviceCode },
            });
          } catch (err) {
            if (aliveRef.current) {
              setDeviceError(err.message);
              setDevice(null);
            }
            return;
          }
          if (!aliveRef.current) return;
          if (result && result.status === 'done') {
            setDevice(null);
            setDeviceError('');
            setDeviceNotice(t('deviceDone'));
            if (result.accounts) {
              setState((prev) => (prev
                ? Object.assign({}, prev, {
                  accounts: result.accounts,
                  activeAccountId: result.activeAccountId || prev.activeAccountId,
                })
                : prev));
            } else {
              load();
            }
            return;
          }
          if (result && result.status === 'slow_down') interval += 5000;
          if (Date.now() >= deadline) {
            setDevice(null);
            setDeviceError(t('deviceExpired'));
            return;
          }
          pollRef.current = setTimeout(tick, interval);
        };
        pollRef.current = setTimeout(tick, interval);
      }, [ctx, load]);

      const accounts = (state && state.accounts) || [];
      const activeId = state ? state.activeAccountId : null;
      const activeAccount = accounts.find((account) => account.id === activeId) || null;
      const gitAvailable = state ? state.gitAvailable : null;

      const addToken = async () => {
        const value = token.trim();
        if (!value) return;
        const result = await post('/accounts/token', { token: value });
        if (result && aliveRef.current) {
          setToken('');
          setState((prev) => (prev
            ? Object.assign({}, prev, { accounts: result.accounts, activeAccountId: result.activeAccountId })
            : prev));
        }
      };

      const activate = async (accountId) => {
        const result = await post('/accounts/activate', { accountId });
        if (result && aliveRef.current) {
          setState((prev) => (prev
            ? Object.assign({}, prev, { activeAccountId: result.activeAccountId || accountId })
            : prev));
        }
      };

      const removeAccount = async (accountId) => {
        setRemoveArmed('');
        const result = await post('/accounts/remove', { accountId });
        if (result && aliveRef.current) {
          setState((prev) => (prev
            ? Object.assign({}, prev, { accounts: result.accounts, activeAccountId: result.activeAccountId })
            : prev));
        }
      };

      const saveSettings = async () => {
        const result = await post('/settings', {
          oauthClientId: draft.oauthClientId.trim(),
          gitPath: draft.gitPath.trim(),
          defaultRemote: draft.defaultRemote.trim() || 'origin',
          showPrivate: draft.showPrivate,
        });
        if (result && aliveRef.current) {
          if (result.settings) setState((prev) => (prev ? Object.assign({}, prev, { settings: result.settings }) : prev));
          setSavedAt(Date.now());
        }
      };

      const copyCode = async () => {
        if (!device) return;
        const ok = await copyText(device.userCode);
        if (aliveRef.current) setDeviceNotice(ok ? t('copied') : t('copyFailed'));
      };

      const toggleCard = () => {
        setAddMode(false);
        setOpen((prev) => !prev);
      };

      const openAdd = () => {
        setOpen(true);
        setAddMode(true);
        setError('');
      };

      const closeAdd = () => {
        stopPoll();
        setDeviceError('');
        setDeviceNotice('');
        setAddMode(false);
        setOpen(false);
      };

      const pickAccount = (accountId) => {
        setAddMode(false);
        setOpen(false);
        if (accountId !== activeId) activate(accountId);
      };

      const removeRow = (accountId) => {
        if (removeArmed !== accountId) {
          setRemoveArmed(accountId);
          return;
        }
        removeAccount(accountId);
      };

      const openAll = () => {
        try {
          const layout = typeof ctx.get === 'function' ? ctx.get('layout') : null;
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel('push');
        } catch (err) {
          /* the full page is only reachable when a layout service exists */
        }
      };

      const addPanel = h(AddAccountPanel, {
        busy,
        token,
        device,
        deviceError,
        deviceNotice,
        onToken: setToken,
        onAdd: addToken,
        onStartDevice: startDevice,
        onStopDevice: stopPoll,
        onCopy: copyCode,
        onClose: closeAdd,
      });

      let accountBody;
      if (accounts.length === 0) {
        accountBody = addMode
          ? addPanel
          : h('button', {
            type: 'button',
            className: 'dsh-push-acc-card dsh-push-acc-card--empty',
            onClick: openAdd,
          },
            // The plus glyph is drawn by the icon; the label carries no "+" of
            // its own, otherwise the card shows two of them side by side.
            h('span', { className: 'dsh-push-acc-card-empty' },
              h(Icon, { name: 'plus', size: 14 }),
              t('addAccountNew')),
            h('span', { className: 'dsh-push-acc-card-hint' }, t('addAccountHint')));
      } else {
        accountBody = [
          h(AccountCard, {
            key: 'card',
            account: activeAccount || accounts[0],
            open: open,
            onToggle: toggleCard,
          }),
          open
            ? h('div', { className: 'dsh-push-acc-drop', key: 'drop' },
              addMode
                ? addPanel
                : [
                  accounts.map((account) => h(AccountRow, {
                    key: account.id,
                    account,
                    active: account.id === activeId,
                    armed: removeArmed === account.id,
                    onPick: () => pickAccount(account.id),
                    onRemove: () => removeRow(account.id),
                  })),
                  h('button', {
                    key: 'add-row',
                    type: 'button',
                    className: 'dsh-push-acc-addrow',
                    onClick: openAdd,
                  },
                    h(Icon, { name: 'plus', size: 12 }),
                    t('addAccountNew')),
                ])
            : null,
        ];
      }

      /* npm 有自己的一页：只显示 npm 的账号与包，不混进 GitHub 的内容。 */
      if (platform === 'npm') {
        return h('div', { className: 'dsh-push-root dsh-push-settings', style: densityStyle(density) },
          h('div', { className: 'dsh-push-settings-head' },
            h(PlatformSwitcher, { value: platform, onChange: switchPlatform, variant: 'settings' })),
          h('div', { className: 'dsh-push-settings-body' },
            h(NpmSection, { ctx })));
      }

      if (platform === 'cloudflare') {
        return h('div', { className: 'dsh-push-root dsh-push-settings', style: densityStyle(density) },
          h('div', { className: 'dsh-push-settings-head' },
            h(PlatformSwitcher, { value: platform, onChange: switchPlatform, variant: 'settings' })),
          h('div', { className: 'dsh-push-settings-body' },
            h(CloudflareSection, { ctx })));
      }

      return h('div', { className: 'dsh-push-root dsh-push-settings', style: densityStyle(density) },
        // GitHub 的一页，顶部同样有平台切换器。
        h('div', { className: 'dsh-push-settings-head' },
          h(PlatformSwitcher, { value: platform, onChange: switchPlatform, variant: 'settings' })),
        /* ── accounts ── */
        h('div', { className: 'dsh-push-group' },
          h('div', { className: 'dsh-push-group-head' },
            h('span', null, t('accountSection')),
            // Global, rarely-touched options live behind this gear instead of
            // occupying a permanent section below the account panels. It sits
            // in the section head's top-right corner, which is where the rest
            // of the host puts per-page options.
            h('button', {
              type: 'button',
              className: 'dsh-push-iconbtn dsh-push-gearbtn' + (connOpen ? ' is-on' : ''),
              title: t('connSection'),
              'aria-label': t('connSection'),
              'aria-expanded': connOpen ? 'true' : 'false',
              onClick: () => setConnOpen((v) => !v),
            }, h(Icon, { name: 'gear', size: 14 }))),
          h('div', { className: 'dsh-push-acc-stack' }, accountBody)),

        /* ── active-account panels ── */
        activeAccount
          ? [
            // Keyed by login: switching accounts must reload both remote panels.
            h(ContributionsSection, { key: 'contrib:' + activeAccount.login, ctx, login: activeAccount.login }),
            h(NotificationsSection, { key: 'notif:' + activeAccount.login, ctx }),
            h(ReposSection, {
              key: 'repos:' + activeAccount.login,
              ctx,
              onOpenAll: openAll,
            }),
          ]
          : null,
        state && !gitAvailable
          ? h('div', { className: 'dsh-push-error' }, t('errGitMissing'))
          : null,

        /* ── global options: a modal, not a section at the bottom ──
         *
         * These four fields are set once and then left alone, so inline they
         * pushed the account panels down and read as a stray block. A modal
         * keeps the overview page about the account and still gives the fields
         * a proper place to live (Escape / backdrop / × all close it). */
        h(Modal, {
          open: connOpen,
          onClose: () => setConnOpen(false),
          title: t('connSection'),
          footer: [
            h('div', { className: 'dsh-push-modal-status', key: 'status' },
              error ? h('div', { className: 'dsh-push-error' }, error) : null,
              savedAt ? h('div', { className: 'dsh-push-ok' }, t('saved')) : null),
            h(Btn, { key: 'close', onClick: () => setConnOpen(false) }, t('close')),
            h(Btn, {
              key: 'save',
              kind: 'primary',
              disabled: busy,
              onClick: saveSettings,
            }, t('save')),
          ],
        },
          h(Row, { title: t('oauthClientId'), hint: t('oauthClientIdHint') },
            h('input', {
              className: 'dsh-push-input',
              type: 'text',
              value: draft.oauthClientId,
              spellCheck: false,
              style: { width: '220px' },
              onChange: (e) => setDraft(Object.assign({}, draft, { oauthClientId: e.target.value })),
            })),

          h(Row, { title: t('gitPath'), hint: t('gitPathPlaceholder') },
            h('input', {
              className: 'dsh-push-input',
              type: 'text',
              placeholder: t('gitPathPlaceholder'),
              value: draft.gitPath,
              spellCheck: false,
              style: { width: '220px' },
              onChange: (e) => setDraft(Object.assign({}, draft, { gitPath: e.target.value })),
            })),

          h(Row, { title: t('defaultRemote') },
            h('input', {
              className: 'dsh-push-input',
              type: 'text',
              placeholder: t('defaultRemotePlaceholder'),
              value: draft.defaultRemote,
              spellCheck: false,
              style: { width: '140px' },
              onChange: (e) => setDraft(Object.assign({}, draft, { defaultRemote: e.target.value })),
            })),

          h(Row, { title: t('showPrivate') },
            h(Switch, {
              checked: draft.showPrivate,
              label: t('showPrivate'),
              onChange: (next) => setDraft(Object.assign({}, draft, { showPrivate: next })),
            })),

          /* 信息密度：同样属于全局设置，和上面的几项一起收在齿轮里。
           * 滑杆无级（85%–125%），右边三个按钮只是常用档的快捷方式。 */
          h(Row, { title: t('densityTitle'), hint: t('densityHint') },
            h('div', { className: 'dsh-push-density-controls' },
              h('input', {
                className: 'dsh-push-density-slider',
                type: 'range',
                min: DENSITY_MIN,
                max: DENSITY_MAX,
                step: 1,
                value: density,
                'aria-label': t('densityTitle'),
                onChange: (event) => setDensity(Number(event.target.value)),
              }),
              h('span', { className: 'dsh-push-density-value' }, density + '%'),
              h('div', { className: 'dsh-push-density-presets' },
                DENSITY_PRESETS.map((preset) => h('button', {
                  key: preset.id,
                  type: 'button',
                  className: 'dsh-push-density-preset' + (density === preset.value ? ' is-on' : ''),
                  onClick: () => setDensity(preset.value),
                }, t('density_' + preset.id)))))),

          /* git availability is a machine-wide fact, so it belongs with the
             other global options rather than on the account overview. */
          h('div', { className: 'dsh-push-row', style: { borderBottom: 'none' } },
            h('div', { className: 'dsh-push-row-label' },
              h('div', { className: 'dsh-push-row-hint' },
                t('gitVersion') + ': '
                + ((state && state.gitVersion) || (state ? t('gitMissing') : t('loading'))))),
            h(Btn, { onClick: load }, t('refresh')))));
    }

