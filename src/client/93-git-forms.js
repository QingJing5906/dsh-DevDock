    /* ─────────────────── C. Git toolbar form panels ─────────────────────── */

    /**
     * 关联远端 — `POST /local/remote`, fed by `GET /local/remotes`.
     *
     * The audit's #1 gap: a clone with no remote had no way back from inside the
     * tab. This covers both directions in one form — pick a GitHub repository
     * (the same RepoPicker the push form uses), which fills the URL field, or
     * paste any https/ssh URL by hand. `name` defaults to `origin` and the
     * host's setRemote is an upsert, so the same form also serves 更换远端.
     */
    function RemoteForm(props) {
      const status = props.status || {};
      const ctx = props.ctx;
      const remotes = Array.isArray(props.remotes) ? props.remotes : [];
      const githubRemote = status.githubRemote || null;

      const [name, setName] = useState(props.initialName || 'origin');
      const [url, setUrl] = useState(props.initialUrl || '');
      const [pick, setPick] = useState(null);
      const [error, setError] = useState('');

      const applyPick = (next) => {
        setPick(next);
        // A GitHub selection IS the URL: the host parses it back into owner/repo.
        if (next && next.target) {
          setUrl('https://github.com/' + next.target.owner + '/' + next.target.repo + '.git');
          setError('');
        }
      };

      const submit = () => {
        const trimmedName = name.trim();
        const trimmedUrl = url.trim();
        if (!trimmedName) { setError(t('remoteNameRequired')); return; }
        if (!trimmedUrl) { setError(t('remoteUrlRequired')); return; }
        setError('');
        props.onRun({ name: trimmedName, url: trimmedUrl });
      };

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('remotePickGithub')),
          h(RepoPicker, {
            ctx,
            remotes,
            value: pick,
            disabled: props.busy,
            onChange: applyPick,
          }),
          h('span', { className: 'dsh-push-hint' }, t('remotePickGithubHint'))),

        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('remoteManual')),
          h('input', {
            className: 'dsh-push-input',
            type: 'text',
            value: url,
            spellCheck: false,
            placeholder: t('remoteUrlPlaceholder'),
            disabled: Boolean(props.busy),
            onChange: (e) => setUrl(e.target.value),
          })),

        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('remoteName')),
          h('input', {
            className: 'dsh-push-input',
            type: 'text',
            value: name,
            spellCheck: false,
            disabled: Boolean(props.busy),
            onChange: (e) => setName(e.target.value),
          })),

        error ? h('div', { className: 'dsh-push-error' }, error) : null,

        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            kind: 'primary',
            disabled: Boolean(props.busy),
            onClick: submit,
          }, t('remoteSaveAction')),
          h(Btn, { disabled: Boolean(props.busy), onClick: props.onCancel }, t('cancel'))),

        /* The live remote list: the visible answer to "what is linked now?". */
        remotes.length > 0
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('remoteListTitle')),
            h('div', { className: 'dsh-push-files' }, remotes.map((row) => h('div', {
              className: 'dsh-push-filepick',
              key: row.name,
              title: row.url,
            },
              h(Icon, { name: 'branch', size: 11 }),
              h('span', { style: { flex: '0 0 auto' } }, row.name),
              h('span', { className: 'dsh-push-hint', style: { flex: '1 1 auto' } }, row.url || ''),
              githubRemote && githubRemote.name === row.name
                ? h('span', { className: 'dsh-push-pill dsh-push-pill--active' },
                  githubRemote.owner + '/' + githubRemote.repo)
                : null))))
          : null);
    }

    function CommitForm(props) {
      const status = props.status || {};
      const files = status.files || [];
      const [message, setMessage] = useState('');
      const submit = (alsoPush) => {
        if (!message.trim()) { props.onProblem(t('tabMessageRequired')); return; }
        // No file list means nothing is unstaged to choose between: the commit
        // is "stage everything" (`all`), which is also the contract default.
        if (files.length > 0 && props.pickedPaths.length === 0) {
          props.onProblem(t('tabPickAtLeastOne'));
          return;
        }
        const all = files.length === 0 || props.pickedPaths.length === files.length;
        const body = all
          ? { message: message.trim(), all: true }
          : { message: message.trim(), all: false, files: props.pickedPaths };
        props.onSubmit(body, alsoPush);
      };

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabCommitMessage')),
          h('textarea', {
            className: 'dsh-push-textarea',
            placeholder: t('tabCommitMessagePlaceholder'),
            value: message,
            onChange: (e) => setMessage(e.target.value),
          })),
        files.length > 0
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('tabIncludeFiles')),
            h('div', { className: 'dsh-push-files' }, files.map((file) => h('label', {
              className: 'dsh-push-filepick',
              key: file.path,
              title: file.path,
            },
              h('input', {
                type: 'checkbox',
                className: 'dsh-push-checkbox',
                checked: props.isPicked(file.path),
                onChange: () => props.onTogglePick(file.path),
              }),
              h('span', null, file.path)))))
          : null,
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', disabled: props.busy, onClick: () => submit(true) }, t('tabCommitAndPush')),
          h(Btn, { disabled: props.busy, onClick: () => submit(false) }, t('tabCommitOnly'))));
    }

    /**
     * Push form: destination (§3b picker + per-branch memory) + branch + force.
     *
     * The remembered target is NOT a separate control — it is what the picker
     * starts on. `remember: true` is sent on every push so the host refreshes
     * the memory for this branch, and the muted "上次推送到 …" line is re-read
     * from `/push/targets` afterwards (a push that failed must not update it).
     */
/* ══════════════════ pre-push review (CONTRACT §3d) ══════════════════ */

/** Severity to the CSS class that colours its chip. */
const SEVERITY_TONE = {
  blocker: 'dsh-push-sev--blocker',
  high: 'dsh-push-sev--high',
  medium: 'dsh-push-sev--medium',
  low: 'dsh-push-sev--low',
  info: 'dsh-push-sev--info',
};

