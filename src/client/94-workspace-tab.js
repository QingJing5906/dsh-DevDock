    /* ─────────────────── C. workspace Git tab ───────────────────────────── */

    /**
     * Lane geometry for one commit row.
     *
     * `/local/log` already hands us each commit's `lane`, so the row only needs
     * the lines that JOIN rows: an incoming segment (previous row's lane → this
     * dot) and an outgoing one (this dot → next row's lane). `parents` decides
     * whether a connector exists at all — a row whose successor does not name
     * it as a parent is the end of that strand, so no line may continue out of
     * it, which is what keeps two unrelated strands from being welded together.
     */
    function laneGeometry(commits, index, laneCount) {
      const laneOf = (i) => Math.max(0, Math.min(laneCount - 1, Number(commits[i] && commits[i].lane) || 0));
      const current = laneOf(index);
      const previous = index > 0 ? laneOf(index - 1) : current;
      const cx = (lane) => lane * LANE_W + LANE_W / 2;
      const mid = ROW_H / 2;
      const segments = [];

      if (index > 0) {
        // Incoming: straight down the same lane, otherwise elbow across at the
        // dot's own centre so the stroke always terminates ON the dot.
        segments.push(previous === current
          ? 'M' + cx(previous) + ' 0V' + mid
          : 'M' + cx(previous) + ' 0V' + mid + 'H' + cx(current));
      }

      const next = commits[index + 1];
      const parents = (commits[index] && commits[index].parents) || [];
      if (next && parents.indexOf(next.sha) !== -1) {
        const target = laneOf(index + 1);
        segments.push(target === current
          ? 'M' + cx(current) + ' ' + mid + 'V' + ROW_H
          : 'M' + cx(current) + ' ' + mid + 'V' + ROW_H + 'H' + cx(target));
      }

      return { d: segments.join(' '), x: cx(current) };
    }

    function WorkspaceTab(props) {
            const ctx = props.ctx;
      const [density] = useDensity(); const visible = props.visible !== false;
      // 工作区标签页也各有自己的平台记忆。
      const [platform, setPlatform] = useState(() => readPlatform('tab'));
      const switchPlatform = (id) => {
        setPlatform(id);
        writePlatform('tab', id);
      };
      // `repoRoot` is the selected Git repository when `cwd` is a workspace
      // container holding several; it is the path git commands must target,
      // while `cwd` alone would be the folder that merely contains them.
      const scopeDir = (props.scope && (props.scope.repoRoot || props.scope.cwd)) || '';
      // 会话目录可能是「装了几个仓库的容器」，本身不是仓库。给它一个可覆盖的
      // 目录选择：选过之后 Git 面板指向选中的目录，而不是干巴巴一句「不是仓库」。
      const tabDir = useTabDir(ctx, scopeDir);
      const cwd = tabDir.dir;

      const [status, setStatus] = useState(null);
      const [log, setLog] = useState(null);
      const [error, setError] = useState('');
      const [busy, setBusy] = useState('');
      const [panel, setPanel] = useState('');
      const [toast, setToast] = useState(null);
      const [output, setOutput] = useState('');
      const [diff, setDiff] = useState(null);
      const [unpicked, setUnpicked] = useState(() => new Set());
      const [restoreArm, setRestoreArm] = useState('');
      const [tagRef, setTagRef] = useState('HEAD');
      const [resetRef, setResetRef] = useState('HEAD');
      const [initOpen, setInitOpen] = useState(false);
      const [hasAccount, setHasAccount] = useState(false);
      // 关联远端 needs its OWN read (/local/remotes): the form opens right
      // before a write and must show .git/config as it is now, not the value
      // captured by the last status poll.
      const [remotes, setRemotes] = useState([]);
      // Which VERSION the push form starts on, so a commit row can seed it.
      const [pushSource, setPushSource] = useState(null);
      const [mergeConflict, setMergeConflict] = useState(false);

      const aliveRef = useRef(true);
      const busyRef = useRef(false);

      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      useEffect(() => {
        if (!toast) return undefined;
        const id = setTimeout(() => { if (aliveRef.current) setToast(null); }, TOAST_MS);
        return () => clearTimeout(id);
      }, [toast]);

      // The remote switch defaults ON only when there is an account to create
      // it with; that is a property of the plugin, not of the repository, so it
      // is probed last and re-probed whenever the tab is reopened.
      useEffect(() => {
        if (!visible || hasAccount) return undefined;
        let live = true;
        (async () => {
          try {
            const data = await api(ctx, API + '/state');
            if (live && aliveRef.current) setHasAccount(((data && data.accounts) || []).length > 0);
          } catch (err) {
            /* no account list only leaves the switch at its OFF default */
          }
        })();
        return () => { live = false; };
      }, [ctx, visible, hasAccount]);

      const refresh = useCallback(async (quiet) => {
        if (!cwd) return;
        if (!quiet) setError('');
        try {
          const next = await api(ctx, API + '/local/status?path=' + encodeURIComponent(cwd));
          if (!aliveRef.current) return;
          setStatus(next);
          if (next && next.isRepo) {
            try {
              const history = await api(ctx, API + '/local/log?path=' + encodeURIComponent(cwd) + '&limit=60');
              if (aliveRef.current) setLog(history);
            } catch (err) {
              // A fresh `git init` has no HEAD yet — an empty graph, not an error.
              if (aliveRef.current) setLog({ commits: [], hasMore: false });
            }
          } else if (aliveRef.current) {
            setLog(null);
            setDiff(null);
          }
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      }, [ctx, cwd]);

      useEffect(() => { if (cwd) refresh(false); }, [cwd, refresh]);

      // Poll only while the tab is the visible, active one. The first paint is
      // already handled by the mount effect above, so this installs the timer
      // alone — two effects both fetching on mount would double every load.
      useEffect(() => {
        if (!cwd || !visible) return undefined;
        const id = setInterval(() => {
          if (!busyRef.current) refresh(true);
        }, STATUS_POLL_MS);
        return () => clearInterval(id);
      }, [cwd, visible, refresh]);

      /* An agent cannot run a review on its own any more: it records a
         request, and this poll turns that request into the ordinary review
         dialog so the user picks the items. Polling is what makes the agent
         path and the button path end in the same place.

         审查已迁到 dsh-devdock-review，所以待确认请求也要问那个插件。
         没装就没有这个轮询——不然每次轮询都会打到一条不存在的路由。 */
      useEffect(() => {
        if (!cwd) return undefined;
        const cap = readCapability('review');
        if (!cap || typeof cap.api !== 'string') return undefined;
        let live = true;
        const check = async () => {
          try {
            const data = await api(ctx, cap.api + '/pending?path=' + encodeURIComponent(cwd));
            if (!live || !aliveRef.current) return;
            const pending = data && data.pending;
            if (!pending) return;
            // Already showing it? Leave the user alone.
            setReviewPending((current) => (current && current.id === pending.id ? current : pending));
            setReviewOpen(true);
          } catch (error) {
            /* a failed poll must never disturb the panel */
          }
        };
        check();
        const id = setInterval(check, STATUS_POLL_MS);
        return () => { live = false; clearInterval(id); };
      }, [ctx, cwd]);

      // The picked set is per repository: another root means other file paths.
      const rootKey = (status && status.root) || '';
      useEffect(() => { setUnpicked(new Set()); }, [rootKey]);

      const exec = useCallback(async (label, path, body) => {
        if (!cwd) return null;
        setBusy(label);
        busyRef.current = true;
        try {
          const payload = Object.assign({ path: cwd }, body || {});
          const data = await api(ctx, API + path, { method: 'POST', body: payload });
          if (!aliveRef.current) return data;
          setToast({ kind: 'ok', text: t('tabDone', { label }) });
          setOutput(data && typeof data.output === 'string' ? data.output : '');
          setPanel('');
          setDiff(null);
          await refresh(true);
          return data;
        } catch (err) {
          if (aliveRef.current) {
            setToast({ kind: 'err', text: err.message });
            setOutput(err.detail || '');
          }
          return null;
        } finally {
          if (aliveRef.current) {
            setBusy('');
            busyRef.current = false;
          }
        }
      }, [ctx, cwd, refresh]);

      const openDiff = useCallback(async (file, staged) => {
        if (!cwd) return;
        try {
          const data = await api(ctx, API + '/local/diff?path=' + encodeURIComponent(cwd)
            + '&file=' + encodeURIComponent(file) + '&staged=' + (staged ? 'true' : 'false'));
          if (aliveRef.current) {
            setDiff({ file, patch: (data && data.patch) || '', truncated: data && data.truncated === true });
          }
        } catch (err) {
          if (aliveRef.current) setToast({ kind: 'err', text: err.message });
        }
      }, [ctx, cwd]);

      /**
       * 反向提交 — `POST /local/revert` (CONTRACT §3's row for this action).
       *
       * The host ALSO registers `/local/revert-commit` as a second alias of
       * the same method. Exactly one is the working path here: `/local/revert`
       * is always tried first and the alias is used ONLY when the route itself
       * is absent (a 404/405, i.e. not a git failure) — never to retry a revert
       * that genuinely failed, which could undo two commits.
       */
      const revertCommit = async (sha) => {
        if (!cwd) return null;
        setBusy(t('tabRevert'));
        busyRef.current = true;
        try {
          const body = { path: cwd, sha };
          let data;
          try {
            data = await api(ctx, API + '/local/revert', { method: 'POST', body });
          } catch (err) {
            const missing = err && (err.code === 'HTTP_404' || err.code === 'HTTP_405');
            if (!missing) throw err;
            data = await api(ctx, API + '/local/revert-commit', { method: 'POST', body });
          }
          if (!aliveRef.current) return data;
          setToast({ kind: 'ok', text: t('tabDone', { label: t('tabRevert') }) });
          setOutput(data && typeof data.output === 'string' ? data.output : '');
          setPanel('');
          setDiff(null);
          await refresh(true);
          return data;
        } catch (err) {
          if (aliveRef.current) {
            setToast({ kind: 'err', text: err.message });
            setOutput(err.detail || '');
          }
          return null;
        } finally {
          if (aliveRef.current) {
            setBusy('');
            busyRef.current = false;
          }
        }
      };

      /** `GET /local/remotes` — the 关联远端 form's own read. */
      const loadRemotes = useCallback(async () => {
        if (!cwd) return;
        try {
          const data = await api(ctx, API + '/local/remotes?path=' + encodeURIComponent(cwd));
          if (!aliveRef.current) return;
          setRemotes(data && Array.isArray(data.remotes) ? data.remotes : []);
        } catch (err) {
          // A broken `git remote -v` is reported by the write itself with a
          // real message; the form still works from the status copy.
          if (aliveRef.current) setRemotes([]);
        }
      }, [ctx, cwd]);

      // Seed the remote list from the status document so the bar can tell an
      // unlinked clone from a linked one before the first explicit read.
      useEffect(() => {
        if (!status) return;
        const list = Array.isArray(status.remotes) ? status.remotes : [];
        if (list.length > 0) setRemotes((prev) => (prev.length === 0 ? list : prev));
      }, [status]);

      /** `POST /local/remote` — add or change a remote, then re-read. */
      const saveRemote = async (body) => {
        const data = await exec(t('remoteSaveAction'), '/local/remote', body);
        if (data) await loadRemotes();
        return data;
      };

      /**
       * `POST /local/branch/delete`. Returns true only when git ACCEPTED it, so
       * the branch form knows whether to offer the forced retry.
       */
      const deleteBranch = async (name, force) => {
        const label = force ? t('branchDeleteForce') : t('branchDeleteAction');
        setBusy(label);
        busyRef.current = true;
        try {
          const data = await api(ctx, API + '/local/branch/delete', {
            method: 'POST',
            body: { path: cwd, name, force },
          });
          if (!aliveRef.current) return true;
          setToast({ kind: 'ok', text: t('tabDone', { label }) });
          setOutput(data && typeof data.output === 'string' ? data.output : '');
          setPanel('');
          await refresh(true);
          return true;
        } catch (err) {
          if (aliveRef.current) {
            setToast({ kind: 'err', text: err.message });
            setOutput(err.detail || '');
          }
          return false;
        } finally {
          if (aliveRef.current) {
            setBusy('');
            busyRef.current = false;
          }
        }
      };

      /**
       * `POST /local/merge`. A failure keeps git's own output AND flips
       * `mergeConflict` when git reported conflicts, so the panel can name the
       * state in Chinese on top of the raw text.
       */
      const mergeRef = async (body) => {
        setMergeConflict(false);
        setBusy(t('mergeRun'));
        busyRef.current = true;
        try {
          const data = await api(ctx, API + '/local/merge', {
            method: 'POST',
            body: Object.assign({ path: cwd }, body),
          });
          if (!aliveRef.current) return data;
          setToast({ kind: 'ok', text: t('tabDone', { label: t('mergeRun') }) });
          setOutput(data && typeof data.output === 'string' ? data.output : '');
          setPanel('');
          await refresh(true);
          return data;
        } catch (err) {
          const raw = String(err.detail || err.message || '');
          if (aliveRef.current) {
            setToast({ kind: 'err', text: err.message });
            setOutput(raw);
            if (/CONFLICT|Automatic merge failed/i.test(raw)) setMergeConflict(true);
          }
          return null;
        } finally {
          if (aliveRef.current) {
            setBusy('');
            busyRef.current = false;
          }
        }
      };

      // Pre-push review (CONTRACT §3d). Declared HERE, above every early
      // return: a hook inside a conditional branch violates the rules of hooks
      // and left `reviewResult` undefined on the normal path, which crashed the
      // whole tab on a real repository.
      const [reviewOpen, setReviewOpen] = useState(false);
      // The request an agent raised, if any. Rendering the dialog from it is
      // what guarantees the agent path asks the user before inspecting anything.
      const [reviewPending, setReviewPending] = useState(null);
      const [reviewResult, setReviewResult] = useState(null);

      const copySha = async (sha) => {
        const ok = await copyText(sha);
        if (aliveRef.current) setToast({ kind: ok ? 'ok' : 'err', text: ok ? t('copied') : t('copyFailed') });
      };

      const files = (status && status.files) || [];
      const isPicked = (path) => !unpicked.has(path);
      const togglePick = (path) => {
        setUnpicked((prev) => {
          const next = new Set(prev);
          if (next.has(path)) next.delete(path);
          else next.add(path);
          return next;
        });
      };
      const pickedPaths = files.filter((file) => !unpicked.has(file.path)).map((file) => file.path);

      const groups = groupFiles(files);
      const commits = (log && log.commits) || [];
      const laneCount = commits.reduce((max, commit) => Math.max(max, (Number(commit.lane) || 0) + 1), 1);

      const openPanel = (name) => setPanel(panel === name ? '' : name);
      const problem = (text) => setToast({ kind: 'err', text });

      /* 审查已迁到 dsh-devdock-review 独立插件。这里只探测：
       * 装了就用它的对话框，没装就给一个灰色入口说明去哪装。
       * 探测走的是页面级能力总线，所以两个包同时装也能互相看见。 */
      const reviewCap = useCapability('review');
      const reviewDialog = reviewCap && typeof reviewCap.Dialog === 'function'
        ? h(reviewCap.Dialog, {
          open: reviewOpen,
          path: cwd,
          status,
          ctx,
          // Seeded when an agent asked for a review; null for a manual click.
          pending: reviewPending,
          onClose: () => {
            setReviewOpen(false);
            // Answering (either way) frees the slot so a later request can open
            // a fresh dialog instead of being swallowed by the dedupe guard.
            const pending = reviewPending;
            setReviewPending(null);
            if (pending && pending.id) {
              api(ctx, `${reviewCap.api}/pending/clear`, { method: 'POST', body: { id: pending.id } })
                .catch(() => {});
            }
          },
          onReviewed: (result) => setReviewResult(result),
        })
        : null;

      /* npm 不是「目录」概念，所以这个入口在 npm 模式下不看 cwd：
       * 直接给账号与包列表，避免出现一个永远空着的 Git 面板。 */
      /* 标签页绑定一个目录，所以 npm 在这里只讲这个项目：清单、发布自检、
       * 依赖是否落后。换目录就是另一套信息。 */
      if (platform === 'npm') {
        return h('div', { className: 'dsh-push-root dsh-push-tab', style: densityStyle(density) },
          reviewDialog,
          h('div', { className: 'dsh-push-tab-head' },
            h('div', { className: 'dsh-push-tab-repo' },
             h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
              h('span', { className: 'dsh-push-page-spacer' }),
              // 发布用的令牌来自当前账号，所以这里必须能看见并切换它。
              h(NpmAccountPicker, { ctx }),
              h(Btn, { mini: true, onClick: () => refresh(false), title: t('refresh') },
                h(Icon, { name: 'refresh', size: 12 })))),
          h('div', { className: 'dsh-push-scroll' },
            h(NpmProjectPanel, { ctx, cwd })));
      }

      if (platform === 'cloudflare') {
        return h('div', { className: 'dsh-push-root dsh-push-tab', style: densityStyle(density) },
          reviewDialog,
          h('div', { className: 'dsh-push-tab-head' },
            h('div', { className: 'dsh-push-tab-repo' },
              h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
              h('span', { className: 'dsh-push-page-spacer' }),
              h(CloudflareAccountPicker, { ctx }),
              h(Btn, { mini: true, onClick: () => refresh(false), title: t('refresh') },
                h(Icon, { name: 'refresh', size: 12 })))),
          h('div', { className: 'dsh-push-scroll' },
            h(CloudflareWorkspaceTab, { ctx, scope: props.scope })));
      }

      /* ── no workspace path: nothing can be asked of git without one ── */
      if (!cwd) {
        return h('div', { className: 'dsh-push-root dsh-push-tab', style: densityStyle(density) },
        reviewDialog,
          h('div', { className: 'dsh-push-tab-head' },
            h('div', { className: 'dsh-push-tab-repo' },
             h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
              h('span', { className: 'dsh-push-tab-repo-name' }, t('tabTitle')))),
          h('div', { className: 'dsh-push-scroll' },
            h('div', { className: 'dsh-push-section-sub', style: { padding: '12px 10px' } },
              t('tabNoCwd'))),
          h('div', { className: 'dsh-push-toastbar' }, t('tabNoCwd')));
      }

      /* ── empty state + init form, when the directory is not a repository ── */
      if (status && !status.isRepo) {
        const resolved = (props.scope && (props.scope.repoRoot || props.scope.cwd)) || cwd;
        return h('div', { className: 'dsh-push-root dsh-push-tab', style: densityStyle(density) },
        reviewDialog,
          h('div', { className: 'dsh-push-tab-head' },
            h('div', { className: 'dsh-push-tab-repo' },
             h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
              h('span', { className: 'dsh-push-tab-repo-name' }, t('tabTitle')))),

          h('div', { className: 'dsh-push-tab-dirbar' },
            h(DirPickerBar, {
              dir: tabDir.dir,
              source: tabDir.source,
              onPick: async () => { await tabDir.pick(); refresh(false); },
              onClear: () => { tabDir.clear(); refresh(false); },
              compact: true,
            })),
          h('div', { className: 'dsh-push-scroll' },
            h('div', { className: 'dsh-push-repoempty' },
              h('div', { className: 'dsh-push-repoempty-icon' }, h(Icon, { name: 'branch', size: 32 })),
              h('div', { className: 'dsh-push-repoempty-title' }, t('tabNotRepo')),
              h('div', { className: 'dsh-push-hint dsh-push-repoempty-path', title: resolved }, resolved),
              h('div', { className: 'dsh-push-hint' }, t('tabNotRepoHint')),

              initOpen
                ? h('div', { className: 'dsh-push-repoempty-form' },
                  h(InitForm, {
                    busy: busy,
                    cwd,
                    hasAccount,
                    onGo: (body) => exec(t('tabInitSubmit'), '/local/init', body),
                    onRefresh: () => refresh(false),
                  }))
                : h(Btn, {
                  kind: 'primary',
                  disabled: Boolean(busy),
                  onClick: () => setInitOpen(true),
                }, t('tabCreateRepo')))),

          h('div', { className: 'dsh-push-toastbar' + (toast ? ' dsh-push-toastbar--' + toast.kind : '') },
            toast ? toast.text : (error || '')));
      }

      /* ── 关联远端 bar ──
       *
       * The audit's headline gap: a clone with no remote could never be linked
       * from this tab. The bar appears in BOTH states — a prominent warning-toned
       * call to action when nothing is linked, a muted "change it" line when
       * something is — so the affordance never disappears from the page. */
      const linkedRemote = status && status.githubRemote ? status.githubRemote : null;
      const knownRemotes = remotes.length > 0
        || Boolean(status && Array.isArray(status.remotes) && status.remotes.length > 0);
      const remoteBar = h('div', { className: 'dsh-push-remotebar' },
        linkedRemote
          ? h('span', { className: 'dsh-push-remotebar-text dsh-push-remotebar-text--ok' },
            t('remoteLinkedHint', {
              name: linkedRemote.name || 'origin',
              url: linkedRemote.url || (linkedRemote.owner + '/' + linkedRemote.repo),
            }))
          : h('span', { className: 'dsh-push-remotebar-text' },
            t('remoteUnlinked') + ' — ' + t('remoteUnlinkedHint')),
        h(Btn, {
          mini: true,
          kind: linkedRemote || knownRemotes ? undefined : 'primary',
          disabled: Boolean(busy),
          onClick: () => setPanel(panel === 'remote' ? '' : 'remote'),
        }, linkedRemote || knownRemotes ? t('remoteChangeCta') : t('remoteLinkCta')));

      return h('div', { className: 'dsh-push-root dsh-push-tab', style: densityStyle(density) },
        reviewDialog,
        /* ── repo line ── */
        h('div', { className: 'dsh-push-tab-head' },
          h('div', { className: 'dsh-push-tab-repo' },
           h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
            h('span', { className: 'dsh-push-tab-repo-name', title: cwd },
              status && status.githubRemote
                ? status.githubRemote.owner + '/' + status.githubRemote.repo
                : t('tabNoRemote')),
            h('span', { className: 'dsh-push-page-spacer' }),
            h(Btn, { mini: true, onClick: () => refresh(false), title: t('refresh') },
              h(Icon, { name: 'refresh', size: 12 }))),
          h('div', { className: 'dsh-push-tab-repo-sub' },
            status && status.branch
              ? h('span', { className: 'dsh-push-pill dsh-push-pill--active' },
                h(Icon, { name: 'branch', size: 11 }), status.branch)
              : h('span', { className: 'dsh-push-pill dsh-push-pill--warn' },
                status && status.detachedHead ? t('tabDetached') : '—'),
            status
              ? h('span', null, '↑' + (status.ahead || 0) + ' ↓' + (status.behind || 0))
              : null,
            status && status.dirty
              ? h('span', { className: 'dsh-push-pill' },
                t('tabStaged') + ' ' + (status.dirty.staged || 0)
                + ' · ' + t('tabUnstaged') + ' ' + (status.dirty.changed || 0)
                + ' · ' + t('tabUntracked') + ' ' + (status.dirty.untracked || 0))
              : null,
            status && status.dirty && status.dirty.conflicted > 0
              ? h('span', { className: 'dsh-push-pill dsh-push-pill--err' },
                t('tabConflicted') + ' ' + status.dirty.conflicted)
              : null,
            !cwd ? h('span', { className: 'dsh-push-error' }, t('tabNoCwd')) : null,
            error ? h('span', { className: 'dsh-push-error', title: error }, error) : null)),
        /* ── 目录条：换一个目录看，或恢复跟随会话 ── */
        h('div', { className: 'dsh-push-tab-dirbar' },
          h(DirPickerBar, {
            dir: tabDir.dir,
            source: tabDir.source,
            onPick: async () => { await tabDir.pick(); refresh(false); },
            onClear: () => { tabDir.clear(); refresh(false); },
            compact: true,
          })),
        /* ── toolbar ── */
        /* ── 关联远端 / 更换远端 ── */
        remoteBar,

        /* ── toolbar ── */
        h('div', { className: 'dsh-push-toolbar' },
          toolbarButton('commit', t('tabCommit')),
          toolbarButton('push', t('tabPush')),
          toolbarButton('pull', t('tabPull')),
          toolbarButton('fetch', t('tabFetch')),
          toolbarButton('reset', t('tabReset')),
          toolbarButton('branch', t('tabBranch')),
          toolbarButton('tag', t('tabTag')),
          toolbarButton('stash', t('stashTitle')),
          toolbarButton('merge', t('mergeTitle')),
          toolbarButton('more', t('tabMore'))),

        /* ── inline toolbar form ── */
        panel === 'remote'
          ? h(RemoteForm, {
            status,
            ctx,
            busy,
            remotes,
            initialName: linkedRemote && linkedRemote.name ? linkedRemote.name : 'origin',
            initialUrl: linkedRemote && linkedRemote.url ? linkedRemote.url : '',
            onRun: saveRemote,
            onCancel: () => setPanel(''),
          })
          : null,
        panel === 'commit'
          ? h(CommitForm, {
            status, busy, pickedPaths, isPicked, onTogglePick: togglePick, onProblem: problem,
            onSubmit: async (body, alsoPush) => {
              const committed = await exec(t('tabCommit'), '/local/commit', body);
              if (committed && alsoPush) await exec(t('tabPush'), '/local/push', {});
            },
          })
          : null,
        panel === 'push'
          ? h(PushForm, {
            status,
            busy,
            ctx,
            cwd,
            // 审查已独立成插件：这里把「能力在不在」告诉 PushForm，
            // 它在场就渲染按钮、缺席就渲染灰色入口。
            reviewAvailable: Boolean(reviewCap && typeof reviewCap.Dialog === 'function'),
            onReview: () => setReviewOpen(true),
            // A blocker finding warns on the push button; it never disables it,
            // because the user may have a reason to push anyway.
            reviewBlocked: Boolean(reviewResult && Array.isArray(reviewResult.findings)
              && reviewResult.findings.some((finding) => finding.severity === 'blocker')),
            // Recent commits for 指定提交 come from the ALREADY-LOADED graph:
            // re-fetching /local/log here would be a second source of truth.
            commits,
            initialSource: pushSource,
            onProblem: problem,
            onRun: (body) => exec(t('tabPush'), '/local/push', body),
            // CONTRACT §3b's optional companion: a remembered target that has
            // gone wrong would otherwise be permanent from inside the panel.
            onForgetMemory: async () => {
              const data = await exec(t('pushForgetMemory'), '/local/push/target/forget', {});
              if (data) setToast({ kind: 'ok', text: t('pushMemoryForgotten') });
              return data;
            },
          })
          : null,
        panel === 'pull'
          ? h(PullForm, { status, busy, onRun: (body) => exec(t('tabPull'), '/local/pull', body) })
          : null,
        panel === 'fetch'
          ? h(FetchForm, { status, busy, onRun: (body) => exec(t('tabFetch'), '/local/fetch', body) })
          : null,
        panel === 'reset'
          ? h(ResetForm, {
            busy, initialRef: resetRef,
            onRun: (body) => exec(t('tabReset'), '/local/reset', body),
          })
          : null,
        panel === 'branch'
          ? h(BranchForm, {
            status, busy,
            onRun: (body) => exec(t('tabNewBranch'), '/local/branch', body),
            onCheckout: (ref) => exec(t('tabCheckout'), '/local/checkout', { ref }),
            onDelete: deleteBranch,
          })
          : null,
        panel === 'tag'
          ? h(TagForm, {
            status, busy, initialRef: tagRef,
            onRun: (body) => exec(t('tabTag'), '/local/tag', body),
          })
          : null,
        panel === 'stash'
          ? h(StashForm, {
            status,
            busy,
            onCreate: (body) => exec(t('stashCreate'), '/local/stash', body),
            onPop: (index) => exec(t('stashPop'), '/local/stash/pop', { index }),
          })
          : null,
        panel === 'merge'
          ? h(MergeForm, {
            status,
            busy,
            conflict: mergeConflict,
            onRun: mergeRef,
          })
          : null,
        panel === 'more'
          ? h(DiscardAllForm, {
            busy,
            onRun: () => exec(t('discardAllArm'), '/local/discard-all', { confirm: true }),
            onCancel: () => setPanel(''),
          })
          : null,

        /* ── scrolling body ── */
        h('div', { className: 'dsh-push-scroll' },
          /* changes */
          h('div', { className: 'dsh-push-section' },
            h('div', { className: 'dsh-push-section-head' },
              h(Icon, { name: 'check', size: 12 }),
              t('tabChanges'),
              status && status.dirty
                ? h('span', { className: 'dsh-push-pill' },
                  (status.dirty.changed || 0) + ' · ' + (status.dirty.untracked || 0))
                : null),
            files.length === 0
              ? h('div', { className: 'dsh-push-section-sub' }, status ? t('tabNoFiles') : t('loading'))
              : [
                fileGroup('staged', t('tabStaged'), groups.staged, 'dsh-push-pill--ok'),
                fileGroup('unstaged', t('tabUnstaged'), groups.unstaged, ''),
                fileGroup('untracked', t('tabUntracked'), groups.untracked, ''),
                fileGroup('conflicted', t('tabConflicted'), groups.conflicted, 'dsh-push-pill--err'),
              ],
            diff
              ? h('div', { style: { padding: '4px 10px 10px' } },
                h('div', { className: 'dsh-push-section-sub', style: { padding: '0 0 4px' } },
                  h('span', { className: 'dsh-push-mono', title: diff.file }, diff.file),
                  h('span', { className: 'dsh-push-page-spacer' }),
                  h(Btn, { mini: true, onClick: () => setDiff(null) }, h(Icon, { name: 'close', size: 11 }))),
                renderDiff(diff.patch, diff.truncated))
              : null),

          /* git graph */
          h('div', { className: 'dsh-push-section' },
            h('div', { className: 'dsh-push-section-head' },
              h(Icon, { name: 'branch', size: 12 }),
              t('tabGraph'),
              commits.length > 0 ? h('span', { className: 'dsh-push-pill' }, String(commits.length)) : null),
            commits.length === 0
              ? h('div', { className: 'dsh-push-section-sub' },
                status && status.isRepo ? t('tabEmptyLog') : t('loading'))
              : commits.map((commit, index) => {
                const geometry = laneGeometry(commits, index, laneCount);
                return h('div', {
                  className: 'dsh-push-commit',
                  key: commit.sha,
                  title: commit.subject,
                },
                  h('svg', {
                    className: 'dsh-push-commit-graph',
                    width: laneCount * LANE_W,
                    height: ROW_H,
                    viewBox: '0 0 ' + (laneCount * LANE_W) + ' ' + ROW_H,
                    'aria-hidden': 'true',
                  },
                    h('path', {
                      d: geometry.d,
                      fill: 'none',
                      stroke: 'currentColor',
                      strokeWidth: '1.5',
                    }),
                    h('circle', {
                      className: 'dsh-push-commit-dot',
                      cx: geometry.x,
                      cy: ROW_H / 2,
                      r: 3,
                    })),
                  h('span', { className: 'dsh-push-commit-subject' }, commit.subject),
                  (commit.refs || []).slice(0, 2).map((ref) => h('span', {
                    className: 'dsh-push-ref', key: ref, title: ref,
                  }, ref)),
                  h('span', { className: 'dsh-push-commit-sha dsh-push-mono' }, commit.shortSha),
                  h('span', { className: 'dsh-push-commit-meta' }, commit.author),
                  h('span', { className: 'dsh-push-commit-meta' }, relativeTime(commit.date)),
                  h('div', { className: 'dsh-push-commit-actions' },
                    h(Btn, {
                      mini: true, disabled: Boolean(busy), title: t('tabCheckoutAction'),
                      onClick: () => exec(t('tabCheckoutAction'), '/local/checkout', { ref: commit.sha }),
                    }, t('tabCheckoutAction')),
                    h(Btn, {
                      mini: true, disabled: Boolean(busy), title: t('tabRevert'),
                      onClick: () => revertCommit(commit.sha),
                    }, t('tabRevert')),
                    h(Btn, {
                      mini: true, disabled: Boolean(busy), title: t('pushThisVersion'),
                      onClick: () => {
                        // Seed the push form with THIS commit as the source.
                        setPushSource({ kind: 'commit', value: commit.sha });
                        setPanel('push');
                      },
                    }, t('pushThisVersion')),
                    h(Btn, {
                      mini: true, title: t('tabCopySha'),
                      onClick: () => copySha(commit.sha),
                    }, h(Icon, { name: 'copy', size: 11 })),
                    h(Btn, {
                      mini: true, title: t('tabTagHere'),
                      onClick: () => { setTagRef(commit.sha); setPanel('tag'); },
                    }, t('tabTagHere')),
                    h(Btn, {
                      mini: true, kind: 'danger', title: t('tabResetHere'),
                      onClick: () => { setResetRef(commit.sha); setPanel('reset'); },
                    }, t('tabResetHere'))));
              }))),

        /* ── status line ── */
        h('div', { className: 'dsh-push-toastbar' + (toast ? ' dsh-push-toastbar--' + toast.kind : '') },
          output ? h('pre', { className: 'dsh-push-output' }, output) : null,
          toast ? toast.text : (busy ? t('busy') + ' ' + busy : (error || ''))));

      /* ── local render helpers (need the component's state) ── */

      function toolbarButton(name, label) {
        return h(Btn, {
          active: panel === name,
          disabled: Boolean(busy),
          onClick: () => openPanel(name),
        }, label);
      }

      function fileGroup(key, label, list, pillClass) {
        if (!list || list.length === 0) return null;
        return h('div', { key },
          h('div', { className: 'dsh-push-section-sub' },
            h('span', { className: 'dsh-push-pill ' + (pillClass || '') }, label + ' ' + list.length)),
          list.map((file) => {
            const armed = restoreArm === file.path;
            return h('div', {
              className: 'dsh-push-file',
              key: file.path,
              title: file.path,
              onClick: () => openDiff(file.path, file.staged),
            },
              h('input', {
                type: 'checkbox',
                className: 'dsh-push-checkbox',
                checked: isPicked(file.path),
                'aria-label': t('tabIncludeFiles'),
                title: t('tabPickHint'),
                onClick: (event) => event.stopPropagation(),
                onChange: () => togglePick(file.path),
              }),
              h('span', { className: 'dsh-push-file-name' }, file.path),
              h('div', { className: 'dsh-push-file-actions' },
                // This toggles INCLUSION in the next commit, not the git
                // index, so the label must not say 暂存/取消暂存.
                h(Btn, {
                  mini: true,
                  disabled: Boolean(busy),
                  title: t('tabPickHint'),
                  onClick: () => togglePick(file.path),
                }, isPicked(file.path) ? t('tabPickExclude') : t('tabPickInclude')),
                file.conflicted
                  ? null
                  : h(Btn, {
                    mini: true,
                    kind: 'danger',
                    disabled: Boolean(busy),
                    title: t('tabRestoreHint'),
                    onClick: async () => {
                      if (!armed) { setRestoreArm(file.path); return; }
                      setRestoreArm('');
                      await exec(t('tabRestore'), '/local/restore', {
                        files: [file.path],
                        staged: false,
                      });
                    },
                  }, armed ? t('tabRestoreConfirm') : t('tabRestore'))));
          }));
      }

      function renderDiff(patch, truncated) {
        const split = splitPatch(patch);
        const rows = split.lines.map((line, index) => {
          let kind = '';
          if (line.startsWith('@@')) kind = ' dsh-push-diff-line--hunk';
          else if (line.startsWith('+') && !line.startsWith('+++')) kind = ' dsh-push-diff-line--add';
          else if (line.startsWith('-') && !line.startsWith('---')) kind = ' dsh-push-diff-line--del';
          return h('span', { className: 'dsh-push-diff-line' + kind, key: index }, line || ' ');
        });
        return [
          h('pre', { className: 'dsh-push-diff', key: 'diff' }, rows),
          split.folded || truncated
            ? h('div', { className: 'dsh-push-hint', key: 'folded' },
              t('tabDiffTruncated', { n: split.lines.length }))
            : null,
        ];
      }
    }

    /** 初始化仓库: expanded from the not-a-repository empty state. */
    function InitForm(props) {
      const base = (props.cwd || '').replace(/[\\/]+$/, '').split(/[\\/]/).pop() || '';
      const [name, setName] = useState(base);
      const [isPrivate, setPrivate] = useState(true);
      const [createRemote, setCreateRemote] = useState(Boolean(props.hasAccount));
      const [remoteName, setRemoteName] = useState('origin');

      return h('div', { className: 'dsh-push-form', style: { borderBottom: 'none' } },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabInitTitle'))),
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabInitName')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: name,
            onChange: (e) => setName(e.target.value),
          })),
        h('label', { className: 'dsh-push-inline' },
          h(Switch, { checked: isPrivate, label: t('tabInitPrivate'), onChange: setPrivate }),
          h('span', { className: 'dsh-push-row-hint' }, t('tabInitPrivateHint'))),
        h('label', { className: 'dsh-push-inline' },
          h(Switch, { checked: createRemote, label: t('tabInitRemote'), onChange: setCreateRemote }),
          h('span', { className: 'dsh-push-row-hint' }, t('tabInitRemote'))),
        createRemote
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('tabInitRemoteName')),
            h('input', {
              className: 'dsh-push-input', type: 'text', value: remoteName,
              onChange: (e) => setRemoteName(e.target.value),
            }))
          : null,
        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            kind: 'primary',
            disabled: props.busy,
            onClick: () => {
              if (!name.trim()) return;
              props.onGo({
                name: name.trim(),
                private: isPrivate,
                remoteName: remoteName.trim() || 'origin',
                createRemote,
              });
            },
          }, t('tabInitSubmit')),
          h(Btn, { onClick: props.onRefresh }, t('refresh'))));
    }

