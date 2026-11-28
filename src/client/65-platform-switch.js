    /* ───────────── B1. sidebar.panellist icon ───────────────────────────── */

    /* ───────────── 平台（DevDock 套件的模块切换） ───────────── */

/**
 * 套件里可切换的模块。
 *
 * 入口数量是固定的：设置页一个、左侧栏一个、工作区标签页一个。加平台只
 * 增加这里的条目，不增加界面入口——这是「不占空间」的实现方式。
 */
const PLATFORMS = [
  { id: 'github', label: 'GitHub' },
  { id: 'npm', label: 'npm' },
  { id: 'cloudflare', label: 'Cloudflare' },
];

/** 每个入口各自记住自己的平台：在设置页切到 npm 不该影响工作区标签页。 */
function readPlatform(surface) {
  const raw = readViewPref('platform.' + surface, 'github');
  return PLATFORMS.some((platform) => platform.id === raw) ? raw : 'github';
}

function writePlatform(surface, id) {
  writeViewPref('platform.' + surface, id);
}


/**
 * npm 标记：官方品牌图标（红底圆角 + 白色 n）。
 *
 * 与 GithubMark / CloudflareMark 同一规则：可辨识、能缩到 14px 仍清楚。
 * PNG 已内嵌成 data URI，自包含、无外部依赖；红底白 n 在深浅主题下都成立。
 */
const NPM_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAQAAAAEACAYAAABccqhmAAAEHElEQVR4nO3cW0ojUQBF0UQckmKc/4cRnZNNd6P4yKOMiUXdvda3CYVwdm5VIOvVBTxt7l4u8b5Qdrt9XJ/7Pc/yhgYPywzCj97A8GHZITjphYYPY4TgWy8wfBgrBFdT/9D4YRm+s9VJATB+WJapmz0aAOOHZZqy3YMBMH5YtmMb3hsA44cxHNryzgAYP4xl36a/BMD4YUy7tj35a0BgPB8C4NMfxvZ5404AEPYWAJ/+0PB+604AEPYvAD79oeV1804AECYAECYAELZ2/w9dTgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQJgAQdr0a2M3Ddu5LYADP95vVqJwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIEwAIOx67gvgv+f7TepfcfOwnfsScAKANrcAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAECYAELZ+2ty9zH0RwDycACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACBMACDs6nb7uJ77IoDf93f7TgAQJgAQJgBQD4DnANDyunknAAh7C4BTADS837oTAIR9CIBTAIzt88adACDsSwCcAmBMu7a98wQgAjCWfZveewsgAjCGQ1s++AxABGDZjm346ENAEYBlmrLdSd8CiAAsy9TNTv4aUARgGb6z1ZN+DORpc/dyyuuAyznlQ/pHvwYkBDC/n5zOz/JzYEIAv+8ct+UX+T1AQYDV2V3iOdwf+quD+kvYR1cAAAAASUVORK5CYII=';

function NpmMark(props) {
  const px = (props && props.size) || 16;
  return h('img', {
    src: NPM_PNG,
    width: px,
    height: px,
    alt: 'npm',
    style: { display: 'block', flex: 'none', objectFit: 'contain' },
  });
}

/**
 * Cloudflare 标记：内嵌的官方图标 PNG（32×32 RGBA）。
 *
 * 与 GithubMark / NpmMark 同一规则：可辨识、随主题可读、无外部依赖。
 */
