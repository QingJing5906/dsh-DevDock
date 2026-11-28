    /* ───────────────────── push target picker (CONTRACT §3b) ────────────── */

    /**
     * How long the picker waits after the last keystroke before asking
     * `/push/remotes?q=` for the full result set.
     *
     * The local filter already narrows the prefetched page on every keystroke,
     * so this delay is invisible while typing quickly and still gives the user
     * the complete repository list a moment later. GitHub's search endpoint is
     * rate-limited much more tightly than the plain REST list, which is why the
     * query is not fired per character.
     */
    const PICKER_DEBOUNCE_MS = 300;

    /** Does one `/push/remotes` row match the typed term? */
    function pickerMatches(item, term) {
      const needle = String(term || '').toLowerCase();
      if (!needle) return true;
      const fullName = String(item.fullName || '').toLowerCase();
      const name = String(item.name || '').toLowerCase();
      return fullName.indexOf(needle) !== -1 || name.indexOf(needle) !== -1;
    }

    /**
     * Pick the destination of a push (CONTRACT §3b), both ways the user asked
     * for: browse the dropdown, or type to search GitHub.
     *
     * `value` is either `{ remote }` (a git remote that already exists) or
     * `{ target: { owner, repo } }` (a GitHub repository, which the host pushes
     * to by URL without touching `.git/config`). Those are exactly the two
     * shapes `/local/push` accepts, so the form can submit the selection
     * unchanged.
     */
    function RepoPicker(props) {
      const ctx = props.ctx;
      const remotes = props.remotes || [];
      const value = props.value || null;

      const [open, setOpen] = useState(false);
      const [term, setTerm] = useState('');
      const [prefetch, setPrefetch] = useState([]);
      const [results, setResults] = useState([]);
      const [resultTerm, setResultTerm] = useState('');
      const [searching, setSearching] = useState(false);
      const [githubError, setGithubError] = useState('');
      const [high, setHigh] = useState(0);

      const aliveRef = useRef(true);
      /** Monotonic ticket: only the newest search may write its result. */
      const requestRef = useRef(0);
      const timerRef = useRef(null);

      useEffect(() => {
        aliveRef.current = true;
        return () => {
          aliveRef.current = false;
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = null;
          // Invalidate whatever is still in flight so it cannot set state on
          // an unmounted component.
          requestRef.current += 1;
        };
      }, []);

      // Prefetch one page for browsing. Failing here is expected when no
      // account is signed in yet: the local remotes still work, so this is a
      // muted line in the dropdown rather than an error banner.
      useEffect(() => {
        let live = true;
        (async () => {
          try {
            const data = await api(ctx, API + '/push/remotes?page=1');
            if (!live || !aliveRef.current) return;
            setPrefetch((data && data.items) || []);
            setGithubError('');
          } catch (err) {
            if (!live || !aliveRef.current) return;
            setPrefetch([]);
            setGithubError(err.message);
          }
        })();
        return () => { live = false; };
      }, [ctx]);

      // Debounced GitHub search. Clearing the previous timer on every keystroke
      // is what makes it a debounce; the ticket makes a slow answer for an
      // older term unable to overwrite a newer one.
      useEffect(() => {
        if (!open) return undefined;
        const needle = term.trim();
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        if (!needle) {
          requestRef.current += 1;
          setSearching(false);
          setResults([]);
          setResultTerm('');
          return undefined;
        }
        setSearching(true);
        timerRef.current = setTimeout(async () => {
          timerRef.current = null;
          requestRef.current += 1;
          const ticket = requestRef.current;
          try {
            const data = await api(ctx, API + '/push/remotes?q=' + encodeURIComponent(needle) + '&page=1');
            if (!aliveRef.current || ticket !== requestRef.current) return;
            setResults((data && data.items) || []);
            setResultTerm(needle);
            setGithubError('');
          } catch (err) {
            if (!aliveRef.current || ticket !== requestRef.current) return;
            setResults([]);
            setResultTerm(needle);
            setGithubError(err.message);
          } finally {
            if (aliveRef.current && ticket === requestRef.current) setSearching(false);
          }
        }, PICKER_DEBOUNCE_MS);
        return () => {
          if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
          }
        };
      }, [open, term, ctx]);

      const needle = term.trim();
      const lower = needle.toLowerCase();
      // While the debounced answer is pending (or its term is behind), the
      // prefetched page is filtered locally, so typing always reacts at once.
      const githubItems = needle
        ? (resultTerm === needle ? results : prefetch.filter((item) => pickerMatches(item, needle)))
        : prefetch;
      const localRows = needle
        ? remotes.filter((row) => (
          String(row.name || '').toLowerCase().indexOf(lower) !== -1
          || String(row.url || '').toLowerCase().indexOf(lower) !== -1
        ))
        : remotes;

      /* One flat list of selectable rows, so ArrowUp/Down and Enter only ever
         deal with indices and the group headings stay purely visual. */
      const options = [];
      for (const row of localRows) {
        options.push({
          key: 'local:' + row.name,
          kind: 'local',
          name: row.name,
          detail: row.owner && row.repo ? row.owner + '/' + row.repo : (row.url || ''),
          value: { remote: row.name },
        });
      }
      for (const item of githubItems) {
        options.push({
          key: 'github:' + item.fullName,
          kind: 'github',
          name: item.fullName,
          detail: item.defaultBranch || '',
          isPrivate: item.private === true,
          value: { target: { owner: item.owner, repo: item.name } },
        });
      }
      const active = options.length === 0 ? -1 : Math.max(0, Math.min(high, options.length - 1));

      const choose = (option) => {
        if (!option) return;
        if (props.onChange) props.onChange(option.value);
        setOpen(false);
        setTerm('');
        setHigh(0);
      };

      const close = () => {
        setOpen(false);
        setTerm('');
        setHigh(0);
      };

      const onKeyDown = (event) => {
        if (!event) return;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setHigh(options.length === 0 ? 0 : (active + 1) % options.length);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          setHigh(options.length === 0 ? 0 : (active <= 0 ? options.length - 1 : active - 1));
        } else if (event.key === 'Enter') {
          event.preventDefault();
          choose(options[active]);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      };

      /* ── current selection, resolved to `owner/name` where that is known ── */
      let current = null;
      let kindLabel = t('pickerSelectedGithub');
      if (value && value.target) {
        const owner = String(value.target.owner || '');
        const repo = String(value.target.repo || '');
        const hit = prefetch.concat(results).find((item) => (
          item.owner === owner && item.name === repo
        ));
        current = {
          name: owner + '/' + repo,
          isPrivate: hit ? hit.private === true : null,
        };
      } else if (value && value.remote) {
        const row = remotes.find((item) => item.name === value.remote);
        const owner = row && row.owner ? String(row.owner) : '';
        const repo = row && row.repo ? String(row.repo) : '';
        kindLabel = t('pickerSelectedLocal');
        current = {
          name: owner && repo ? owner + '/' + repo : String(value.remote),
          isPrivate: null,
        };
      }

      let pillText = kindLabel;
      let pillClass = 'dsh-push-pill';
      if (current && current.isPrivate !== null) {
        pillText = current.isPrivate ? t('pickerPrivate') : t('pickerPublic');
      }
      if (current && current.isPrivate === true) pillClass += ' dsh-push-pill--warn';

      const renderRow = (option) => h('button', {
        key: option.key,
        type: 'button',
        role: 'option',
        'aria-selected': options[active] === option ? 'true' : 'false',
        className: 'dsh-push-picker-row' + (options[active] === option ? ' is-active' : ''),
        title: option.detail || option.name,
        onMouseEnter: () => setHigh(options.indexOf(option)),
        onClick: () => choose(option),
      },
        option.kind === 'local'
          ? h(Icon, { name: 'branch', size: 11 })
          : h(GithubMark, { size: 11 }),
        h('span', { className: 'dsh-push-picker-row-name' }, option.name),
        option.kind === 'local' && option.detail
          ? h('span', { className: 'dsh-push-hint' }, option.detail)
          : null,
        option.kind === 'github'
          ? h('span', { className: 'dsh-push-pill' },
            option.isPrivate ? t('pickerPrivate') : t('pickerPublic'))
          : null);

      const listRows = [];
      if (localRows.length > 0) {
        listRows.push(h('div', {
          className: 'dsh-push-picker-group',
          key: 'group-local',
        }, t('pickerLocalGroup')));
        for (const option of options) {
          if (option.kind === 'local') listRows.push(renderRow(option));
        }
      }
      if (githubItems.length > 0) {
        listRows.push(h('div', {
          className: 'dsh-push-picker-group',
          key: 'group-github',
        }, t('pickerGithubGroup')));
        for (const option of options) {
          if (option.kind === 'github') listRows.push(renderRow(option));
        }
      }
      if (options.length === 0) {
        // Both sources can be empty at once (a repository with no remotes and
        // no signed-in account), so the hint names whichever is missing
        // instead of claiming a search found nothing.
        if (needle) {
          listRows.push(h('div', { className: 'dsh-push-picker-empty', key: 'empty' },
            t('pickerNoMatch')));
        } else {
          if (remotes.length === 0) {
            listRows.push(h('div', { className: 'dsh-push-picker-empty', key: 'empty-local' },
              t('pickerNoLocal')));
          }
          listRows.push(h('div', { className: 'dsh-push-picker-empty', key: 'empty-github' },
            githubError || t('pickerNoGithub')));
        }
      }
      if (searching) {
        listRows.push(h('div', {
          className: 'dsh-push-picker-empty dsh-push-inline',
          key: 'searching',
        },
          h('span', { className: 'dsh-push-spin', 'aria-hidden': 'true' }),
          h('span', null, t('pickerSearching'))));
      }

      return h('div', { className: 'dsh-push-picker' },
        open
          ? h('div', { className: 'dsh-push-picker-box' },
            h(Icon, { name: 'search', size: 12 }),
            h('input', {
              type: 'text',
              value: term,
              placeholder: t('pickerSearchPlaceholder'),
              autoFocus: true,
              spellCheck: false,
              disabled: props.disabled || undefined,
              'aria-label': t('pickerTarget'),
              onChange: (event) => {
                setTerm(event.target.value);
                setHigh(0);
              },
              onKeyDown: onKeyDown,
            }),
            searching ? h('span', { className: 'dsh-push-spin', 'aria-hidden': 'true' }) : null,
            h('button', {
              type: 'button',
              className: 'dsh-push-iconbtn',
              title: t('close'),
              'aria-label': t('close'),
              onClick: close,
            }, h(Icon, { name: 'close', size: 11 })))
          : h('div', {
            className: 'dsh-push-picker-box',
            role: 'button',
            tabIndex: 0,
            'aria-label': t('pickerTarget'),
            'aria-expanded': 'false',
            onClick: () => {
              if (props.disabled) return;
              setOpen(true);
              setHigh(0);
            },
            onKeyDown: (event) => {
              if (!event) return;
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (!props.disabled) {
                  setOpen(true);
                  setHigh(0);
                }
              }
            },
          },
            h('span', { className: 'dsh-push-picker-selected' },
              current
                ? h('span', {
                  className: 'dsh-push-picker-name dsh-push-mono',
                  title: current.name,
                }, current.name)
                : h('span', { className: 'dsh-push-hint' }, t('pickerPlaceholder')),
              current ? h('span', { className: pillClass }, pillText) : null),
            h('span', { className: 'dsh-push-page-spacer' }),
            current
              ? h('button', {
                type: 'button',
                className: 'dsh-push-iconbtn',
                title: t('pickerClear'),
                'aria-label': t('pickerClear'),
                onClick: (event) => {
                  if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
                  if (props.onChange) props.onChange(null);
                },
              }, h(Icon, { name: 'close', size: 11 }))
              : null,
            h(Icon, { name: 'chevron', size: 12 })),
        open
          ? h('div', { className: 'dsh-push-picker-list', role: 'listbox' }, listRows)
          : null);
    }

