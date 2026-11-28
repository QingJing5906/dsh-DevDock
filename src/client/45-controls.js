    /* ────────────────────────── shared controls ─────────────────────────── */

    function Btn(props) {
      const className = 'dsh-push-btn'
        + (props.kind ? ' dsh-push-btn--' + props.kind : '')
        + (props.active ? ' dsh-push-btn--on' : '')
        + (props.mini ? ' dsh-push-btn--mini' : '');
      return h('button', {
        type: 'button',
        className,
        title: props.title || undefined,
        disabled: props.disabled || undefined,
        'aria-label': props.label || undefined,
        // Swallow the click: most of these sit inside rows that own their own
        // click behaviour (open diff / expand repo).
        onClick: (event) => {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          if (props.onClick) props.onClick(event);
        },
      }, props.children);
    }

    function Switch(props) {
      return h('button', {
        type: 'button',
        role: 'switch',
        'aria-checked': props.checked ? 'true' : 'false',
        'aria-label': props.label || undefined,
        title: props.title || props.label || undefined,
        className: 'dsh-push-switch',
        onClick: (event) => {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          if (props.onChange) props.onChange(!props.checked);
        },
      }, h('span', { className: 'dsh-push-switch-knob' }));
    }

    function Row(props) {
      return h('div', { className: 'dsh-push-row' },
        h('div', { className: 'dsh-push-row-label' },
          h('div', { className: 'dsh-push-row-title' }, props.title),
          props.hint ? h('div', { className: 'dsh-push-row-hint' }, props.hint) : null),
        h('div', { className: 'dsh-push-row-control' }, props.children));
    }

    /**
     * A small modal used for the global settings.
     *
     * It is rendered INSIDE the settings section's own tree (not appended to
     * document.body) so it inherits the host's theme tokens and unmounts with
     * the section; `position: fixed` still lifts it above the page. Escape and
     * a backdrop click both close it, and the open/close is pure local state —
     * the host's settings shell keeps owning its own navigation.
     */
    function Modal(props) {
      const onClose = props.onClose;
      useEffect(() => {
        if (!props.open) return undefined;
        const onKey = (event) => {
          if (event && event.key === 'Escape') onClose();
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
      }, [props.open, onClose]);
      if (!props.open) return null;
      return h('div', {
        className: 'dsh-push-overlay',
        // Close only when the backdrop itself is clicked; a click that started
        // inside the dialog must not dismiss it.
        onMouseDown: (event) => {
          if (event && event.target === event.currentTarget) onClose();
        },
      },
        h('div', {
          className: 'dsh-push-modal' + (props.wide ? ' dsh-push-modal--wide' : '')
            + (props.fill ? ' dsh-push-modal--fill' : '')
            + (props.bare ? ' dsh-push-modal--bare' : ''),
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': props.title,
        },
          // `bare` lets a dialog own its header (title plus controls the shell
          // does not know about, such as the review settings gear). Rendering
          // the shell header as well would show two title bars.
          props.bare
            ? null
            : h('div', { className: 'dsh-push-modal-head' },
              h('span', { className: 'dsh-push-modal-title' }, props.title),
              // Optional second head slot: the management dialog shows the
              // repository identity and description beside its title.
              props.subhead || null,
              h('button', {
                type: 'button',
                className: 'dsh-push-iconbtn',
                title: t('close'),
                'aria-label': t('close'),
                onClick: onClose,
              }, h(Icon, { name: 'close', size: 13 }))),
          props.tabs || null,
          h('div', { className: 'dsh-push-modal-body' }, props.children),
          props.footer ? h('div', { className: 'dsh-push-modal-foot' }, props.footer) : null));
    }

    /**
     * A two-option segmented control.
     *
     * `options` is `[{ value, label, count? }]`; `count` renders a muted
     * tally so the user can see how the repos split without opening each tab.
     */
    function Segmented(props) {
      const value = props.value;
      return h('div', { className: 'dsh-push-seg', role: 'tablist' },
        (props.options || []).map((option) => h('button', {
          key: String(option.value),
          type: 'button',
          role: 'tab',
          'aria-selected': option.value === value ? 'true' : 'false',
          className: 'dsh-push-seg-btn' + (option.value === value ? ' is-on' : ''),
          onClick: () => props.onChange(option.value),
        },
          h('span', null, option.label),
          typeof option.count === 'number'
            ? h('span', { className: 'dsh-push-seg-count' }, String(option.count))
            : null)));
    }

    function Avatar(props) {
      const px = props.size || 24;
      if (props.url) {
        return h('img', {
          className: 'dsh-push-avatar', src: props.url, width: px, height: px,
          alt: props.login || '', referrerPolicy: 'no-referrer',
        });
      }
      return h('span', {
        className: 'dsh-push-avatar dsh-push-avatar--letter',
        style: { width: px + 'px', height: px + 'px' },
        'aria-hidden': 'true',
      }, String(props.login || '?').slice(0, 1).toUpperCase());
    }