const CLOUDFLARE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAABHNCSVQICAgIfAhkiAAAA65JREFUWIXtlV1oHFUUx3/3zuzsZ5pmm2xSU20qRKUSjQSsRakx1CJKxJZWRalVUCFWREGK2jcfAvqgWKw+iMlLhQoitvRF0TZECgWL2IdCS7UByZdpPjbJ7szsfNzrwyZmbbJLAvXjYX8w3JkL95z/Pf9zGKhSpcp/jPgHzut/SUB34tXO0Vt2dMTqY0oaUzOuffCUNWJPnh1bi4i1ChCwNTL0QXRPSzzXQxBuIWKm0VqitUuoRjHig+KVxLvw0wSgbqQAAXfW6d7wMCm3B0/H8BDaKwkUByIo4tbVH4bSL+98P/4jDASVghqrz39/jT4ydxTTewlbW3kH4YfgU/IEYBQQkjB9a8btWp+SZ769ODZeKaqsfONdSehMAfKL5ya70P4ebC3zhfKHXCDIA/mg+fWd6gh0RisJKGNBS0x/lHwH030YpcXIfPxsc1x1UbDb826lcEskAdIivDBS+0z7exe+okw/mMu37krqT9zPCXJ7sTFQ0Gzk7sWFSje/Hh+IFLS4ewNPQuzcfZ1PyHMDx68BDsUp0SsJEP3P+m3gP4KNUXLbNY+rBFBwJW9c1acf6iPh3Iza/ce1KdWf6T5xnKJbelkPDI/l1uGoZLDKUpfDiKOxjNnD54PTmLKDebeVXPaBhrrgMz24uw8SG2GpAhLuaZrvdV5MWuJRPFtWqra1sAqWSrP4LiwggiaK/fOvsbe2NLg+EZHA9gQeENgGiXCfHuxKiB2nnhew1brUKx6/PW1/jKPqKSB9F+EtZhNCx4yIMqJSI+RiNoVQIRoFOkSrEE1xlSrAktP5fLw/9fbFT2sbGzdmv97ejx+04XhRQmUiQ4t1SffyJX1A9O1v3fbCtuAEjmoM80Vj/oa0RgdmGr5BmF5oGr7vGV4+0IW8HbhzBeXaPu7EbOiOZT1nciawh7K/Z0cnpoeAcYqNJoFNvYe6H2ytr9/cHJ9r6WjK7rNqdYraDWeEPnrbl7iFveE8ciXbo4Ah0KJc3XXJnkQTkyGe1SfeuPwaEPNPPtZjNlhvkp9N42lBCLgIksBNTYHJuppuvIIwoguzq0uC/2XDwtf1s6BL9jSgEPhKkiwcqInWfzj3fdshYnI/OcdE6WIUA0gAEUB4pgn2OJG1/ULLIii2tTCcg0/fkWJ9bTtuOIxpAPGl7kVpTANq6ubMY8Ny18ljIcOrGDshRFmhBYA5yGQgdPC++y0xnTGzT52/osTo1C/Lzm1ujOlNme1eqaM3kpWMrFKlyv+TPwEkF4Sv0tp2CgAAAABJRU5ErkJggg==';

function CloudflareMark(props) {
  const px = (props && props.size) || 16;
  return h('img', {
    src: CLOUDFLARE_PNG,
    width: px,
    height: px,
    alt: 'Cloudflare',
    style: { display: 'block', flex: 'none', objectFit: 'contain' },
  });
}

/**
 * 套件标记：一个托盘 + 三格内容。
 *
 * 三个入口（设置 / 左侧栏 / 工作区标签页）都用它，因为这三个入口代表的
 * 是「DevDock 这个套件」，平台是在里面切换的。用平台图标当入口图标会
 * 造成"入口叫 DevDock、图标却是 npm"的错位。
 */
/**
 * 套件标记：粗体 D + 一个蓝点。
 *
 * 纯矢量而不是位图。上一版把用户做的 500×500 PNG 缩到 16px，笔画糊成
 * 一团——位图在 2% 的显示尺寸下必然丢失细节。这个形状只有两个元素，
 * 缩到 16px 依然能看出「D」和那个点。
 *
 * D 用 currentColor 跟随宿主的图标颜色（深色/浅色主题都成立）；蓝点是
 * 品牌记号，固定色，不随主题变。
 */
function DevDockMark(props) {
  const size = (props && props.size) || 16;
  return h('svg', {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    'aria-hidden': 'true',
    style: { display: 'block', flex: 'none' },
  },
    h('path', {
      d: 'M6.2 20 V4.6 H11.2 A7.7 7.7 0 0 1 11.2 20 Z',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 3.2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }),
    h('circle', { cx: 20.9, cy: 20.3, r: 2.2, fill: '#2F7BF6' }));
}
/** 按平台 id 渲染对应标记：GitHub 用八爪猫，npm 用品牌方块。 */
function PlatformMark(props) {
  const id = props && props.id;
  const size = (props && props.size) || 14;
  if (id === 'npm') return h(NpmMark, { size });
  if (id === 'cloudflare') return h(CloudflareMark, { size });
  return h(GithubMark, { size });
}

/**
 * 平台下拉。
 *
 * 侧栏图标只有 16px，放不下菜单；所以下拉按钮出现在「点开后的标题行」，
 * 图标本身只跟随当前平台变化。
 *
 * @param {{value: string, onChange: (id: string) => void, compact?: boolean}} props
 */