/** Severity to its localized label key. */
const SEVERITY_LABEL = {
  blocker: 'rvSeverityBlocker',
  high: 'rvSeverityHigh',
  medium: 'rvSeverityMedium',
  low: 'rvSeverityLow',
  info: 'rvSeverityInfo',
};
/** One labelled control row inside the review dialogs. */
/* ═══════════════ repository cards + language bar ═══════════════ */

/* GitHub linguist colours — the ones users already recognise from GitHub. */
const LANG_COLOR_MAP = [
  ['JavaScript', '#F1E05A'],
  ['TypeScript', '#3178C6'],
  ['Python', '#3572A5'],
  ['HTML', '#E34C26'],
  ['CSS', '#563D7C'],
  ['SCSS', '#C6538C'],
  ['Sass', '#A53B70'],
  ['Less', '#1D365D'],
  ['Vue', '#41B883'],
  ['Svelte', '#FF3E00'],
  ['Astro', '#FF5A03'],
  ['Java', '#B07219'],
  ['Kotlin', '#A97BFF'],
  ['Swift', '#F05138'],
  ['Objective-C', '#438EFF'],
  ['C', '#555555'],
  ['C++', '#F34B7D'],
  ['C#', '#178600'],
  ['F#', '#B845FC'],
  ['Go', '#00ADD8'],
  ['Rust', '#DEA584'],
  ['Ruby', '#701516'],
  ['PHP', '#4F5D95'],
  ['Dart', '#00B4AB'],
  ['Scala', '#C22D40'],
  ['Haskell', '#5E5086'],
  ['Elixir', '#6E4A7E'],
  ['Erlang', '#B83998'],
  ['Clojure', '#DB5855'],
  ['Groovy', '#4298B8'],
  ['Lua', '#000080'],
  ['Perl', '#0298C3'],
  ['R', '#198CE7'],
  ['Julia', '#A270BA'],
  ['MATLAB', '#E16737'],
  ['Shell', '#89E051'],
  ['PowerShell', '#012456'],
  ['Batchfile', '#C1F12E'],
  ['Assembly', '#6E4C13'],
  ['Zig', '#EC915C'],
  ['Nim', '#FFC200'],
  ['OCaml', '#3BE133'],
  ['Solidity', '#AA6746'],
  ['GDScript', '#355570'],
  ['Vim Script', '#199F4B'],
  ['Emacs Lisp', '#C065DB'],
  ['Makefile', '#427819'],
  ['Dockerfile', '#384D54'],
  ['CMake', '#DA3434'],
  ['Nix', '#7E7EFF'],
  ['Jupyter Notebook', '#DA5B0B'],
  ['Markdown', '#083FA1'],
  ['MDX', '#FCB32C'],
  ['TeX', '#3D6117'],
  ['JSON', '#292929'],
  ['YAML', '#CB171E'],
  ['TOML', '#9C4221'],
  ['SQL', '#E38C00'],
  ['GraphQL', '#E10098'],
  ['Protocol Buffer', '#B7D8EC'],
  ['Thrift', '#D12127'],
  ['HCL', '#844FBA'],
  ['V', '#4F87C4'],
  ['Crystal', '#000100'],
  ['D', '#BA595E'],
  ['Racket', '#3C5CAA'],
  ['Scheme', '#1E4AEC'],
  ['Prolog', '#74283C'],
  ['Fortran', '#4D41B1'],
  ['COBOL', '#A8B9CC'],
  ['Pascal', '#E3F171'],
  ['Ada', '#02F88C'],
  ['Verilog', '#B2B7F8'],
  ['VHDL', '#ADB2CB'],
  ['WebAssembly', '#04133B'],
  ['GLSL', '#5686A5'],
  ['ShaderLab', '#222C37'],
];

const LANG_COLORS = new Map(LANG_COLOR_MAP);

/** GitHub's own colours for the languages linguist renders without a marker. */
const LANG_ALIASES = new Map([
  ['js', 'JavaScript'],
  ['ts', 'TypeScript'],
  ['py', 'Python'],
  ['sh', 'Shell'],
  ['bash', 'Shell'],
  ['zsh', 'Shell'],
  ['ps1', 'PowerShell'],
  ['c++', 'C++'],
  ['cpp', 'C++'],
  ['c#', 'C#'],
  ['cs', 'C#'],
  ['objc', 'Objective-C'],
  ['yml', 'YAML'],
  ['md', 'Markdown'],
  ['htm', 'HTML'],
  ['golang', 'Go'],
  ['rs', 'Rust'],
  ['rb', 'Ruby'],
  ['kt', 'Kotlin'],
]);

/**
 * The brand colour of a language, as GitHub shows it.
 *
 * Lookup is BY NAME. An unknown language gets a stable fallback derived from its
 * name (so the same language keeps the same colour across repos), never a
 * position-based one, which is what made every first segment black.
 *
 * @param {string} name language name as GitHub reports it.
 * @returns {string} a CSS colour.
 */
function langColor(name) {
  const raw = String(name ?? '').trim();
  if (raw === '') return FALLBACK_COLORS[0];
  const direct = LANG_COLORS.get(raw);
  if (direct) return direct;
  const alias = LANG_ALIASES.get(raw.toLowerCase());
  if (alias && LANG_COLORS.get(alias)) return LANG_COLORS.get(alias);
  // Case-insensitive match, so "javascript" still lands on JavaScript.
  const lower = raw.toLowerCase();
  for (const [key, value] of LANG_COLOR_MAP) {
    if (key.toLowerCase() === lower) return value;
  }
  // Stable per-name fallback with its own hue: an eight-colour palette made
  // two different unknown languages share a colour inside one bar.
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  const hue = hash % 360;
  return `hsl(${hue} 62% 52%)`;
}

