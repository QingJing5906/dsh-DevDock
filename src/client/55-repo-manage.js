    /* ───────── repo management dialog (CONTRACT §3c) ───────── */

    /** Compact byte label for `stats.sizeKb`. */
    function sizeLabel(sizeKb) {
      const kb = Number(sizeKb) || 0;
      if (kb >= 1024) return t('sizeMb', { n: (kb / 1024).toFixed(1) });
      return t('sizeKb', { n: kb });
    }

    /** `YYYY-MM-DD` for a timestamp, or the muted dash when it is missing. */
    function dayLabel(ts) {
      if (!ts) return t('manageNoValue');
      const stamp = new Date(ts).getTime();
      if (!Number.isFinite(stamp)) return t('manageNoValue');
      const date = new Date(stamp);
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return date.getFullYear() + '-' + month + '-' + day;
    }

    /** One `label → value` line of the overview/settings tables. */
    function KVRow(props) {
      return h('div', { className: 'dsh-push-kvrow' },
        h('span', null, props.label),
        h('span', { title: props.title || String(props.value || '') },
          props.children || String(props.value === undefined || props.value === null
            ? t('manageNoValue')
            : props.value)));
    }

    /** Inline tab row for the dialog (the settings page owns its own Segmented). */
    function TabRow(props) {
      return h('div', { className: 'dsh-push-manage-tabs', role: 'tablist' },
        (props.options || []).map((option) => h('button', {
          key: String(option.value),
          type: 'button',
          role: 'tab',
          'aria-selected': option.value === props.value ? 'true' : 'false',
          className: 'dsh-push-tabs-btn' + (option.value === props.value ? ' is-on' : ''),
          onClick: () => props.onChange(option.value),
        }, option.label)));
    }

    /** Skeleton rows while `/repos/manage` is in flight. */
    function ManageSkeleton() {
      return h('div', { className: 'dsh-push-skel', 'aria-hidden': 'true' },
        CONTRIB_SKELETON.map((row) => h('div', {
          key: row,
          className: 'dsh-push-skel-row',
          style: { width: row % 2 === 0 ? '100%' : '62%' },
        })));
    }

    /** Muted block for `warnings[]` — never an error colour, never an alert. */
    function WarnBlock(props) {
      const list = props.warnings || [];
      if (!Array.isArray(list) || list.length === 0) return null;
      return h('div', { className: 'dsh-push-warnbox' },
        h('div', null, props.title || t('manageWarnings')),
        list.map((line, index) => h('div', { key: index }, String(line))));
    }

    /**
     * The repository management dialog: one surface per AG-Grid of CONTRACT §3c
     * tabs (概览 / 分支 / 设置 / 发布 / 协作者 / Webhook), all fed by a single
     * `GET /repos/manage` read.
     *
     * Two invariants hold the whole component together:
     *
     *   1. `null` is DATA, not an error. `collaborators`, `webhooks` and
     *      `releases` come back `null` when the token cannot read them, and the
     *      matching sentence is in `warnings[]`; the tab then renders that
     *      sentence in muted text instead of an error.
     *   2. EVERY mutation re-reads `/repos/manage` and then asks the parent to
     *      refresh its own list (`onChanged`). Nothing is patched locally, so a
     *      dialog can never disagree with the list behind it.
     */
    function RepoManageModal(props) {
      const ctx = props.ctx;
      const repo = props.repo;
      const owner = (repo && repo.owner) || '';
      const name = (repo && repo.name) || '';
      const open = Boolean(props.open && repo);

      const [data, setData] = useState(null);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [tab, setTab] = useState('overview');
      const [busy, setBusy] = useState(false);
      const [notice, setNotice] = useState('');

      const [actionError, setActionError] = useState('');

      // §设置 draft
      const [draft, setDraft] = useState({
        description: '', homepage: '', isPrivate: false, archived: false, defaultBranch: '',
      });
      // §概览 topic editor
      const [topicInput, setTopicInput] = useState('');
      // §分支 inline state
      const [renameFor, setRenameFor] = useState('');
      const [renameValue, setRenameValue] = useState('');
      const [branchArm, setBranchArm] = useState('');
      // §设置 dangerous-zone confirmations
      const [dangerKind, setDangerKind] = useState('');
      const [dangerValue, setDangerValue] = useState('');
      const [dangerConfirm, setDangerConfirm] = useState('');
      // §发布 editor
      const [releaseDraft, setReleaseDraft] = useState(null);
      const [releaseArm, setReleaseArm] = useState('');

      // Asset upload state: one upload at a time is enough, and the notice is
      // the only feedback the user gets that a file actually landed.
      const [assetBusy, setAssetBusy] = useState(false);
      const [actionNotice, setActionNotice] = useState('');

      // §协作者 add row
      const [collabUser, setCollabUser] = useState('');
      const [collabPerm, setCollabPerm] = useState('push');
      const [collabArm, setCollabArm] = useState('');

      const aliveRef = useRef(true);
      const seededRef = useRef('');
      const reqRef = useRef(0);

      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      useEffect(() => {
        if (!notice) return undefined;
        const id = setTimeout(() => { if (aliveRef.current) setNotice(''); }, TOAST_MS);
        return () => clearTimeout(id);
      }, [notice]);

      const load = useCallback(async () => {
        if (!owner || !name) return;
        reqRef.current += 1;
        const ticket = reqRef.current;
        setLoading(true);
        setError('');
        try {
          const params = new URLSearchParams();
          params.set('owner', owner);
          params.set('name', name);
          const next = await api(ctx, API + '/repos/manage?' + params.toString());
          if (!aliveRef.current || ticket !== reqRef.current) return;
          setData(next || null);
        } catch (err) {
          if (!aliveRef.current || ticket !== reqRef.current) return;
          setData(null);
          setError(err.message);
        } finally {
          if (aliveRef.current && ticket === reqRef.current) setLoading(false);
        }
      }, [ctx, owner, name]);

      useEffect(() => {
        if (!open) return undefined;
        // Every newly-opened repository starts on the overview with a clean
        // editor: a stale draft from the previous dialog must never leak in.
        setTab('overview');
        setNotice('');
        setActionError('');
        setRenameFor('');
        setBranchArm('');
        setDangerKind('');
        setDangerValue('');
        setDangerConfirm('');
        setReleaseDraft(null);
        setReleaseArm('');
        setTopicInput('');
        setCollabUser('');
        setCollabArm('');
        seededRef.current = '';
        setData(null);
        load();
        return undefined;
      }, [open, owner, name, load]);

      // Seed the editable draft once per repository; a later refresh after an
      // unrelated mutation must not discard what is being typed.
      useEffect(() => {
        if (!data || !data.repo) return;
        const key = String(data.repo.fullName || (owner + '/' + name));
        if (seededRef.current === key) return;
        seededRef.current = key;
        setDraft({
          description: data.repo.description || '',
          homepage: data.repo.homepage !== undefined && data.repo.homepage !== null
            ? String(data.repo.homepage)
            : '',
          isPrivate: data.repo.private === true,
          archived: data.repo.archived === true,
          defaultBranch: data.repo.defaultBranch || '',
        });
      }, [data, owner, name]);

      /**
       * Run one mutation, then re-read and refresh the parent list.
       *
       * `detach` is for the two operations that change the repository's own
       * identity (rename, transfer): re-reading `/repos/manage` afterwards would
       * ask for the OLD `owner/name` and 404, so the dialog hands the result to
       * the parent (which re-lists) and closes itself instead. `close` alone
       * means "the repository is gone" and runs the caller's `onDeleted`.
       */
      const mutate = useCallback(async (path, body, options) => {
        const opts = options || {};
        setBusy(true);
        setActionError('');
        try {
          const result = await api(ctx, API + path, { method: 'POST', body });
          if (!aliveRef.current) return null;
          setNotice(opts.label ? t('tabDone', { label: opts.label }) : '');
          if (opts.close) {
            if (props.onDeleted) props.onDeleted();
            return result;
          }
          if (opts.detach) {
            if (props.onChanged) props.onChanged();
            if (props.onClose) props.onClose();
            return result;
          }
          await load();
          if (props.onChanged) props.onChanged();
          return result;
        } catch (err) {
          if (aliveRef.current) setActionError(err.message);
          return null;
        } finally {
          if (aliveRef.current) setBusy(false);
        }
      }, [ctx, load, props]);

      if (!open) return null;

      const stats = (data && data.stats) || null;
      const repoData = (data && data.repo) || null;
      const warnings = (data && Array.isArray(data.warnings)) ? data.warnings : [];
      const topics = (data && Array.isArray(data.topics)) ? data.topics : [];
      const branches = (data && Array.isArray(data.branches)) ? data.branches : null;
      const releases = (data && Array.isArray(data.releases)) ? data.releases : null;
      const collaborators = data && Array.isArray(data.collaborators) ? data.collaborators : null;
      const webhooks = data && Array.isArray(data.webhooks) ? data.webhooks : null;
      const can = (data && data.can) || { admin: false, push: false, delete: false };
      const defaultBranch = (repoData && repoData.defaultBranch) || draft.defaultBranch || '';

      const warningLines = warnings;

      /* ── mutations ── */

      const addTopic = async () => {
        const value = topicInput.trim().toLowerCase();
        if (!value) return;
        if (topics.indexOf(value) !== -1) { setTopicInput(''); return; }
        const next = topics.concat([value]);
        setTopicInput('');
        await mutate('/repos/update', { owner, name, topics: next }, { label: t('manageTopics') });
      };

      const removeTopic = async (topic) => {
        const next = topics.filter((row) => row !== topic);
        await mutate('/repos/update', { owner, name, topics: next }, { label: t('manageTopics') });
      };

      const saveSettings = async () => {
        const body = {
          owner,
          name,
          description: draft.description,
          homepage: draft.homepage,
          private: draft.isPrivate,
          archived: draft.archived,
        };
        if (draft.defaultBranch) body.defaultBranch = draft.defaultBranch;
        const result = await mutate('/repos/update', body, { label: t('saveSettings') });
        if (result && aliveRef.current) setNotice(t('manageSettingsSaved'));
      };

      const setDefaultBranch = async (branch) => {
        await mutate('/repos/update', { owner, name, defaultBranch: branch }, { label: t('branchSetDefault') });
      };

      const toggleProtect = async (branch) => {
        await mutate('/repos/branch/protect', {
          owner,
          name,
          branch: branch.name,
          protected: !branch.protected,
        }, { label: branch.protected ? t('branchUnprotect') : t('branchProtect') });
      };

      const applyRename = async (branch) => {
        const to = renameValue.trim();
        if (!to) { setActionError(t('branchNameRequired')); return; }
        const result = await mutate('/repos/branch/rename', {
          owner,
          name,
          from: branch.name,
          to,
        }, { label: t('branchRename') });
        if (result && aliveRef.current) {
          setRenameFor('');
          setRenameValue('');
        }
      };

      const deleteBranch = async (branch) => {
        if (branchArm !== branch.name) {
          setBranchArm(branch.name);
          return;
        }
        setBranchArm('');
        await mutate('/repos/branch/delete', {
          owner,
          name,
          branch: branch.name,
        }, { label: t('branchDelete') });
      };

      const runDanger = async () => {
        // The typed `owner/name` is the acknowledgement: it must equal the
        // CURRENT identity exactly, and `confirm: true` is what the host checks.
        const expected = owner + '/' + name;
        if (dangerValue.trim() !== expected) {
          setActionError(t('confirmNameMismatch', { name: expected }));
          return;
        }
        if (dangerKind === 'rename') {
          const newName = dangerConfirm.trim();
          if (!newName) {
            setActionError(t('fieldRequired'));
            return;
          }
          await mutate('/repos/rename', {
            owner, name, newName, confirm: true,
          }, { label: t('dangerRename'), detach: true });
          return;
        }
        if (dangerKind === 'transfer') {
          const newOwner = dangerConfirm.trim();
          if (!newOwner) {
            setActionError(t('fieldRequired'));
            return;
          }
          await mutate('/repos/transfer', {
            owner, name, newOwner, confirm: true,
          }, { label: t('dangerTransfer'), detach: true });
          return;
        }
        if (dangerKind === 'delete') {
          await mutate('/repos/delete', {
            owner,
            name,
            // The host's `/repos/delete` predates §3c's confirm convention, but
            // sending it is harmless and keeps the three dangerous actions
            // shaped the same way.
            confirm: true,
          }, { label: t('dangerDelete'), close: true });
        }
      };

      const saveRelease = async () => {
        if (!releaseDraft) return;
        if (releaseDraft.id) {
          await mutate('/repos/release/update', {
            owner,
            // `name` is the REPOSITORY name and `releaseName` is the release
            // title. They used to share the key `name`, and the duplicate
            // silently replaced the repo name, so every save 404ed.
            name,
            id: releaseDraft.id,
            releaseName: releaseDraft.name,
            body: releaseDraft.body,
            draft: releaseDraft.draft,
            prerelease: releaseDraft.prerelease,
          }, { label: t('releaseSave') });
          if (aliveRef.current) setReleaseDraft(null);
          return;
        }
        const tagName = String(releaseDraft.tagName || '').trim();
        if (!tagName) { setActionError(t('releaseTagRequired')); return; }
        const result = await mutate('/releases', {
          owner,
          repo: name,
          tagName,
          name: releaseDraft.name || undefined,
          body: releaseDraft.body || undefined,
          // Which commit the tag points at. Without this GitHub silently uses
          // the default branch tip, which is rarely what "release this version"
          // means — the user picks the branch/tag/sha here instead.
          target: String(releaseDraft.target || '').trim() || undefined,
          draft: releaseDraft.draft,
          prerelease: releaseDraft.prerelease,
        }, { label: t('releaseNew') });
        if (result && aliveRef.current) {
          setReleaseDraft(null);
          await load();
        }
      };

      /**
       * Attach one file to a release.
       *
       * The browser sends base64 because the plugin's transport is JSON; the
       * Host turns it back into bytes and posts them to GitHub's uploads host.
       * A release with no assets is the "I published something and nobody can
       * download it" case, which is why this exists at all.
       *
       * @param {string|number} releaseId
       * @param {File} file
       */
      const uploadAsset = async (releaseId, file) => {
        if (!file) return;
        if (file.size > 200 * 1024 * 1024) {
          setActionError(t('assetTooLarge'));
          return;
        }
        setAssetBusy(true);
        setActionError('');
        try {
          const buffer = await file.arrayBuffer();
          // Chunked base64 avoids blowing the argument limit on large files.
          let binary = '';
          const bytes = new Uint8Array(buffer);
          const CHUNK = 0x8000;
          for (let offset = 0; offset < bytes.length; offset += CHUNK) {
            binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + CHUNK));
          }
          await api(ctx, API + '/releases/asset', {
            method: 'POST',
            body: {
              owner,
              name,
              releaseId: String(releaseId),
              fileName: file.name,
              contentType: file.type || 'application/octet-stream',
              base64: btoa(binary),
            },
          });
          if (!aliveRef.current) return;
          setActionNotice(t('assetUploaded'));
          await load();
        } catch (error) {
          if (aliveRef.current) setActionError(error.message);
        } finally {
          if (aliveRef.current) setAssetBusy(false);
        }
      };

      /**
       * Remove one uploaded asset.
       *
       * A mis-uploaded file is the common mistake; deleting the whole
       * release to fix it would take every other asset with it.
       *
       * @param {string|number} releaseId
       * @param {string|number} assetId
       */
      const removeAsset = async (releaseId, assetId) => {
        setAssetBusy(true);
        setActionError('');
        try {
          await api(ctx, API + '/releases/asset/delete', {
            method: 'POST',
            body: { owner, name, releaseId: String(releaseId), assetId: String(assetId) },
          });
          if (!aliveRef.current) return;
          setActionNotice(t('assetDelete'));
          await load();
        } catch (error) {
          if (aliveRef.current) setActionError(error.message);
        } finally {
          if (aliveRef.current) setAssetBusy(false);
        }
      };

      const deleteRelease = async (release) => {
        if (releaseArm !== release.id) {
          setReleaseArm(release.id);
          return;
        }
        setReleaseArm('');
        await mutate('/repos/release/delete', {
          owner,
          name,
          id: release.id,
        }, { label: t('releaseDelete') });
      };

      const addCollaborator = async () => {
        const user = collabUser.trim();
        if (!user) return;
        const result = await mutate('/repos/collaborator/add', {
          owner,
          name,
          user,
          permission: collabPerm,
        }, { label: t('collaboratorsAdd') });
        if (result && aliveRef.current) setCollabUser('');
      };

      const removeCollaborator = async (row) => {
        if (collabArm !== row.login) {
          setCollabArm(row.login);
          return;
        }
        setCollabArm('');
        await mutate('/repos/collaborator/remove', {
          owner,
          name,
          user: row.login,
        }, { label: t('collaboratorsRemove') });
      };

      /* ── tab bodies ── */

      const tabs = [
        { value: 'overview', label: t('tabOverview') },
        { value: 'branches', label: t('tabBranches') },
        { value: 'settings', label: t('tabSettings') },
        { value: 'releases', label: t('tabReleases') },
        { value: 'collaborators', label: t('tabCollaborators') },
        { value: 'webhooks', label: t('tabWebhooks') },
      ];

      let body = null;

      if (loading && !data) {
        body = h(ManageSkeleton);
      } else if (error) {
        body = h('div', { className: 'dsh-push-error' }, error);
      } else if (!data) {
        body = h('div', { className: 'dsh-push-hint' }, t('manageLoading'));
      } else if (tab === 'overview') {
        body = h('div', { className: 'dsh-push-block' },
          data.stats
            ? h('div', { className: 'dsh-push-stats' },
              h('div', { className: 'dsh-push-stat' },
                h('span', { className: 'dsh-push-stat-k' }, t('statStars')),
                h('span', { className: 'dsh-push-stat-v' }, String(stats.stars || 0))),
              h('div', { className: 'dsh-push-stat' },
                h('span', { className: 'dsh-push-stat-k' }, t('statForks')),
                h('span', { className: 'dsh-push-stat-v' }, String(stats.forks || 0))),
              h('div', { className: 'dsh-push-stat' },
                h('span', { className: 'dsh-push-stat-k' }, t('statWatchers')),
                h('span', { className: 'dsh-push-stat-v' }, String(stats.watchers || 0))),
              h('div', { className: 'dsh-push-stat' },
                h('span', { className: 'dsh-push-stat-k' }, t('statIssues')),
                h('span', { className: 'dsh-push-stat-v' }, String(stats.openIssues || 0))),
              h('div', { className: 'dsh-push-stat' },
                h('span', { className: 'dsh-push-stat-k' }, t('statPRs')),
                h('span', { className: 'dsh-push-stat-v' }, String(stats.openPRs || 0))),
              h('div', { className: 'dsh-push-stat' },
                h('span', { className: 'dsh-push-stat-k' }, t('statSize')),
                h('span', { className: 'dsh-push-stat-v' }, sizeLabel(stats.sizeKb))))
            : null,

          h('div', { className: 'dsh-push-subhead' }, t('manageTopics')),
          h('div', { className: 'dsh-push-chips' },
            topics.length === 0
              ? h('span', { className: 'dsh-push-hint' }, t('manageTopicsEmpty'))
              : topics.map((topic) => h('span', { className: 'dsh-push-chip', key: topic },
                h('span', null, topic),
                h('button', {
                  type: 'button',
                  title: t('topicRemove'),
                  'aria-label': t('topicRemove'),
                  disabled: busy || undefined,
                  onClick: () => removeTopic(topic),
                }, h(Icon, { name: 'close', size: 9 }))))),
          h('div', { className: 'dsh-push-inline' },
            h('input', {
              className: 'dsh-push-input',
              type: 'text',
              value: topicInput,
              placeholder: t('topicPlaceholder'),
              spellCheck: false,
              style: { flex: '1 1 160px', width: 'auto' },
              onChange: (e) => setTopicInput(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') addTopic(); },
            }),
            h(Btn, { mini: true, disabled: busy || !topicInput.trim(), onClick: addTopic },
              t('topicAdd'))),

          h('div', { className: 'dsh-push-rows' },
            h(KVRow, { label: t('statLanguage'), value: stats ? (stats.language || t('manageNoValue')) : t('manageNoValue') }),
            h(KVRow, { label: t('statLicense'), value: stats ? (stats.license || t('manageNoValue')) : t('manageNoValue') }),
            h(KVRow, { label: t('statCreated'), value: dayLabel(stats && stats.createdAt) }),
            h(KVRow, { label: t('statUpdated'), value: dayLabel(stats && stats.updatedAt) }),
            h(KVRow, { label: t('statPushed'), value: dayLabel(stats && stats.pushedAt) }),
            h(KVRow, { label: t('fieldDefaultBranch'), value: defaultBranch || t('manageNoValue') })),

          h('div', { className: 'dsh-push-subhead' }, t('manageHomepage')),
          // `RemoteRepo` carries no `homepage` field (CONTRACT §2), and
          // `/repos/manage` returns the same shape, so the only homepage the
          // overview can show is the one OTHERS set: it is read from the
          // settings draft once the dialog has one typed in.
          draft.homepage
            ? h('a', {
              className: 'dsh-push-link',
              href: /^https?:\/\//i.test(draft.homepage) ? draft.homepage : 'https://' + draft.homepage,
              target: '_blank',
              rel: 'noreferrer',
            }, draft.homepage)
            : h('div', { className: 'dsh-push-hint' }, t('manageNoHomepage')),

          h(WarnBlock, { warnings: warningLines }));
      } else if (tab === 'branches') {
        body = h('div', { className: 'dsh-push-block' },
          branches === null
            ? h('div', { className: 'dsh-push-hint' }, t('fieldNullWarning'))
            : branches.length === 0
              ? h('div', { className: 'dsh-push-hint' }, t('manageBranchesEmpty'))
              : branches.map((branch) => {
                const isDefault = branch.name === defaultBranch;
                const arming = branchArm === branch.name;
                const renaming = renameFor === branch.name;
                return h('div', { className: 'dsh-push-branch', key: branch.name },
                  h('span', { className: 'dsh-push-branch-name' },
                    h(Icon, { name: 'branch', size: 11 }),
                    h('span', { className: 'dsh-push-mono', title: branch.sha || branch.name },
                      branch.name),
                    isDefault
                      ? h('span', { className: 'dsh-push-pill dsh-push-pill--active' },
                        t('branchDefault'))
                      : null,
                    branch.protected
                      ? h('span', { className: 'dsh-push-pill dsh-push-pill--ok' },
                        t('branchProtected'))
                      : null),
                  renaming
                    ? h('div', { className: 'dsh-push-branch-actions' },
                      h('input', {
                        className: 'dsh-push-input',
                        type: 'text',
                        value: renameValue,
                        autoFocus: true,
                        spellCheck: false,
                        style: { width: '120px' },
                        onChange: (e) => setRenameValue(e.target.value),
                        onKeyDown: (e) => {
                          if (e.key === 'Enter') applyRename(branch);
                          if (e.key === 'Escape') { setRenameFor(''); setRenameValue(''); }
                        },
                      }),
                      h(Btn, { mini: true, kind: 'primary', disabled: busy, onClick: () => applyRename(branch) },
                        t('branchRenameApply')),
                      h(Btn, { mini: true, onClick: () => { setRenameFor(''); setRenameValue(''); } },
                        t('cancel')))
                    : h('div', { className: 'dsh-push-branch-actions' },
                      isDefault
                        ? null
                        : h(Btn, {
                          mini: true,
                          disabled: busy || !can.admin,
                          title: can.admin ? t('branchSetDefault') : t('fieldNullWarning'),
                          onClick: () => setDefaultBranch(branch.name),
                        }, t('branchSetDefault')),
                      h(Btn, {
                        mini: true,
                        disabled: busy || !can.admin,
                        onClick: () => toggleProtect(branch),
                      }, branch.protected ? t('branchUnprotect') : t('branchProtect')),
                      h(Btn, {
                        mini: true,
                        disabled: busy,
                        onClick: () => {
                          setRenameFor(branch.name);
                          setRenameValue(branch.name);
                          setActionError('');
                        },
                      }, t('branchRename')),
                      h(Btn, {
                        mini: true,
                        kind: 'danger',
                        disabled: busy || isDefault,
                        title: isDefault ? t('branchDefaultProtected') : t('branchDelete'),
                        onClick: () => deleteBranch(branch),
                      }, arming ? t('branchDeleteConfirm') : t('branchDelete'))));
              }),
          branches && branches.length > 0 && branchArm
            ? h('div', { className: 'dsh-push-dangerbox' },
              h('div', { className: 'dsh-push-error' }, t('branchDeleteWarn')))
            : null,
          h(WarnBlock, { warnings: warningLines }));
      } else if (tab === 'settings') {
        const dangerReady = dangerValue.trim() === (owner + '/' + name);
        body = h('div', { className: 'dsh-push-block' },
          h('label', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('fieldDescription')),
            h('textarea', {
              className: 'dsh-push-textarea',
              value: draft.description,
              onChange: (e) => setDraft(Object.assign({}, draft, { description: e.target.value })),
            })),
          h('label', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('fieldHomepage')),
            h('input', {
              className: 'dsh-push-input',
              type: 'text',
              value: draft.homepage,
              spellCheck: false,
              onChange: (e) => setDraft(Object.assign({}, draft, { homepage: e.target.value })),
            })),
          h(Row, { title: t('fieldPrivate'), hint: t('fieldPrivateHint') },
            h(Switch, {
              checked: draft.isPrivate,
              label: t('fieldPrivate'),
              onChange: (next) => setDraft(Object.assign({}, draft, { isPrivate: next })),
            })),
          h(Row, { title: t('fieldArchived'), hint: t('fieldArchivedHint') },
            h(Switch, {
              checked: draft.archived,
              label: t('fieldArchived'),
              onChange: (next) => setDraft(Object.assign({}, draft, { archived: next })),
            })),
          h(Row, { title: t('fieldDefaultBranch') },
            h('select', {
              className: 'dsh-push-select',
              value: draft.defaultBranch,
              disabled: branches === null || undefined,
              onChange: (e) => setDraft(Object.assign({}, draft, { defaultBranch: e.target.value })),
            }, (branches || []).map((branch) => h('option', {
              key: branch.name,
              value: branch.name,
            }, branch.name)))),
          h('div', { className: 'dsh-push-inline' },
            h(Btn, { kind: 'primary', disabled: busy, onClick: saveSettings }, t('saveSettings'))),

          h('div', { className: 'dsh-push-subhead', style: { marginTop: '4px' } }, t('dangerZone')),
          h('div', { className: 'dsh-push-dangerzone' },
            h('div', { className: 'dsh-push-dangerrow' },
              h('div', { className: 'dsh-push-inline' },
                h('span', { className: 'dsh-push-danger-title' }, t('dangerRename')),
                h('span', { className: 'dsh-push-page-spacer' }),
                dangerKind === 'rename'
                  ? h(Btn, { mini: true, onClick: () => setDangerKind('') }, t('cancel'))
                  : h(Btn, {
                    mini: true,
                    disabled: busy || !can.admin,
                    onClick: () => {
                      setDangerKind('rename');
                      setDangerConfirm(name);
                      setDangerValue('');
                      setActionError('');
                    },
                  }, t('dangerRename'))),
              h('div', { className: 'dsh-push-row-hint' }, t('dangerRenameHint')),
              dangerKind === 'rename'
                ? h('div', { className: 'dsh-push-block' },
                  h('input', {
                    className: 'dsh-push-input',
                    type: 'text',
                    value: dangerConfirm,
                    spellCheck: false,
                    placeholder: t('dangerRenameField'),
                    onChange: (e) => setDangerConfirm(e.target.value),
                  }))
                : null),

            h('div', { className: 'dsh-push-dangerrow' },
              h('div', { className: 'dsh-push-inline' },
                h('span', { className: 'dsh-push-danger-title' }, t('dangerTransfer')),
                h('span', { className: 'dsh-push-page-spacer' }),
                dangerKind === 'transfer'
                  ? h(Btn, { mini: true, onClick: () => setDangerKind('') }, t('cancel'))
                  : h(Btn, {
                    mini: true,
                    disabled: busy || !can.admin,
                    onClick: () => {
                      setDangerKind('transfer');
                      setDangerConfirm('');
                      setDangerValue('');
                      setActionError('');
                    },
                  }, t('dangerTransfer'))),
              h('div', { className: 'dsh-push-row-hint' }, t('dangerTransferHint')),
              dangerKind === 'transfer'
                ? h('div', { className: 'dsh-push-block' },
                  h('input', {
                    className: 'dsh-push-input',
                    type: 'text',
                    value: dangerConfirm,
                    spellCheck: false,
                    placeholder: t('dangerTransferField'),
                    onChange: (e) => setDangerConfirm(e.target.value),
                  }))
                : null),

            h('div', { className: 'dsh-push-dangerrow' },
              h('div', { className: 'dsh-push-inline' },
                h('span', { className: 'dsh-push-danger-title' }, t('dangerDelete')),
                h('span', { className: 'dsh-push-page-spacer' }),
                dangerKind === 'delete'
                  ? h(Btn, { mini: true, onClick: () => setDangerKind('') }, t('cancel'))
                  : h(Btn, {
                    mini: true,
                    kind: 'danger',
                    disabled: busy || !can.delete,
                    onClick: () => {
                      setDangerKind('delete');
                      setDangerConfirm('');
                      setDangerValue('');
                      setActionError('');
                    },
                  }, t('dangerDelete'))),
              h('div', { className: 'dsh-push-row-hint' }, t('dangerDeleteHint'))),

            dangerKind
              ? h('div', { className: 'dsh-push-block' },
                h('span', { className: 'dsh-push-field-label' },
                  t('confirmTypeName', { name: owner + '/' + name })),
                h('div', { className: 'dsh-push-inline' },
                  h('input', {
                    className: 'dsh-push-input',
                    type: 'text',
                    value: dangerValue,
                    spellCheck: false,
                    autoComplete: 'off',
                    style: { flex: '1 1 180px', width: 'auto' },
                    placeholder: owner + '/' + name,
                    onChange: (e) => setDangerValue(e.target.value),
                  }),
                  h(Btn, {
                    kind: 'danger',
                    disabled: busy || !dangerReady,
                    onClick: runDanger,
                  }, dangerKind === 'delete'
                    ? t('dangerDelete')
                    : (dangerKind === 'rename' ? t('dangerRename') : t('dangerTransfer')))))
              : null),

          h(WarnBlock, { warnings: warningLines }));
      } else if (tab === 'releases') {
        body = h('div', { className: 'dsh-push-block' },
          h('div', { className: 'dsh-push-inline' },
            releaseDraft
              ? null
              : h(Btn, {
                mini: true,
                disabled: busy,
                onClick: () => {
                  setReleaseDraft({
                    id: '', tagName: '', name: '', body: '', draft: false, prerelease: false,
                  });
                  setActionError('');
                },
              }, t('releaseNew'))),

          releaseDraft
            ? h('div', { className: 'dsh-push-dangerbox' },
              releaseDraft.id
                ? null
                : h('div', { className: 'dsh-push-fieldpair' },
                  h('label', { className: 'dsh-push-field' },
                    h('span', { className: 'dsh-push-field-label' }, t('releaseTag')),
                    h('input', {
                      className: 'dsh-push-input',
                      type: 'text',
                      value: releaseDraft.tagName || '',
                      spellCheck: false,
                      placeholder: 'v1.2.0',
                      onChange: (e) => setReleaseDraft(Object.assign({}, releaseDraft, {
                        tagName: e.target.value,
                      })),
                    })),
                  h('label', { className: 'dsh-push-field' },
                    h('span', { className: 'dsh-push-field-label' }, t('releaseFrom')),
                    h('input', {
                      className: 'dsh-push-input',
                      type: 'text',
                      list: 'dsh-push-release-targets',
                      placeholder: t('releaseBranchPick'),
                      value: releaseDraft.target || '',
                      spellCheck: false,
                      onChange: (e) => setReleaseDraft(Object.assign({}, releaseDraft, {
                        target: e.target.value,
                      })),
                    }),
                    h('datalist', { id: 'dsh-push-release-targets' },
                      (data && Array.isArray(data.branches) ? data.branches : [])
                        .map((branch) => h('option', { key: branch.name, value: branch.name })),
                      (data && Array.isArray(data.releases) ? data.releases : [])
                        .map((release) => (release && release.tagName
                          ? h('option', { key: 'tag-' + release.tagName, value: release.tagName })
                          : null))),
                    h('span', { className: 'dsh-push-row-hint' }, t('releaseFromHint')))),
              h('label', { className: 'dsh-push-field' },
                h('span', { className: 'dsh-push-field-label' }, t('releaseName')),
                h('input', {
                  className: 'dsh-push-input',
                  type: 'text',
                  value: releaseDraft.name || '',
                  onChange: (e) => setReleaseDraft(Object.assign({}, releaseDraft, {
                    name: e.target.value,
                  })),
                })),
              h('label', { className: 'dsh-push-field' },
                h('span', { className: 'dsh-push-field-label' }, t('releaseBody')),
                h('textarea', {
                  className: 'dsh-push-textarea',
                  value: releaseDraft.body || '',
                  onChange: (e) => setReleaseDraft(Object.assign({}, releaseDraft, {
                    body: e.target.value,
                  })),
                })),
              h('div', { className: 'dsh-push-inline' },
                h('label', { className: 'dsh-push-inline' },
                  h(Switch, {
                    checked: releaseDraft.draft === true,
                    label: t('releaseDraft'),
                    onChange: (next) => setReleaseDraft(Object.assign({}, releaseDraft, { draft: next })),
                  }),
                  h('span', { className: 'dsh-push-row-hint' }, t('releaseDraft'))),
                h('label', { className: 'dsh-push-inline' },
                  h(Switch, {
                    checked: releaseDraft.prerelease === true,
                    label: t('releasePrerelease'),
                    onChange: (next) => setReleaseDraft(Object.assign({}, releaseDraft, {
                      prerelease: next,
                    })),
                  }),
                  h('span', { className: 'dsh-push-row-hint' }, t('releasePrerelease')))),
              h('div', { className: 'dsh-push-inline' },
                h(Btn, { kind: 'primary', disabled: busy, onClick: saveRelease },
                  releaseDraft.id ? t('releaseSave') : t('releaseCreate')),
                h(Btn, { onClick: () => setReleaseDraft(null) }, t('cancel'))))
            : null,

          releases === null
            ? h('div', { className: 'dsh-push-hint' }, t('fieldNullWarning'))
            : releases.length === 0
              ? h('div', { className: 'dsh-push-hint' }, t('releaseEmpty'))
              : releases.map((release) => {
                const arming = releaseArm === release.id;
                return h('div', { className: 'dsh-push-release', key: release.id },
                  h('div', { className: 'dsh-push-release-main' },
                    h('span', { className: 'dsh-push-release-tag dsh-push-mono' },
                      release.tagName || release.name || release.id),
                    h('span', { className: 'dsh-push-release-meta' },
                      release.name ? h('span', null, release.name) : null,
                      release.draft
                        ? h('span', { className: 'dsh-push-pill' }, t('releaseDraftBadge'))
                        : null,
                      release.prerelease
                        ? h('span', { className: 'dsh-push-pill dsh-push-pill--warn' },
                          t('releasePreBadge'))
                        : null,
                      release.createdAt
                        ? h('span', null, t('releaseCreatedAt') + ' ' + relativeTime(release.createdAt))
                        : null)),
                  h('div', { className: 'dsh-push-release-actions' },
                    release.htmlUrl
                      ? h('a', {
                        className: 'dsh-push-btn dsh-push-btn--mini',
                        href: release.htmlUrl,
                        target: '_blank',
                        rel: 'noreferrer',
                      }, h(Icon, { name: 'external', size: 11 }))
                      : null,
                    h(Btn, {
                      mini: true,
                      disabled: busy,
                      onClick: () => {
                        setReleaseDraft({
                          id: release.id,
                          tagName: release.tagName,
                          name: release.name || '',
                          body: '',
                          draft: release.draft === true,
                          prerelease: release.prerelease === true,
                        });
                        setActionError('');
                      },
                    }, t('releaseEdit')),
                    h(Btn, {
                      mini: true,
                      kind: 'danger',
                      disabled: busy,
                      onClick: () => deleteRelease(release),
                    }, arming ? t('releaseDeleteConfirm') : t('releaseDelete'))),

                  /* Assets belong to THIS release: a published release with no
                     downloadable file is the reason this section exists. The
                     label wraps a hidden file input so the whole strip is the
                     click target. */
                  h('div', { className: 'dsh-push-release-assets' },
                    h('label', { className: 'dsh-push-assetdrop' },
                      h(Icon, { name: 'plus', size: 11 }),
                      h('span', null, assetBusy ? t('assetUploading') : t('assetDrop')),
                      h('input', {
                        type: 'file',
                        style: { display: 'none' },
                        disabled: assetBusy,
                        onChange: (event) => {
                          const picked = event.target.files && event.target.files[0];
                          // Clear the input so picking the SAME file twice still
                          // fires a change event.
                          event.target.value = '';
                          if (picked) uploadAsset(release.id, picked);
                        },
                      })),
                    h('span', { className: 'dsh-push-row-hint' }, t('assetHint')),

                    /* What is already attached. Without this an upload was a
                       one-way door: no list, no way to remove a mistake. */
                    Array.isArray(release.assets) && release.assets.length > 0
                      ? h('div', { className: 'dsh-push-assetlist' },
                        release.assets.map((asset) => h('div', {
                          key: asset.id,
                          className: 'dsh-push-assetrow',
                        },
                          h('span', { className: 'dsh-push-rv-filename' }, asset.name),
                          h('span', { className: 'dsh-push-rv-muted' },
                            t('assetSizeKb', { n: Math.max(1, Math.round((asset.size || 0) / 1024)) })),
                          asset.downloadUrl
                            ? h('a', {
                              className: 'dsh-push-btn dsh-push-btn--mini',
                              href: asset.downloadUrl,
                              target: '_blank',
                              rel: 'noreferrer',
                            }, h(Icon, { name: 'external', size: 10 }))
                            : null,
                          h(Btn, {
                            mini: true,
                            kind: 'danger',
                            disabled: busy || assetBusy,
                            onClick: () => removeAsset(release.id, asset.id),
                          }, t('assetDelete')))))
                      : null));
              }),

          h(WarnBlock, { warnings: warningLines }));
      } else if (tab === 'collaborators') {
        body = h('div', { className: 'dsh-push-block' },
          collaborators === null
            ? h('div', { className: 'dsh-push-hint' }, t('fieldNullWarning'))
            : collaborators.length === 0
              ? h('div', { className: 'dsh-push-hint' }, t('collaboratorsEmpty'))
              : h('div', { className: 'dsh-push-rows' }, collaborators.map((row) => h('div', {
                className: 'dsh-push-branch',
                key: row.login,
              },
                h('span', { className: 'dsh-push-branch-name' },
                  h(Avatar, { url: row.avatarUrl, login: row.login, size: 18 }),
                  h('span', { className: 'dsh-push-mono' }, row.login),
                  h('span', { className: 'dsh-push-hint' }, row.role || '')),
                h('div', { className: 'dsh-push-branch-actions' },
                  h(Btn, {
                    mini: true,
                    kind: collabArm === row.login ? 'danger' : null,
                    disabled: busy || !can.admin,
                    onClick: () => removeCollaborator(row),
                  }, collabArm === row.login
                    ? t('collaboratorsRemoveConfirm')
                    : t('collaboratorsRemove')))))),

          can.admin
            ? h('div', { className: 'dsh-push-inline' },
              h('input', {
                className: 'dsh-push-input',
                type: 'text',
                value: collabUser,
                spellCheck: false,
                placeholder: t('collaboratorsUser'),
                style: { flex: '1 1 160px', width: 'auto' },
                onChange: (e) => setCollabUser(e.target.value),
              }),
              h('select', {
                className: 'dsh-push-select',
                value: collabPerm,
                'aria-label': t('collaboratorsPermission'),
                onChange: (e) => setCollabPerm(e.target.value),
              },
                h('option', { value: 'pull' }, t('collaboratorsRoleRead')),
                h('option', { value: 'push' }, t('collaboratorsRoleWrite')),
                h('option', { value: 'admin' }, t('collaboratorsRoleAdmin'))),
              h(Btn, {
                mini: true,
                disabled: busy || !collabUser.trim(),
                onClick: addCollaborator,
              }, t('collaboratorsAdd')))
            : null,

          h(WarnBlock, { warnings: warningLines }));
      } else {
        body = h('div', { className: 'dsh-push-block' },
          webhooks === null
            ? h('div', { className: 'dsh-push-hint' }, t('fieldNullWarning'))
            : webhooks.length === 0
              ? h('div', { className: 'dsh-push-hint' }, t('webhooksEmpty'))
              : h('div', { className: 'dsh-push-rows' }, webhooks.map((hook) => h('div', {
                className: 'dsh-push-kvrow',
                key: hook.id,
                title: hook.url,
              },
                h('span', { className: 'dsh-push-mono' }, hook.url || hook.id),
                h('span', {
                  className: 'dsh-push-pill' + (hook.active ? ' dsh-push-pill--ok' : ''),
                }, hook.active ? t('webhookActive') : t('webhookInactive')),
                h('span', { className: 'dsh-push-hint' },
                  t('webhookEvents', { n: (hook.events || []).length }))))),
          h(WarnBlock, { warnings: warningLines }));
      }

      const headPill = repoData && repoData.private
        ? h('span', { className: 'dsh-push-pill' }, t('repoPrivateBadge'))
        : h('span', { className: 'dsh-push-pill' }, t('repoPublic'));

      const subhead = h('span', { className: 'dsh-push-modal-subhead' },
        h('span', { className: 'dsh-push-manage-title' },
          h('span', { className: 'dsh-push-manage-name' }, owner + '/' + name),
          headPill),
        repoData && repoData.description
          ? h('span', { className: 'dsh-push-manage-desc', title: repoData.description },
            repoData.description)
          : null);
      return h(Modal, {
        open,
        wide: true,
        onClose: props.onClose,
        title: t('manageTitle'),
        subhead,
        tabs: h(TabRow, { value: tab, options: tabs, onChange: setTab }),
        footer: [
          h('div', { className: 'dsh-push-modal-status', key: 'status' },
            /* Feedback for asset upload/delete. It was being set and never shown,
           so a successful upload looked like nothing had happened. */
        actionNotice ? h('div', { className: 'dsh-push-hint dsh-push-notice' }, actionNotice) : null,
        actionError ? h('div', { className: 'dsh-push-error' }, actionError) : null,
            notice ? h('div', { className: 'dsh-push-ok' }, notice) : null,
            busy ? h('div', { className: 'dsh-push-hint' }, t('busy')) : null),
          h(Btn, { key: 'refresh', disabled: busy, onClick: load }, t('manageRefresh')),
          h(Btn, { key: 'close', onClick: props.onClose }, t('close')),
        ],
      },
        h('div', { className: 'dsh-push-rows', style: { gap: '8px' } }, body));
    }