/**
 * 平台切换控件。
 *
 * 三条来自实际反馈的约束：
 * 1. 必须带描边——无边框的小图标看不出是个可点的控件；
 * 2. 必须写出「切换」——只放一个箭头，第一眼不会理解为「切换平台」；
 * 3. 箭头朝下——朝右的 chevron 会读成「进入」。
 *
 * 两种形态按位置取用：
 * - `variant: 'settings'`：最完整，宽控件，图标 + 平台名 + 「切换」+ 下箭头；
 * - 默认：窄，图标 + 平台名 + 下箭头，适合侧栏标题行那种寸土寸金的位置。
 *
 * @param {{value: string, onChange: (id: string) => void, variant?: string}} props
 */
function PlatformSwitcher(props) {
  const [open, setOpen] = useState(false);
  const current = PLATFORMS.find((platform) => platform.id === props.value) || PLATFORMS[0];
  const wide = props.variant === 'settings';
  return h('div', { className: 'dsh-push-pswitch' },
    h('button', {
      type: 'button',
      className: 'dsh-push-pswitch-btn' + (wide ? ' dsh-push-pswitch-btn--wide' : ''),
      'aria-haspopup': 'listbox',
      'aria-expanded': open ? 'true' : 'false',
      title: t('platformSwitch'),
      onClick: () => setOpen((value) => !value),
    },
      h(PlatformMark, { id: current.id, size: 14 }),
      h('span', { className: 'dsh-push-pswitch-label' }, current.label),
      wide
        ? h('span', { className: 'dsh-push-pswitch-action' }, t('platformSwitch'))
        : null,
      h('span', { className: 'dsh-push-pswitch-caret' }, h(Icon, { name: 'chevronDown', size: 12 }))),

    open
      ? h('div', { className: 'dsh-push-pswitch-menu', role: 'listbox' },
        h('div', { className: 'dsh-push-pswitch-menuhead' }, t('platformSwitchTo')),
        PLATFORMS.map((platform) => h('button', {
          key: platform.id,
          type: 'button',
          role: 'option',
          'aria-selected': platform.id === current.id ? 'true' : 'false',
          className: 'dsh-push-pswitch-item' + (platform.id === current.id ? ' is-on' : ''),
          onClick: () => { setOpen(false); props.onChange(platform.id); },
        },
          h(PlatformMark, { id: platform.id, size: 14 }),
          h('span', null, platform.label),
          platform.id === current.id ? h(Icon, { name: 'check', size: 12 }) : null)))
      : null);
}
/* ───────────── 信息密度（个性化：字号 + 间距） ───────────── */

/** 允许的缩放区间。低于 0.85 会挤到看不清，高于 1.25 在小面板里会溢出。 */
const DENSITY_MIN = 85;
const DENSITY_MAX = 125;
const DENSITY_DEFAULT = 100;

/** 三档快捷值，滑杆仍是无极的。 */
const DENSITY_PRESETS = [
  { id: 'small', value: 90 },
  { id: 'medium', value: 100 },
  { id: 'large', value: 112 },
];

/** 订阅者：改一处密度，所有已挂载的界面一起变。 */
const densityListeners = new Set();

/** 读回用户上次的密度，非法值一律回到 100。 */
function readDensity() {
  const raw = readViewPref('density', String(DENSITY_DEFAULT));
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value)) return DENSITY_DEFAULT;
  return Math.min(DENSITY_MAX, Math.max(DENSITY_MIN, value));
}

/** 保存密度并通知所有界面立即重绘。 */
function writeDensity(value) {
  const clamped = Math.min(DENSITY_MAX, Math.max(DENSITY_MIN, Math.round(value)));
  writeViewPref('density', String(clamped));
  for (const listener of [...densityListeners]) {
    try { listener(clamped); } catch { /* 订阅者可能已卸载 */ }
  }
}

/**
 * 密度状态。每个界面各自订阅，改设置页的滑杆时侧栏与标签页同时跟随。
 * @returns {[number, (value: number) => void]}
 */
function useDensity() {
  const [value, setValue] = useState(readDensity);
  useEffect(() => {
    const listener = (next) => setValue(next);
    densityListeners.add(listener);
    // 挂载时对齐一次：另一个界面可能刚改过。
    setValue(readDensity());
    return () => { densityListeners.delete(listener); };
  }, []);
  return [value, writeDensity];
}

/** 把密度折算成根容器的内联样式。 */
function densityStyle(value) {
  return { zoom: String(value / 100) };
}