/**
 * The proportion bar pinned to a card's bottom edge.
 *
 * Rendered as one flex row of percentage-sized segments rather than an SVG: it
 * reflows with the card, needs no measurement, and each segment can carry its
 * own tooltip. Languages beyond the sixth are folded into one muted "其他"
 * segment so a repo with many languages does not turn into confetti.
 */
function LanguageBar(props) {
  const items = Array.isArray(props.items) ? props.items : [];
  if (items.length === 0) {
    return h('div', { className: 'dsh-push-langbar dsh-push-langbar--empty' });
  }
  const head = items.slice(0, 6);
  const rest = items.slice(6);
  const restPercent = rest.reduce((sum, item) => sum + (Number(item.percent) || 0), 0);

  return h('div', {
    className: 'dsh-push-langbar',
    title: items.map((item) => `${item.name} ${item.percent}%`).join('\n'),
  },
    head.map((item, index) => h('span', {
      key: item.name,
      className: 'dsh-push-langseg',
      // The language's OWN colour. A literal hex is correct here: these are
      // identity colours (like an avatar), not theme colours, and they must
      // match what GitHub shows for the same language.
      style: {
        width: String(Math.max(0.5, Number(item.percent) || 0)) + '%',
        background: langColor(item.name),
      },
      title: `${item.name} ${item.percent}%`,
    })),
    rest.length > 0
      ? h('span', {
        className: 'dsh-push-langseg dsh-push-langseg--rest',
        // The folded tail is intentionally neutral: it is not a language.
        style: { width: String(Math.max(0.5, restPercent)) + '%', background: 'var(--dsw-alias-border-l2)' },
        title: rest.map((item) => `${item.name} ${item.percent}%`).join('\n'),
      })
      : null);
}

/** The legend under/next to a bar: at most three names, then "+N". */
function LanguageLegend(props) {
  const items = Array.isArray(props.items) ? props.items : [];
  if (items.length === 0) return null;
  const head = items.slice(0, 3);
  return h('div', { className: 'dsh-push-langlegend' },
    head.map((item, index) => h('span', { key: item.name, className: 'dsh-push-langlegend-item' },
      h('span', {
        className: 'dsh-push-langdot',
        style: { background: langColor(item.name) },
      }),
      h('span', null, item.name + ' ' + item.percent + '%'))),
    items.length > 3
      ? h('span', { className: 'dsh-push-langlegend-item dsh-push-rv-muted' },
        '+' + (items.length - 3))
      : null);
}

/**
 * A compact list/card view switch with a size option.
 *
 * `mode` is 'list' | 'card'; `size` is 'small' | 'large' and only applies to
 * cards, so it is hidden in list mode rather than shown disabled — a control
 * that does nothing is worse than no control.
 */
function ViewSwitch(props) {
  return h('div', { className: 'dsh-push-viewswitch' },
    h(Segmented, {
      value: props.mode,
      onChange: props.onMode,
      options: [
        { value: 'list', label: t('viewList') },
        { value: 'card', label: t('viewCard') },
      ],
    }),
    props.mode === 'card'
      ? h(Segmented, {
        value: props.size,
        onChange: props.onSize,
        options: [
          { value: 'small', label: t('viewSizeSmall') },
          { value: 'large', label: t('viewSizeLarge') },
        ],
      })
      : null);
}

/**
 * One repository card.
 *
 * The card exists to show, without expanding anything, what the list view
 * hides: the description, the default branch, the language mix, and the two
 * jump actions. Every card is the same height (a fixed min-height plus a
 * two-line description clamp) so a grid of them stays aligned — ragged cards
 * are the fastest way to make this look unfinished.
 */
/* ══════════ view preferences + language cache ══════════ */

/**
 * Remember the list/card choice per surface.
 *
 * Stored on the client (localStorage) rather than the Host: this is a display
 * preference of THIS browser, not plugin state, and it must not cost a round
 * trip or leak between machines. Every access is guarded because a sandboxed or
 * private-mode document can throw on storage access.
 *
 * @param {string} key surface key, e.g. 'section' or 'page'.
 * @param {string} fallback value to use when nothing is stored.
 * @returns {string}
 */
function readViewPref(key, fallback) {
  try {
    const raw = window.localStorage.getItem('dsh-push.view.' + key);
    return typeof raw === 'string' && raw !== '' ? raw : fallback;
  } catch (error) {
    return fallback;
  }
}

/** Store one view preference; failures are ignored by design. */
function writeViewPref(key, value) {
  try {
    window.localStorage.setItem('dsh-push.view.' + key, String(value));
  } catch (error) {
    /* storage may be unavailable; the in-memory state still works */
  }
}

/**
 * Language breakdown cache, keyed by owner/name.
 *
 * The list payload carries only the PRIMARY language, but a card needs the
 * proportions, which is a separate request per repository. Caching keeps
 * re-render from re-fetching, and an in-flight map keeps two cards (or a
 * card and the modal) from asking twice for the same repo.
 */
const languageCache = new Map();
const languagePending = new Map();

/**
 * Read the cached language breakdown for a repo.
 * @param {object} repo
 * @returns {object[]}
 */
function languageOf(repo) {
  if (!repo || !repo.fullName) return [];
  return languageCache.get(repo.fullName) || [];
}

/**
 * Fill the language cache for the repos currently on screen.
 *
 * Failures are swallowed ON PURPOSE: a repository whose languages cannot be
 * read still belongs in the list, and its card simply renders without the bar.
 * Requesting only the visible slice keeps a 50-repo page from firing 50 calls.
 *
 * @param {object} ctx client context.
 * @param {object[]} repos
 * @returns {Promise<void>}
 */
