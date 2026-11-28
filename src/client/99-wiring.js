    /* ────────────────────────── plugin wiring ───────────────────────────── */

    function apply(ctx) {
      injectStyles();
      attachHostLocale(ctx);

      // The stylesheet is ours; drop it when this fiber disposes (HMR /
      // disable), so a reload never stacks duplicate rule sets.
      try {
        ctx.effect(() => () => {
          if (typeof document === 'undefined') return;
          const style = document.getElementById(STYLE_ID);
          if (style && style.dataset && style.dataset.dshGithubLink === '1') style.remove();
        }, 'push: inline stylesheet');
      } catch (err) {
        /* an older host without ctx.effect still works: the style stays */
      }

      /* A. settings.section */
      try {
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'push',
          order: 22,
          // 设置页的品牌入口：这里显示的是套件名，不是某个平台。
      label: () => 'DevDock',
        }, (props) => h(SettingsSection, Object.assign({}, props, { ctx }))));
      } catch (err) {
        console.error('push: settings.section registration failed', err);
      }

      /* B. sidebar row icon + its main page.
       *
       * `main` is registered from INSIDE the `sidebar.panellist` injection,
       * which is the working dshmarket pattern: the page is only reachable by
       * clicking that row, so it is registered exactly when the row exists and
       * both disposers retire together. */
      try {
        ctx.slots.inject('sidebar.panellist', () => {
          const offRow = ctx.slots.register({
            name: 'sidebar.panellist',
            id: 'push',
            order: 2,
            // 入口名固定为套件名；平台在面板顶部切换。
      label: () => 'DevDock',
          }, (props) => h(SidebarIcon, props));

          let offPage = null;
          try {
            offPage = ctx.slots.register({
              name: 'main',
              key: 'push',
            }, (props) => h(ReposPage, Object.assign({}, props, { ctx })));
          } catch (err) {
            console.error('push: main page registration failed', err);
          }

          return () => {
            try { if (typeof offRow === 'function') offRow(); } catch (err) { /* already gone */ }
            try { if (typeof offPage === 'function') offPage(); } catch (err) { /* already gone */ }
          };
        });
      } catch (err) {
        console.error('push: sidebar panellist registration failed', err);
      }

      /* C0. 官方客户端的降级入口。
       *
       * 右侧栏的 DevDock 标签来自 `betterSidebar` 服务——那是第三方插件
       * dsh-better-sidebar 提供的。纯原版客户端没有这个服务，于是那个标签
       * 永远不会出现，用户会觉得「插件装了但看不见」。
       *
       * 官方 shell 里能容纳「工作区工具」的官方座位是会话标题栏的 utilities
       * 区（右侧那一排图标）。这里注册一个入口按钮，点开 DevDock 面板；
       * betterSidebar 存在时它同样有效，两边不冲突。
       */
      const registerHeaderEntry = () => {
        if (!ctx.slots || typeof ctx.slots.register !== 'function') return () => {};
        const dispose = ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'devdock',
          order: 30,
        }, (props) => h(DevDockHeaderEntry, Object.assign({}, props, { ctx })));

        return typeof dispose === 'function' ? dispose : () => {};
      };

      /* 顶部入口：必须等「座位被声明」，而不是只等 slots 服务。
       *
       * 之前用 ctx.inject(['slots'], ...)：slots 服务早就绪，但
       * conversation.session.header.utilities 这个座位由会话头部声明，
       * apply 时通常还不存在，register 落空 -> 入口静默消失（重启后必现）。
       *
       * ctx.slots.inject(key, cb) 是官方为此提供的原语：座位已声明则立即
       * 执行，未声明则等它声明后再执行；座位销毁后自动重跑，插件卸载时
       * 自动清理。设置页与侧边栏一直用的是这种写法，这里保持一致。 */
      try {
        const offInject = ctx.slots.inject('conversation.session.header.utilities', () => {
          return registerHeaderEntry();
        });
        if (typeof ctx.effect === 'function') ctx.effect(() => offInject, 'push: header entry');
      } catch (err) {
        // 座位不存在（旧版 shell）时跳过，但要留下可见的痕迹。
        console.warn('push: header entry unavailable', err && err.message);
      }

/* C. right-sidebar workspace tab.
       *
       * `betterSidebar` is an OPTIONAL service owned by another bundle, so it
       * is NOT in `inject` (naming it there parks this whole fiber INACTIVE on
       * any host without that plugin, taking the settings page and the sidebar
       * row down with it).
       *
       * A one-shot `ctx.get('betterSidebar')` is not enough either, and this is
       * the subtle part: Client plugins are activated in an arbitrary order, so
       * on a fresh page load this factory can run BEFORE dsh-better-sidebar has
       * provided its service. The probe then reads `undefined` and returns — the
       * tab silently never appears, and only an HMR re-apply (by which time the
       * service exists) makes it show up again. `ctx.inject([...])` is the
       * cordis contract for exactly this: it runs now when the service is
       * present, waits and runs later when it is not, re-runs if the provider
       * restarts, and disposes the registration when the provider goes away.
       */
      const registerWorkspaceTab = (sidebar) => {
        const dispose = sidebar.registerTab({
          id: 'push',
          // 标签页同样以套件命名，平台在页内切换。
      title: () => 'DevDock',
          description: () => t('tabDesc'),
          order: 40,
          single: true,
          // 图标必须是套件标记：这个标签代表 DevDock，平台是在页内切换的。
          icon: (size) => h(DevDockMark, { size: size || 16 }),
          component: (props) => h(WorkspaceTab, Object.assign({}, props, { ctx })),
        });
        return typeof dispose === 'function' ? dispose : () => {};
      };

      if (typeof ctx.inject === 'function') {
        try {
          // A scoped child fiber owns the tab: it is created when the service
          // appears and torn down with it, without touching the surfaces above.
          ctx.inject(['betterSidebar'], (scoped) => {
            const sidebar = typeof scoped.get === 'function' ? scoped.get('betterSidebar') : scoped.betterSidebar;
            if (!sidebar || typeof sidebar.registerTab !== 'function') return;
            const dispose = registerWorkspaceTab(sidebar);
            if (typeof scoped.effect === 'function') {
              scoped.effect(() => dispose, 'push: sidebar tab');
            }
          });
        } catch (err) {
          console.error('push: betterSidebar injection failed', err);
        }
      } else {
        // Older host without ctx.inject: best-effort probe only.
        try {
          const sidebar = typeof ctx.get === 'function' ? ctx.get('betterSidebar') : ctx.betterSidebar;
          if (sidebar && typeof sidebar.registerTab === 'function') {
            const dispose = registerWorkspaceTab(sidebar);
            if (typeof ctx.effect === 'function') {
              ctx.effect(() => () => { try { dispose(); } catch (err) { /* already gone */ } }, 'push: sidebar tab');
            }
          }
        } catch (err) {
          console.error('push: betterSidebar tab registration failed', err);
        }
      }
    }

    exports.apply = apply;
    // Only `slots` is mandatory. `locale` and `betterSidebar` are probed with
    // ctx.get: naming a missing service in `inject` parks the fiber INACTIVE,
    // which would take the whole plugin down on hosts without it.
    exports.inject = ['slots'];

    return module.exports;
  },
});