function SidebarIcon(props) {
      // 入口代表 DevDock 套件，平台在面板里切换，所以用稳定的品牌标记。
      // 之前用平台图标 + 动态 label 行不通：宿主导航只在注册时读一次 label，
      // 切平台不会让它重新投影，图标和名称会停在旧值上。
      return h('span', {
        className: 'dsh-push-sb-icon',
        'data-active': props && props.active ? 'true' : 'false',
        title: 'DevDock',
      }, h(DevDockMark, { size: (props && props.size) || 16 }));
    }

    /**
 * 会话标题栏里的 DevDock 入口。
 *
 * 提到模块级而不是定义在 apply 里：冷启动时 apply 会重新执行，
 * 若组件闭包绑在上一次 apply 的 ctx 上，渲染时就会拿到失效的引用，
 * 表现正是「重载后正常、重启后消失」。现在它只通过 props 取 ctx。
 *
 * 点击后用一个 fill 弹窗承载完整的 DevDock 面板——官方 shell 里没有
 * 可依赖的右侧栏注册位，这是对纯原版客户端唯一的入口。
 *
 * @param {{ctx: object}} props
 */
/** 只取路径最后一段，避免在窄按钮里被截断得看不出是哪个目录。 */
function basename(input) {
  const text = String(input || '').replace(/[\\/]+$/, '');
  const parts = text.split(/[\\/]/);
  return parts[parts.length - 1] || text;
}

function DevDockHeaderEntry(props) {
  const ctx = props.ctx;
  const [open, setOpen] = useState(false);
  // 入口不属于任何工作区，需要自己记一个目录；选过的值下次还在。
  const [dir, setDir] = useState(() => readViewPref('headerDir', ''));

  /* 系统目录选择框：官方 uiWorkspace 服务提供。拿不到就退化成手填。 */
  const pick = async () => {
    let chosen = null;
    try {
      const workspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : null;
      if (workspace && typeof workspace.pickDirectory === 'function') {
        chosen = await workspace.pickDirectory();
      }
    } catch { /* 用户取消或服务不可用 */ }
    if (typeof chosen === 'string' && chosen !== '') {
      setDir(chosen);
      writeViewPref('headerDir', chosen);
    }
  };

  /* 清除已选目录，回到引导区。
   * 没有这个动作的话，选过一次就再也换不掉——值一直存在偏好里。 */
  const clear = () => {
    setDir('');
    writeViewPref('headerDir', '');
  };

  const scope = dir === '' ? undefined : { cwd: dir };

  /* 没有目录时的引导区：说明 + 大按钮。
   * 小按钮留在弹窗左下角（选过之后它显示当前路径，也是切换入口），
   * 但「还没选目录」这个状态需要更醒目的提示，否则用户不知道要做什么。 */
  const emptyGuide = dir !== '' ? null : h('div', { className: 'dsh-push-pickguide' },
    h(NpmMark, { size: 28 }),
    h('div', { className: 'dsh-push-pickguide-title' }, t('headerNeedDirTitle')),
    h('div', { className: 'dsh-push-pickguide-text' }, t('headerNeedDirText')),
    h('button', {
      type: 'button',
      className: 'dsh-push-btn dsh-push-btn--primary dsh-push-pickguide-btn',
      onClick: pick,
    }, t('headerPickDirBig')));

  return [
    h('button', {
      key: 'btn',
      type: 'button',
      className: 'dsh-push-headerbtn',
      title: 'DevDock',
      'aria-label': 'DevDock',
      'aria-expanded': open ? 'true' : 'false',
      onClick: () => setOpen((value) => !value),
    }, h(DevDockMark, { size: 16 })),
    h(Modal, {
      key: 'modal',
      open,
      onClose: () => setOpen(false),
      title: 'DevDock',
      wide: true,
      fill: true,
      footer: [
        h('div', { className: 'dsh-push-modal-status', key: 'status' },
          h('button', {
            type: 'button',
            className: 'dsh-push-btn dsh-push-btn--mini',
            title: dir === '' ? t('headerPickDir') : dir,
            onClick: pick,
          }, dir === '' ? t('headerPickDir') : basename(dir)),
          dir === ''
            ? null
            : h('button', {
              type: 'button',
              className: 'dsh-push-btn dsh-push-btn--mini',
              title: t('headerClearDir'),
              onClick: clear,
            }, t('headerClearDir'))),
        h(Btn, { key: 'close', onClick: () => setOpen(false) }, t('close')),
      ],
    }, [
      emptyGuide ? h('div', { key: 'guide', className: 'dsh-push-pickguide-wrap' }, emptyGuide) : null,
      // 没有目录时面板几乎全是空状态，留着只会把引导区挤到上面一小条。
      dir === '' ? null : h('div', { key: 'panel', className: 'dsh-push-pickguide-panel' },
        h(WorkspaceTab, { ctx, visible: true, scope })),
    ]),
  ];
}