async function prefetchLanguages(ctx, repos) {
  const targets = (repos || []).filter((repo) => repo && repo.fullName
    && !languageCache.has(repo.fullName) && !languagePending.has(repo.fullName));
  await Promise.all(targets.map(async (repo) => {
    const key = repo.fullName;
    const pending = (async () => {
      try {
        const data = await api(ctx, API + '/repos/languages?owner='
          + encodeURIComponent(repo.owner) + '&name=' + encodeURIComponent(repo.name));
        languageCache.set(key, (data && data.items) || []);
      } catch (error) {
        // Remember the failure as "no data" so a broken token does not retry
        // on every render.
        languageCache.set(key, []);
      } finally {
        languagePending.delete(key);
      }
    })();
    languagePending.set(key, pending);
  }));
  await Promise.all([...languagePending.values()]);
}

/**
 * Star / fork / issue counts, icon then number, on one horizontal line.
 *
 * One component for both surfaces: the list and the card must not drift
 * into showing different numbers or different shapes for the same repo.
 *
 * @param {{repo: object, size?: number, className?: string}} props
 */
function RepoMetrics(props) {
  const repo = props.repo ?? {};
  const size = props.size ?? 11;
  return h('span', { className: props.className || 'dsh-push-repocard-stats' },
    h('span', { className: 'dsh-push-metric', title: t('statStars') },
      h(Icon, { name: 'star', size }),
      h('span', { className: 'dsh-push-metric-n' }, String(repo.stars || 0))),
    h('span', { className: 'dsh-push-metric', title: t('statForks') },
      h(Icon, { name: 'fork', size }),
      h('span', { className: 'dsh-push-metric-n' }, String(repo.forks || 0))),
    h('span', { className: 'dsh-push-metric', title: t('statIssues') },
      h(Icon, { name: 'issue', size }),
      h('span', { className: 'dsh-push-metric-n' }, String(repo.openIssues || 0))));
}

function RepoCard(props) {
  const repo = props.repo;
  const large = props.size === 'large';
  return h('div', {
    className: 'dsh-push-repocard' + (large ? ' dsh-push-repocard--large' : ''),
    // The whole card is the click target; the name button and the external
    // link stop propagation so they keep their own meaning.
    role: 'button',
    tabIndex: 0,
    onClick: () => props.onOpen(repo),
    onKeyDown: (event) => {
      if (event && (event.key === 'Enter' || event.key === ' ')) {
        if (event.preventDefault) event.preventDefault();
        props.onOpen(repo);
      }
    },
  },
    h('div', { className: 'dsh-push-repocard-body' },
      h('div', { className: 'dsh-push-repocard-head' },
        h('button', {
          type: 'button',
          className: 'dsh-push-repocard-name',
          title: repo.fullName,
          onClick: (event) => {
            if (event && event.stopPropagation) event.stopPropagation();
            props.onOpen(repo);
          },
        }, repo.fullName),
        repo.private
          ? h('span', { className: 'dsh-push-pill' }, t('repoPrivateBadge'))
          : h('span', { className: 'dsh-push-pill' }, t('repoPublicBadge'))),

      /* Branch + updated time: a fixed header line, above the scroller. */
      h('div', { className: 'dsh-push-repocard-meta' },
        h('span', { className: 'dsh-push-repocard-branch' },
          h(Icon, { name: 'branch', size: 11 }),
          h('span', null, repo.defaultBranch || '—')),
        h('span', { className: 'dsh-push-rv-muted' }, relativeTime(repo.updatedAt))),

      /* The description is its own scroll region: a long one must neither
         stretch the card nor push the metrics out of line. */
      h('div', { className: 'dsh-push-repocard-descscroll' },
        h('div', { className: 'dsh-push-repocard-desc' },
          repo.description || t('repoNoDescription'))),

      /* Counts sit OUTSIDE the scroller, so they stay on a straight line
         across every card regardless of how long a description is. */
      h(RepoMetrics, { repo, size: large ? 12 : 11 }),

      large
        ? h(LanguageLegend, { items: props.languages })
        : null),

    h('div', { className: 'dsh-push-repocard-actions' },
      h(Btn, {
        mini: true,
        onClick: (event) => {
          if (event && event.stopPropagation) event.stopPropagation();
          props.onManage(repo);
        },
      }, t('manageOpen')),
      h('a', {
        className: 'dsh-push-btn dsh-push-btn--mini',
        href: repo.htmlUrl,
        target: '_blank',
        rel: 'noreferrer',
        onClick: (event) => { if (event && event.stopPropagation) event.stopPropagation(); },
      }, h(Icon, { name: 'external', size: 11 }), t('repoOpen'))),

    /* The bar is pinned to the bottom edge, inside the card's own border. */
    h(LanguageBar, { items: props.languages }));
}
    function PushForm(props) {
      const ctx = props.ctx;
      const status = props.status || {};
      const statusRemotes = status.remotes || [];

      const [targets, setTargets] = useState(null);
      const [selection, setSelection] = useState(null);
      const [branch, setBranch] = useState(status.branch || '');
      const [force, setForce] = useState(false);
      const [targetsError, setTargetsError] = useState('');
      const [seeded, setSeeded] = useState(false);
      // Which VERSION leaves the repository: the current branch (default), a
      // specific commit, or a specific tag. The commit field is free text so
      // any sha can be typed, not only the sixty the graph happened to load.
      const [versionSource, setVersionSource] = useState(
        props.initialSource && props.initialSource.kind ? props.initialSource.kind : 'branch',
      );
      const [commitSource, setCommitSource] = useState(
        props.initialSource && props.initialSource.kind === 'commit'
          ? props.initialSource.value || ''
          : '',
      );
      const [tagSource, setTagSource] = useState(
        props.initialSource && props.initialSource.kind === 'tag'
          ? props.initialSource.value || ''
          : '',
      );

      const aliveRef = useRef(true);

      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      const loadTargets = useCallback(async () => {
        if (!props.cwd) return;
        try {
          const data = await api(ctx, API + '/push/targets?path=' + encodeURIComponent(props.cwd));
          if (!aliveRef.current) return;
          setTargets(data || null);
          setTargetsError('');
        } catch (err) {
          if (!aliveRef.current) return;
          setTargetsError(err.message);
        }
      }, [ctx, props.cwd]);

      useEffect(() => { loadTargets(); }, [loadTargets]);

      // Seed the destination ONCE from the branch memory. A later refresh (after
      // a successful push) must not override a selection the user has since
      // changed — the memory line alone is allowed to update.
      useEffect(() => {
        if (seeded || !targets) return;
        const memory = targets.memory;
        if (!memory || !memory.owner || !memory.repo) {
          setSeeded(true);
          return;
        }
        setSeeded(true);
        if (memory.remote) setSelection({ remote: memory.remote });
        else setSelection({ target: { owner: memory.owner, repo: memory.repo } });
      }, [targets, seeded]);

      // The branch memory is per local branch: following the status keeps the
      // form in step when the user checks out another branch while it is open.
      useEffect(() => {
        if (typeof status.branch === 'string' && status.branch) setBranch(status.branch);
      }, [status.branch]);

      const remotes = (targets && Array.isArray(targets.remotes) && targets.remotes.length > 0)
        ? targets.remotes
        : statusRemotes.map((row) => ({
          name: row.name,
          url: row.url,
          owner: null,
          repo: null,
        }));

      const memory = targets ? targets.memory : null;
      const memoryName = memory && memory.owner && memory.repo
        ? memory.owner + '/' + memory.repo
        : '';

      /* ── 版本来源: which VERSION leaves the repository ──
       *
       * git accepts a branch, a tag or a commit as the SOURCE of a refspec, but
       * only a branch can lean on the remote's configured merge ref. A sha or a
       * tag therefore needs the destination branch spelled out — `git push
       * origin <sha>` is refused outright — which is why 目标分支 turns
       * required the moment this is not 当前分支. */
      const fixedSource = versionSource === 'commit'
        ? commitSource.trim()
        : (versionSource === 'tag' ? tagSource.trim() : '');
      const needsTarget = versionSource !== 'branch';
      const targetBranch = branch.trim();
      const versionReady = !needsTarget || (fixedSource !== '' && targetBranch !== '');
      const destinationLabel = selection && selection.remote
        ? selection.remote
        : (remotes[0] && remotes[0].name ? remotes[0].name : 'origin');
      const sourceLabel = needsTarget
        ? fixedSource
        : (targetBranch || (status.branch || ''));
      const commitRows = Array.isArray(props.commits) ? props.commits : [];
      const tagList = Array.isArray(status.tags) ? status.tags : [];

      const submit = async () => {
        if (!versionReady) {
          props.onProblem(needsTarget && !fixedSource
            ? t('pushSourceRequired')
            : t('pushTargetBranchRequired'));
          return;
        }
        const body = {
          force,
          tags: false,
          // §3b: the host writes the memory only after a successful push.
          remember: true,
        };
        if (targetBranch) body.branch = targetBranch;
        // `source` is OMITTED for 当前分支: the host then pushes the branch
        // itself, exactly as it always has. Naming it would turn the historical
        // implicit refspec into an explicit src:dst.
        if (needsTarget) body.source = fixedSource;
        if (selection && selection.target) body.target = selection.target;
        else if (selection && selection.remote) body.remote = selection.remote;
        else if (remotes.length > 0) body.remote = remotes[0].name;

        const data = await props.onRun(body);
        if (data) await loadTargets();
      };

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('pickerTarget')),
          h(RepoPicker, {
            ctx,
            remotes,
            value: selection,
            disabled: props.busy,
            onChange: setSelection,
          }),
          memory && memoryName
            ? h('span', { className: 'dsh-push-memory', title: memory.at || '' },
              t('pickerMemory', { name: memoryName })
              + (memory.at ? ' · ' + relativeTime(memory.at) : ''),
              h(Btn, {
                mini: true,
                disabled: props.busy,
                title: t('pushForgetMemoryHint'),
                onClick: (event) => {
                  if (event && event.stopPropagation) event.stopPropagation();
                  if (props.onForgetMemory) props.onForgetMemory();
                },
              }, t('pushForgetMemory')))
            : null,
          targetsError
            ? h('span', { className: 'dsh-push-error' }, targetsError)
            : (!selection ? h('span', { className: 'dsh-push-memory' }, t('pickerNoTarget')) : null)),

        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('pushVersionSource')),
          h(Segmented, {
            value: versionSource,
            options: [
              { value: 'branch', label: t('pushVersionBranch') },
              { value: 'commit', label: t('pushVersionCommit') },
              { value: 'tag', label: t('pushVersionTag') },
            ],
            onChange: (next) => {
              setVersionSource(next);
              if (next === 'commit' && !commitSource && commitRows.length > 0) {
                setCommitSource(commitRows[0].sha);
              }
            },
          })),

        versionSource === 'commit'
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('pushCommitSearch')),
            h('input', {
              className: 'dsh-push-input', type: 'text', value: commitSource,
              spellCheck: false, disabled: Boolean(props.busy),
              placeholder: t('pushCommitSearch'),
              onChange: (e) => setCommitSource(e.target.value),
            }),
            h('div', { className: 'dsh-push-suggest' },
              commitRows.length === 0
                ? h('div', { className: 'dsh-push-hint', style: { padding: '4px 8px' } },
                  t('pushCommitEmpty'))
                : commitRows.slice(0, 30).map((commit) => h('button', {
                  key: commit.sha,
                  type: 'button',
                  className: 'dsh-push-picker-row'
                    + (commit.sha === commitSource.trim() ? ' is-active' : ''),
                  title: commit.subject,
                  disabled: Boolean(props.busy),
                  onClick: () => setCommitSource(commit.sha),
                },
                  h('span', { className: 'dsh-push-mono dsh-push-hint' }, commit.shortSha || ''),
                  h('span', { className: 'dsh-push-picker-row-name' }, commit.subject || ''),
                  commit.refs && commit.refs.length > 0
                    ? h('span', { className: 'dsh-push-pill' }, commit.refs[0])
                    : null))))
          : null,

        versionSource === 'tag'
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('pushTagPick')),
            h('select', {
              className: 'dsh-push-select', value: tagSource,
              disabled: Boolean(props.busy) || undefined,
              onChange: (e) => setTagSource(e.target.value),
            },
              h('option', { value: '' }, t('pushTagPick')),
              tagList.map((tag) => h('option', { key: tag, value: tag }, tag))))
          : null,

        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' },
            t('tabBranchName') + (needsTarget ? ' *' : '')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: branch,
            disabled: Boolean(props.busy),
            onChange: (e) => setBranch(e.target.value),
          })),
        needsTarget && !targetBranch
          ? h('div', { className: 'dsh-push-warn' }, t('pushTargetBranchRequired'))
          : null,

        h('label', { className: 'dsh-push-inline' },
          h('input', {
            type: 'checkbox', className: 'dsh-push-checkbox',
            checked: force, onChange: (e) => setForce(e.target.checked),
          }),
          h('span', { className: 'dsh-push-warn' }, t('tabForce'))),
        force ? h('div', { className: 'dsh-push-warn' }, t('tabForceWarn')) : null,
        /* Review is independent of pushing: you can check a change without
           sending it anywhere. It sits beside 推送 because that is the moment
           the user is about to leave the machine.

           审查已独立成插件：按钮只在能力在场时渲染，缺席时给灰色入口。
           对话框本体由 WorkspaceTab 统一持有（它还要处理 agent 发起的请求），
           所以这里只负责触发，不自己再开一个对话框——否则会同时出现两个。 */
        props.reviewAvailable
          ? h('div', { className: 'dsh-push-inline' },
            h(Btn, {
              disabled: props.busy,
              title: props.reviewBlocked ? t('rvBlockedBadge') : undefined,
              onClick: () => { if (props.onReview) props.onReview(); },
            }, h(Icon, { name: 'check', size: 12 }), t('rvAgentReview')),
            props.reviewBlocked
              ? h('span', { className: 'dsh-push-rv-badge' }, t('rvBlockedBadge'))
              : null)
          : h(FeatureMissing, {
            label: t('rvAgentReview'),
            hint: t('reviewNeedPlugin'),
            packageName: 'dsh-devdock-review',
          }),

        /* The refspec preview: the one place to see exactly what will move. */
        h('div', { className: 'dsh-push-refline' },
          h('span', null, t('pushRefspec')),
          h('span', { className: 'dsh-push-mono' },
            targetBranch
              ? t('pushRefspecHint', {
                source: sourceLabel || 'HEAD',
                remote: destinationLabel,
                branch: targetBranch,
              })
              : t('pushRefspecNoBranch', {
                source: sourceLabel || 'HEAD',
                remote: destinationLabel,
              }))),

        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            kind: force ? 'danger' : 'primary',
            disabled: Boolean(props.busy) || !versionReady,
            title: versionReady ? undefined
              : (needsTarget && !fixedSource
                ? t('pushSourceRequired')
                : t('pushTargetBranchRequired')),
            onClick: submit,
          }, t('tabPush'))));
    }

    function PullForm(props) {
      const status = props.status || {};
      const remotes = status.remotes || [];
      const [remote, setRemote] = useState((remotes[0] && remotes[0].name) || 'origin');
      const [rebase, setRebase] = useState(false);

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabRemote')),
          h('select', {
            className: 'dsh-push-select', value: remote,
            onChange: (e) => setRemote(e.target.value),
          }, (remotes.length > 0 ? remotes : [{ name: 'origin' }]).map((r) => h('option', {
            key: r.name, value: r.name,
          }, r.name)))),
        h('label', { className: 'dsh-push-inline' },
          h(Switch, { checked: rebase, label: t('tabRebase'), onChange: setRebase }),
          h('span', { className: 'dsh-push-row-hint' }, t('tabRebase'))),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', disabled: props.busy, onClick: () => props.onRun({ remote, rebase }) }, t('tabPull'))));
    }

    function FetchForm(props) {
      const status = props.status || {};
      const remotes = status.remotes || [];
      const [remote, setRemote] = useState((remotes[0] && remotes[0].name) || 'origin');
      const [prune, setPrune] = useState(false);

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabRemote')),
          h('select', {
            className: 'dsh-push-select', value: remote,
            onChange: (e) => setRemote(e.target.value),
          }, (remotes.length > 0 ? remotes : [{ name: 'origin' }]).map((r) => h('option', {
            key: r.name, value: r.name,
          }, r.name)))),
        h('label', { className: 'dsh-push-inline' },
          h(Switch, { checked: prune, label: t('tabPrune'), onChange: setPrune }),
          h('span', { className: 'dsh-push-row-hint' }, t('tabPrune'))),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', disabled: props.busy, onClick: () => props.onRun({ remote, prune }) }, t('tabFetch'))));
    }

    function ResetForm(props) {
      const [mode, setMode] = useState('mixed');
      const [ref, setRef] = useState(props.initialRef || 'HEAD');
      const [confirmText, setConfirmText] = useState('');
      const hard = mode === 'hard';
      const blocked = hard && confirmText.trim() !== t('tabConfirmWord');

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabResetMode')),
          h('select', {
            className: 'dsh-push-select', value: mode,
            onChange: (e) => setMode(e.target.value),
          },
            h('option', { value: 'soft' }, t('tabModeSoft')),
            h('option', { value: 'mixed' }, t('tabModeMixed')),
            h('option', { value: 'hard' }, t('tabModeHard')))),
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabTargetRef')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: ref,
            onChange: (e) => setRef(e.target.value),
          })),
        hard ? h('div', { className: 'dsh-push-warn' }, t('tabHardWarn')) : null,
        hard
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('tabConfirmWord')),
            h('input', {
              className: 'dsh-push-input', type: 'text', value: confirmText,
              placeholder: t('tabConfirmWord'),
              onChange: (e) => setConfirmText(e.target.value),
            }))
          : null,
        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            kind: 'danger',
            disabled: props.busy || blocked,
            onClick: () => props.onRun({ ref: ref.trim() || 'HEAD', mode }),
          }, t('tabReset'))));
    }

    function BranchForm(props) {
      const status = props.status || {};
      const branches = status.branches || [];
      const [name, setName] = useState('');
      const [from, setFrom] = useState('');
      const [checkout, setCheckout] = useState(true);
      // Two-step delete: the first click arms, the second deletes. `forceArm`
      // is a THIRD step offered only after git refused the safe delete ("not
      // fully merged"), so a forced delete can never be reached by a double
      // click on one button.
      const [deleteArm, setDeleteArm] = useState('');
      const [forceArm, setForceArm] = useState('');

      const armDelete = (branch) => {
        setForceArm('');
        setDeleteArm(deleteArm === branch ? '' : branch);
      };

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabNewBranch')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: name,
            placeholder: t('tabBranchName'),
            onChange: (e) => setName(e.target.value),
          })),
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabFrom')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: from,
            placeholder: status.branch || 'HEAD',
            onChange: (e) => setFrom(e.target.value),
          })),
        h('label', { className: 'dsh-push-inline' },
          h(Switch, { checked: checkout, label: t('tabCheckout'), onChange: setCheckout }),
          h('span', { className: 'dsh-push-row-hint' }, t('tabCheckout'))),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            kind: 'primary',
            disabled: props.busy || !name.trim(),
            onClick: () => props.onRun({
              name: name.trim(),
              from: from.trim() || undefined,
              checkout,
            }),
          }, t('tabNewBranch'))),
        branches.length > 0
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('tabBranchList')),
            h('div', { className: 'dsh-push-files' },
              branches.map((branch) => {
                const armed = deleteArm === branch;
                const forceArmed = forceArm === branch;
                return h('div', { className: 'dsh-push-branchrow', key: branch },
                  h('div', { className: 'dsh-push-filepick' },
                    h(Icon, { name: 'branch', size: 12 }),
                    h('span', { style: { flex: '1 1 auto' }, title: branch }, branch),
                    branch === status.branch
                      ? h('span', { className: 'dsh-push-pill dsh-push-pill--active' }, t('current'))
                      : h('div', { className: 'dsh-push-inline' },
                        h(Btn, {
                          mini: true,
                          disabled: props.busy,
                          onClick: () => props.onCheckout(branch),
                        }, t('tabCheckout')),
                        h(Btn, {
                          mini: true,
                          kind: 'danger',
                          disabled: props.busy,
                          onClick: () => armDelete(branch),
                        }, armed ? t('branchDeleteConfirmAction') : t('branchDeleteAction')))),
                  armed
                    ? h('div', { className: 'dsh-push-branchrow-extra' },
                      h('div', { className: 'dsh-push-hint' }, t('branchDeleteWarn')),
                      h('div', { className: 'dsh-push-inline' },
                        h(Btn, {
                          mini: true,
                          kind: 'danger',
                          disabled: props.busy,
                          onClick: async () => {
                            const ok = await props.onDelete(branch, false);
                            // Only a REFUSAL keeps the block open, with the
                            // forced retry offered. Success closes it (the
                            // refreshed status no longer lists the branch).
                            if (ok) { setDeleteArm(''); setForceArm(''); }
                            else setForceArm(branch);
                          },
                        }, t('branchDeleteConfirmAction')),
                        h(Btn, { mini: true, onClick: () => armDelete(branch) }, t('cancel'))),
                      forceArmed
                        ? h('div', { className: 'dsh-push-branchrow-extra' },
                          h('div', { className: 'dsh-push-warn' }, t('branchDeleteNotMerged')),
                          h('div', { className: 'dsh-push-inline' },
                            h(Btn, {
                              mini: true,
                              kind: 'danger',
                              disabled: props.busy,
                              onClick: async () => {
                                const ok = await props.onDelete(branch, true);
                                if (ok) { setDeleteArm(''); setForceArm(''); }
                              },
                            }, t('branchDeleteForceConfirm'))))
                        : null)
                    : null);
              })))
          : null);
    }

    function TagForm(props) {
      const status = props.status || {};
      const [name, setName] = useState('');
      const [ref, setRef] = useState(props.initialRef || 'HEAD');
      const [push, setPush] = useState(false);

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabTagName')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: name,
            onChange: (e) => setName(e.target.value),
          })),
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('tabTagRef')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: ref,
            onChange: (e) => setRef(e.target.value),
          })),
        h('label', { className: 'dsh-push-inline' },
          h(Switch, { checked: push, label: t('tabPushTag'), onChange: setPush }),
          h('span', { className: 'dsh-push-row-hint' }, t('tabPushTag'))),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            kind: 'primary',
            disabled: props.busy || !name.trim(),
            onClick: () => props.onRun({ name: name.trim(), ref: ref.trim() || 'HEAD', push }),
          }, t('tabTag'))),
        (status.tags || []).length > 0
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('tabTagList')),
            h('div', { className: 'dsh-push-chips' }, (status.tags || []).slice(0, 24).map((tag) => h('span', {
              className: 'dsh-push-pill', key: tag, title: tag,
            }, tag))))
          : null);
    }

    /**
     * 暂存 — `POST /local/stash` plus 恢复 (`POST /local/stash/pop`).
     *
     * Deletion has NO host route, so the list deliberately offers only 恢复: a
     * menu entry that cannot work is exactly the "cannot do X" gap this change
     * exists to close.
     */
    function StashForm(props) {
      const status = props.status || {};
      const stashes = Array.isArray(status.stashes) ? status.stashes : [];
      const [message, setMessage] = useState('');
      const [includeUntracked, setIncludeUntracked] = useState(true);

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('stashTitle')),
          h('span', { className: 'dsh-push-hint' }, t('stashHint'))),
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('stashMessage')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: message,
            disabled: Boolean(props.busy),
            onChange: (e) => setMessage(e.target.value),
          })),
        h('label', { className: 'dsh-push-inline' },
          h(Switch, {
            checked: includeUntracked,
            label: t('stashIncludeUntracked'),
            onChange: setIncludeUntracked,
          }),
          h('span', { className: 'dsh-push-row-hint' }, t('stashIncludeUntracked'))),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            kind: 'primary',
            disabled: Boolean(props.busy),
            onClick: () => props.onCreate({
              message: message.trim() || undefined,
              includeUntracked,
            }),
          }, t('stashCreate'))),

        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('stashList')),
          stashes.length === 0
            ? h('span', { className: 'dsh-push-hint' }, t('stashEmpty'))
            : h('div', { className: 'dsh-push-files' }, stashes.map((entry) => h('div', {
              className: 'dsh-push-filepick',
              key: String(entry.index),
              title: entry.message || '',
            },
              h('span', { className: 'dsh-push-pill' }, 'stash@{' + entry.index + '}'),
              h('span', { style: { flex: '1 1 auto' } }, entry.message || ''),
              h(Btn, {
                mini: true,
                disabled: Boolean(props.busy),
                title: t('stashPopHint'),
                onClick: () => props.onPop(entry.index),
              }, t('stashPop')))))));
    }

    /**
     * 合并 — `POST /local/merge`.
     *
     * The ref is a free-text field fed by two selects (branches, tags), so both
     * the common pick and an arbitrary sha work. A merge that stops on conflicts
     * arrives as a thrown GIT_FAILED carrying git's own output; the caller keeps
     * that output visible and this component names the state in Chinese on top
     * of it instead of leaving the user to read `<<<<<<<`.
     */
    function MergeForm(props) {
      const status = props.status || {};
      const branches = Array.isArray(status.branches)
        ? status.branches.filter((branch) => branch !== status.branch)
        : [];
      const tags = Array.isArray(status.tags) ? status.tags : [];
      const [ref, setRef] = useState('');
      const [picked, setPicked] = useState('');

      const choose = (value) => {
        setPicked(value);
        if (value) setRef(value);
      };

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('mergeTitle')),
          h('span', { className: 'dsh-push-hint' }, t('mergeHint'))),
        branches.length > 0
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('tabBranchList')),
            h('select', {
              className: 'dsh-push-select',
              value: branches.indexOf(picked) !== -1 ? picked : '',
              disabled: Boolean(props.busy) || undefined,
              onChange: (e) => choose(e.target.value),
            },
              h('option', { value: '' }, t('mergeRef')),
              branches.map((branch) => h('option', { key: branch, value: branch }, branch))))
          : null,
        tags.length > 0
          ? h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' }, t('tabTagList')),
            h('select', {
              className: 'dsh-push-select',
              value: tags.indexOf(picked) !== -1 ? picked : '',
              disabled: Boolean(props.busy) || undefined,
              onChange: (e) => choose(e.target.value),
            },
              h('option', { value: '' }, t('tabTag')),
              tags.map((tag) => h('option', { key: tag, value: tag }, tag))))
          : null,
        h('div', { className: 'dsh-push-field' },
          h('span', { className: 'dsh-push-field-label' }, t('mergeRef')),
          h('input', {
            className: 'dsh-push-input', type: 'text', value: ref,
            spellCheck: false, disabled: Boolean(props.busy),
            placeholder: t('mergeRef'),
            onChange: (e) => setRef(e.target.value),
          })),
        props.conflict ? h('div', { className: 'dsh-push-warn' }, t('mergeConflicts')) : null,
        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            kind: 'primary',
            disabled: Boolean(props.busy) || !ref.trim(),
            onClick: () => props.onRun({ ref: ref.trim() }),
          }, t('mergeRun'))));
    }

    /**
     * 清空工作区 — `POST /local/discard-all`, gated behind typing 确认.
     *
     * The host refuses without `confirm: true`, so the typed word is the only
     * gate that matters; `confirm: true` travels beside it and the button stays
     * disabled until the word matches exactly. This is 更多操作's danger area, so
     * it wears the danger-zone treatment rather than looking like a normal form.
     */
    function DiscardAllForm(props) {
      const [word, setWord] = useState('');
      const expected = t('tabConfirmWord');
      const ready = word.trim() === expected;

      return h('div', { className: 'dsh-push-form' },
        h('div', { className: 'dsh-push-subhead', style: { marginTop: '2px' } },
          t('moreDangerZone')),
        h('div', { className: 'dsh-push-dangerzone' },
          h('div', { className: 'dsh-push-dangerrow' },
            h('span', { className: 'dsh-push-danger-title' }, t('discardAllTitle')),
            h('div', { className: 'dsh-push-hint' }, t('discardAllHint'))),
          h('div', { className: 'dsh-push-field' },
            h('span', { className: 'dsh-push-field-label' },
              t('discardAllTypeWord', { word: expected })),
            h('input', {
              className: 'dsh-push-input', type: 'text', value: word,
              spellCheck: false, autoComplete: 'off',
              disabled: Boolean(props.busy),
              placeholder: expected,
              onChange: (e) => setWord(e.target.value),
            })),
          h('div', { className: 'dsh-push-inline' },
            h(Btn, {
              kind: 'danger',
              disabled: Boolean(props.busy) || !ready,
              title: ready ? undefined : t('discardAllConfirm'),
              onClick: () => props.onRun(),
            }, t('discardAllArm')),
            h(Btn, { disabled: Boolean(props.busy), onClick: props.onCancel }, t('cancel')))));
    }

