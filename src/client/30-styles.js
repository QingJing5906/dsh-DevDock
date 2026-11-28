    /* ──────────────────────────── stylesheet ────────────────────────────── */

    const CSS = `
.dsh-push-root { font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-primary); }
.dsh-push-root * { box-sizing: border-box; }
.dsh-push-root button, .dsh-push-root input, .dsh-push-root select, .dsh-push-root textarea { font: inherit; }
.dsh-push-root button:disabled { opacity: .45; cursor: default; }

/* ── buttons ─────────────────────────────────────────────────────────── */
.dsh-push-btn { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 9px;
  font-size: 12px; line-height: 18px; white-space: nowrap; cursor: pointer; text-decoration: none;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; }
.dsh-push-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-btn--primary { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); }
.dsh-push-btn--danger { color: var(--dsw-alias-state-error-primary); }
.dsh-push-btn--on { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-brand-primary); }
.dsh-push-btn--mini { height: 20px; padding: 0 6px; font-size: 11px; border-radius: 5px; }

/* ── pills / badges ──────────────────────────────────────────────────── */
.dsh-push-pill { display: inline-flex; align-items: center; gap: 4px; height: 18px; padding: 0 6px;
  font-size: 11px; line-height: 16px; border-radius: 6px; white-space: nowrap;
  color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l2); }
.dsh-push-pill--active { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.dsh-push-pill--ok { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-border-l2); }
.dsh-push-pill--warn { color: var(--dsw-alias-state-warn-primary); border-color: var(--dsw-alias-border-l2); }
.dsh-push-pill--err { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-border-l2); }
.dsh-push-pill--idle { color: var(--dsw-alias-state-idle-primary); border-color: var(--dsw-alias-border-l2); }
.dsh-push-pill--muted { color: var(--dsw-alias-label-secondary); }
.dsh-push-mono { font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace; }

/* ── inputs ──────────────────────────────────────────────────────────── */
.dsh-push-input { width: 100%; min-width: 0; height: 28px; padding: 0 8px; font-size: 13px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; outline: none; }
.dsh-push-input:focus { border-color: var(--dsw-alias-brand-primary); }
.dsh-push-select { height: 26px; max-width: 100%; padding: 0 6px; font-size: 12px; cursor: pointer;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; }
.dsh-push-textarea { width: 100%; min-height: 60px; padding: 6px 8px; font-size: 12px; resize: vertical;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; outline: none; }
.dsh-push-textarea:focus { border-color: var(--dsw-alias-brand-primary); }
.dsh-push-checkbox { width: 13px; height: 13px; margin: 0; flex: none; accent-color: var(--dsw-alias-brand-primary); }

/* ── switch ──────────────────────────────────────────────────────────── */
.dsh-push-switch { position: relative; width: 32px; height: 18px; flex: none; padding: 0; cursor: pointer;
  border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.dsh-push-switch[aria-checked="true"] { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.dsh-push-switch-knob { position: absolute; top: 1px; left: 1px; width: 14px; height: 14px; border-radius: 50%;
  background: var(--dsw-alias-bg-base); transition: left .12s ease; }
.dsh-push-switch[aria-checked="true"] .dsh-push-switch-knob { left: 15px; }

/* ── segmented control ───────────────────────────────────────────────── */
.dsh-push-seg { display: inline-flex; overflow: hidden; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l2); }
.dsh-push-seg > button { height: 24px; padding: 0 8px; font-size: 12px; cursor: pointer; border: 0;
  color: var(--dsw-alias-label-secondary); background: transparent; }
.dsh-push-seg > button.dsh-push-seg-on { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); }

/* ── avatars ─────────────────────────────────────────────────────────── */
.dsh-push-avatar { flex: none; border-radius: 50%; object-fit: cover; background: var(--dsw-alias-bg-layer-2); }
.dsh-push-avatar--letter { display: inline-flex; align-items: center; justify-content: center;
  font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary);
  border: 1px solid var(--dsw-alias-border-l2); }

/* ── settings section ────────────────────────────────────────────────── */
.dsh-push-settings { display: flex; flex-direction: column; gap: 18px; max-width: 660px; padding: 2px 0 12px; }
.dsh-push-group { display: flex; flex-direction: column; }
.dsh-push-group-head { font-size: 13px; font-weight: 600; padding: 2px 0 6px;
  display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.dsh-push-gearbtn { flex: none; color: var(--dsw-alias-label-secondary); }
.dsh-push-gearbtn:hover { color: var(--dsw-alias-label-primary); }
.dsh-push-gearbtn.is-on { color: var(--dsw-alias-brand-primary); }

/* ── modal (global options) ──────────────────────────────────────────── */
/* The scrim and shadows derive from the label token instead of a literal
   black: only --dsw-* tokens are allowed here, and a token-derived wash
   follows the theme in both light and dark mode. */
.dsh-push-overlay { position: fixed; inset: 0; z-index: 20000;
  display: flex; align-items: center; justify-content: center;
  padding: 32px 24px;
  background: color-mix(in srgb, var(--dsw-alias-label-primary) 28%, transparent); }
.dsh-push-modal { display: flex; flex-direction: column; width: 100%; max-width: 520px;
  max-height: calc(100vh - 64px);
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  box-shadow: 0 12px 32px color-mix(in srgb, var(--dsw-alias-label-primary) 22%, transparent); }
.dsh-push-modal-head { display: flex; align-items: center; gap: 8px;
  padding: 12px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  flex: none; }
.dsh-push-modal-title { font-size: 13px; font-weight: 600; }
.dsh-push-modal-head .dsh-push-iconbtn { margin-left: auto; }
/* 内容区必须自己伸缩：flex:1 + min-height:0 才能让它真的滚动，
 * 而不是把子元素压扁或裁掉（min-height 默认是 auto，会拒绝收缩）。 */
.dsh-push-modal-body { flex: 1 1 auto; min-height: 0;
  /* 必须是 flex 容器：内容里的引导区/面板要靠它分配高度，
   * 否则 flex:1 写在子元素上没有任何作用。 */
  display: flex; flex-direction: column;
  padding: 4px 14px 12px; overflow: auto; }
.dsh-push-modal--bare .dsh-push-modal-body { display: flex; flex-direction: column;
  padding: 0; overflow: hidden; flex: 1 1 auto; min-height: 0; }
.dsh-push-modal--bare .dsh-push-modal-foot { flex: none; }
.dsh-push-modal-foot { display: flex; align-items: center; justify-content: flex-end; gap: 8px;
  padding: 10px 14px; border-top: 1px solid var(--dsw-alias-border-l1);
  flex: none; }
.dsh-push-modal-status { margin-right: auto; min-width: 0; font-size: 12px; }
.dsh-push-modal--wide { max-width: 760px; }
/* 需要占满可用高度时用这个（顶部入口把整页内容塞进弹窗）。
 * 普通弹窗保持自然高度，内容短的时候不会空一大片。 */
.dsh-push-modal--fill { height: calc(100vh - 64px); }
/* Second head slot (the management dialog puts repository identity here). */
.dsh-push-modal-subhead { display: flex; flex-direction: column; gap: 1px;
  flex: 1 1 auto; min-width: 0; padding: 0 8px; }

/* ── repository management dialog ────────────────────────────────────── */
.dsh-push-manage-title { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-push-manage-name { font-size: 13px; font-weight: 600; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-manage-desc { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-manage-tabs { display: flex; gap: 2px; padding: 8px 14px 0;
  border-bottom: 1px solid var(--dsw-alias-border-l1); overflow-x: auto; }
.dsh-push-tabs-btn { display: inline-flex; align-items: center; height: 24px; padding: 0 8px;
  flex: none; cursor: pointer; font-size: 12px; white-space: nowrap; border: 0;
  border-bottom: 2px solid transparent; border-radius: 5px 5px 0 0;
  color: var(--dsw-alias-label-secondary); background: transparent; }
.dsh-push-tabs-btn:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); }
.dsh-push-tabs-btn.is-on { color: var(--dsw-alias-label-primary);
  border-bottom-color: var(--dsw-alias-brand-primary); }
.dsh-push-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.dsh-push-stat { display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.dsh-push-stat-k { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-stat-v { font-size: 13px; font-weight: 600; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-subhead { display: flex; align-items: center; gap: 6px; min-height: 22px;
  font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dsh-push-block { display: flex; flex-direction: column; gap: 6px; }
.dsh-push-warnbox { padding: 6px 8px; border-radius: 6px; font-size: 12px; line-height: 16px;
  color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); }
.dsh-push-warnbox div + div { margin-top: 3px; }
.dsh-push-skel { display: flex; flex-direction: column; gap: 6px; padding: 4px 0; }
.dsh-push-skel-row { height: 12px; border-radius: 3px; background: var(--dsw-alias-bg-layer-2); }
.dsh-push-skel-row:nth-child(2n) { opacity: .6; }
.dsh-push-branch { display: flex; align-items: center; gap: 6px; min-height: 30px; padding: 3px 2px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-branch-name { display: flex; align-items: center; gap: 5px; flex: 1 1 auto; min-width: 0;
  font-size: 12px; }
.dsh-push-branch-name span.dsh-push-mono { overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; }
.dsh-push-branch-actions { display: flex; align-items: center; gap: 4px; flex: none; flex-wrap: wrap;
  justify-content: flex-end; }
.dsh-push-chip { display: inline-flex; align-items: center; gap: 3px; height: 20px; padding: 0 4px 0 6px;
  font-size: 11px; border-radius: 5px; color: var(--dsw-alias-label-secondary);
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); }
.dsh-push-chip button { display: inline-flex; align-items: center; justify-content: center;
  width: 14px; height: 14px; padding: 0; cursor: pointer; border: 0; border-radius: 3px;
  color: var(--dsw-alias-label-secondary); background: transparent; }
.dsh-push-chip button:hover { color: var(--dsw-alias-state-error-primary);
  background: var(--dsw-alias-bg-layer-2); }
.dsh-push-dangerzone { display: flex; flex-direction: column; gap: 8px; margin-top: 4px;
  padding: 8px 10px; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); }
.dsh-push-dangerrow { display: flex; flex-direction: column; gap: 4px; padding: 4px 0;
  border-top: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-dangerrow:first-of-type { border-top: 0; }
.dsh-push-danger-title { font-size: 12px; font-weight: 600; }
.dsh-push-release { display: flex; align-items: flex-start; gap: 6px; padding: 6px 2px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-release-main { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
.dsh-push-release-tag { font-size: 12px; font-weight: 600; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-release-meta { display: flex; align-items: center; gap: 5px; flex-wrap: wrap;
  font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-release-actions { display: flex; align-items: center; gap: 4px; flex: none; }
.dsh-push-rows { display: flex; flex-direction: column; }
.dsh-push-kvrow { display: flex; align-items: center; gap: 8px; min-height: 26px; padding: 2px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 12px; }
.dsh-push-kvrow > span:first-child { flex: 0 0 auto; color: var(--dsw-alias-label-secondary); }
.dsh-push-kvrow > span:last-child { flex: 1 1 auto; min-width: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }

/* ── push target picker ──────────────────────────────────────────────── */
.dsh-push-picker { position: relative; display: flex; flex-direction: column; gap: 4px; }
.dsh-push-picker-box { display: flex; align-items: center; gap: 5px; height: 28px; padding: 0 6px;
  cursor: text; border-radius: 6px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); }
.dsh-push-picker-box:focus-within { border-color: var(--dsw-alias-brand-primary); }
.dsh-push-picker-box input { flex: 1 1 auto; min-width: 0; height: 100%; border: 0; outline: none;
  background: transparent; color: var(--dsw-alias-label-primary); font-size: 12px; }
.dsh-push-picker-selected { display: flex; align-items: center; gap: 5px; min-width: 0;
  font-size: 12px; }
.dsh-push-picker-selected span.dsh-push-picker-name { overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; }
.dsh-push-picker-list { display: flex; flex-direction: column; max-height: 216px; overflow: auto;
  border-radius: 6px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay); }
.dsh-push-picker-group { position: sticky; top: 0; padding: 3px 8px; font-size: 11px;
  color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2);
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-picker-row { display: flex; align-items: center; gap: 6px; min-height: 26px; padding: 2px 8px;
  text-align: left; cursor: pointer; font-size: 12px; color: var(--dsw-alias-label-primary);
  background: transparent; border: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-picker-row:last-child { border-bottom: 0; }
.dsh-push-picker-row:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-picker-row.is-active { background: var(--dsw-alias-bg-layer-2);
  box-shadow: inset 2px 0 0 var(--dsw-alias-brand-primary); }
.dsh-push-picker-row-name { flex: 1 1 auto; min-width: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-picker-empty { padding: 8px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-push-spin { width: 11px; height: 11px; flex: none; border-radius: 50%;
  border: 1px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-brand-primary);
  animation: dsh-push-spin .7s linear infinite; }
@keyframes dsh-push-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.dsh-push-memory { display: flex; align-items: center; gap: 4px; font-size: 11px;
  color: var(--dsw-alias-label-secondary); }

/* ── segmented control (private / public repos) ──────────────────────── */
.dsh-push-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 7px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-seg-btn { display: inline-flex; align-items: center; gap: 5px; height: 22px;
  padding: 0 9px; font-size: 12px; line-height: 18px; cursor: pointer;
  color: var(--dsw-alias-label-secondary); background: transparent;
  border: 0; border-radius: 5px; }
.dsh-push-seg-btn:hover { color: var(--dsw-alias-label-primary); }
.dsh-push-seg-btn.is-on { color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: 0 1px 2px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); }
.dsh-push-seg-count { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-segrow { margin-top: 6px; }
.dsh-push-row { display: flex; align-items: center; gap: 10px; min-height: 38px; padding: 6px 0;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-row-label { flex: 1 1 auto; min-width: 0; }
.dsh-push-row-title { font-size: 13px; }
.dsh-push-row-hint { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.dsh-push-row-control { display: flex; align-items: center; gap: 8px; flex: 0 1 auto; }
.dsh-push-error { font-size: 12px; line-height: 16px; color: var(--dsw-alias-state-error-primary); }
.dsh-push-ok { font-size: 12px; line-height: 16px; color: var(--dsw-alias-state-success-primary); }
.dsh-push-hint { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.dsh-push-device { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; margin: 2px 0 6px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-1); }
.dsh-push-device-code { font-size: 16px; letter-spacing: 1px; font-weight: 600; }
.dsh-push-link { color: var(--dsw-alias-brand-primary); text-decoration: none; }
.dsh-push-link:hover { text-decoration: underline; }
.dsh-push-divider { height: 1px; flex: none; background: var(--dsw-alias-border-l1); }
.dsh-push-side { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.dsh-push-side-head { display: flex; align-items: center; gap: 6px; min-height: 24px; }
.dsh-push-side-title { font-size: 13px; font-weight: 600; }

/* ── account card + dropdown ─────────────────────────────────────────── */
.dsh-push-acc-card { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px;
  text-align: left; cursor: pointer; color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; }
.dsh-push-acc-card:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-acc-card--empty { flex-direction: column; align-items: center; justify-content: center;
  gap: 4px; min-height: 84px; text-align: center; }
.dsh-push-acc-stack { display: flex; flex-direction: column; }
.dsh-push-acc-card-main { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
.dsh-push-acc-card-name { font-size: 13px; font-weight: 600; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-acc-card-sub { display: flex; align-items: center; gap: 6px; min-width: 0;
  font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-push-acc-card-login { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-acc-card-empty { display: flex; align-items: center; gap: 6px; font-size: 13px; font-weight: 600; }
.dsh-push-acc-card-profile { flex: none; display: inline-flex; align-items: center;
  justify-content: center; width: 22px; height: 22px; border-radius: 5px;
  color: var(--dsw-alias-label-secondary); text-decoration: none; }
.dsh-push-acc-card-profile:hover { color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-2); }
.dsh-push-acc-card-hint { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-push-chevron { display: inline-flex; flex: none; color: var(--dsw-alias-label-secondary);
  transform: rotate(90deg); transition: transform .12s ease; }
.dsh-push-chevron--open { transform: rotate(270deg); }
.dsh-push-acc-drop { display: flex; flex-direction: column; margin-top: 6px; overflow: hidden;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; background: var(--dsw-alias-bg-layer-1); }
.dsh-push-acc-row { display: flex; align-items: center; gap: 4px; padding: 2px 6px 2px 2px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-acc-row-main { display: flex; align-items: center; gap: 8px; flex: 1 1 auto; min-width: 0;
  height: 34px; padding: 0 8px; cursor: pointer; text-align: left; color: var(--dsw-alias-label-primary);
  background: transparent; border: 0; border-radius: 6px; }
.dsh-push-acc-row-main:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-acc-row-login { flex: 1 1 auto; min-width: 0; font-size: 12px; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-acc-addrow { display: flex; align-items: center; gap: 6px; height: 34px; padding: 0 10px;
  cursor: pointer; font-size: 12px; text-align: left; color: var(--dsw-alias-brand-primary);
  background: transparent; border: 0; }
.dsh-push-acc-addrow:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-iconbtn { display: inline-flex; align-items: center; justify-content: center; width: 22px;
  height: 22px; flex: none; padding: 0; cursor: pointer; border-radius: 6px;
  color: var(--dsw-alias-label-secondary); background: transparent; border: 1px solid transparent; }
.dsh-push-iconbtn:hover { color: var(--dsw-alias-state-error-primary);
  border-color: var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); }
.dsh-push-acc-panel { display: flex; flex-direction: column; gap: 8px; padding: 12px;
  background: var(--dsw-alias-bg-layer-1); }
.dsh-push-acc-token { flex: 1 1 180px; width: auto; }

/* ── contribution heatmap ────────────────────────────────────────────── */
.dsh-push-contrib-grid { display: flex; gap: 2px; padding: 2px 0; max-width: 100%; overflow-x: auto; }
.dsh-push-contrib-week { display: flex; flex-direction: column; gap: 2px; flex: none; }
.dsh-push-contrib-day { width: 11px; height: 11px; border-radius: 2px;
  background: var(--dsw-alias-bg-layer-2); }
.dsh-push-contrib--l1 { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 25%, transparent); }
.dsh-push-contrib--l2 { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 50%, transparent); }
.dsh-push-contrib--l3 { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 75%, transparent); }
.dsh-push-contrib--l4 { background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 100%, transparent); }
.dsh-push-contrib-skel { display: flex; flex-direction: column; gap: 3px; padding: 3px 0; }
.dsh-push-contrib-skel-row { height: 11px; border-radius: 2px; background: var(--dsw-alias-bg-layer-2); }
.dsh-push-contrib-skel-row:nth-child(2n) { opacity: .6; }

/* ── notifications ───────────────────────────────────────────────────── */
.dsh-push-note { display: flex; align-items: flex-start; gap: 8px; padding: 6px 8px;
  cursor: pointer; border-radius: 6px; }
.dsh-push-note:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-note-dot { width: 6px; height: 6px; flex: none; margin-top: 7px; border-radius: 50%;
  background: transparent; }
.dsh-push-note-dot--on { background: var(--dsw-alias-brand-primary); }
.dsh-push-note-main { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
.dsh-push-note-head { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-push-note-title { min-width: 0; font-size: 12px; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-note--unread .dsh-push-note-title { font-weight: 600; }
.dsh-push-note-meta { font-size: 11px; color: var(--dsw-alias-label-secondary); overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-note-chip { flex: none; padding: 0 4px; font-size: 10px; line-height: 14px; border-radius: 4px;
  color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l2); }
.dsh-push-note-actions { display: flex; align-items: center; gap: 4px; flex: none; }

/* ── sidebar panellist icon ──────────────────────────────────────────── */
.dsh-push-sb-icon { display: inline-flex; align-items: center; justify-content: center; color: currentColor; }

/* ── main page ───────────────────────────────────────────────────────── */
/* 水平内边距：默认给宽面板用；侧栏那种窄容器在下面覆盖成更舒展的值。 */
.dsh-push-root { --dsh-push-pad-x: 16px; }
/* 左侧栏面板：260px 上下，16px 只占 6%，显得贴边；18px 明显舒展 */
 且行内的元素本身还有 2px 内缩，两者叠加正好。 */
.dsh-push-page.dsh-push-page--panel { --dsh-push-pad-x: 18px; }
/* 窄面板里的行再退一点：这些行原本左右内缩是 0~2px，
 * 直接顶着容器边缘，看起来就像「文字贴边」。 */
.dsh-push-page--panel .dsh-push-row { padding-left: 2px; padding-right: 2px; }
.dsh-push-page--panel .dsh-push-repo-head { padding-left: 4px; padding-right: 4px; }
.dsh-push-page--panel .dsh-push-group-head { padding-left: 2px; padding-right: 2px; }
.dsh-push-page--panel .dsh-push-npm-searchmeta { padding-left: 2px; padding-right: 2px; }
.dsh-push-page--panel .dsh-push-npm-browse-desc { padding-left: 2px; padding-right: 2px; }
/* 卡片之间的呼吸：窄面板里两列卡片容易挤在一起 */
.dsh-push-page--panel .dsh-push-repocards { gap: 12px; }
/* 分组的上下留白，避免两条分组黏成一块 */
.dsh-push-page--panel .dsh-push-group + .dsh-push-group { margin-top: 10px; }
.dsh-push-page { display: flex; flex-direction: column; height: 100%; min-height: 0;
  font-size: 13px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }
.dsh-push-page-head { flex: none; display: flex; align-items: center; gap: 10px; padding: 11px var(--dsh-push-pad-x);
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-page-title { font-size: 14px; font-weight: 600; }
.dsh-push-page-spacer { flex: 1 1 auto; }
.dsh-push-page-toolbar { flex: none; display: flex; align-items: center; gap: 8px; padding: 9px var(--dsh-push-pad-x);
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-page-body { flex: 1 1 auto; min-height: 0; overflow: auto;
  padding: 8px var(--dsh-push-pad-x) 20px; }
.dsh-push-page-foot { flex: none; display: flex; align-items: center; gap: 8px; padding: 11px var(--dsh-push-pad-x);
  border-top: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
.dsh-push-search { display: flex; align-items: center; gap: 6px; height: 28px; padding: 0 8px;
  flex: 1 1 220px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); }
/* 面板内的搜索框：不拉伸、更矮，和旁边的按钮同高。
 * 宽页面版上面那条用的是 1 1 220px，放进 260px 的侧栏会被撑满整行。
 * 注意这是独立规则，必须写在宿主规则之外——写进去会变成嵌套选择器。 */
.dsh-push-search--compact { flex: 1 1 0%; min-width: 0;
  height: 22px; padding: 0 6px; border-radius: 6px; gap: 5px; }
.dsh-push-search--compact input { font-size: 12px; }
.dsh-push-search input { flex: 1 1 auto; min-width: 0; height: 100%; border: 0; outline: none;
  background: transparent; color: var(--dsw-alias-label-primary); font-size: 13px; }
.dsh-push-repo { border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-repo-head { display: flex; align-items: center; gap: 8px; padding: 9px 2px; cursor: pointer; }
.dsh-push-repo-head:hover { background: var(--dsw-alias-bg-layer-1); }
.dsh-push-repo-name { font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* The name is its own button (it opens the management dialog); it must look
   exactly like the text it replaces until hovered. */
.dsh-push-repo-name--link { min-width: 0; padding: 0; text-align: left; cursor: pointer;
  font-size: 13px; color: inherit; background: transparent; border: 0; border-radius: 4px; }
.dsh-push-repo-name--link:hover { color: var(--dsw-alias-brand-primary); text-decoration: underline; }
.dsh-push-repo-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dsh-push-repo-desc { font-size: 12px; line-height: 16px; color: var(--dsw-alias-label-secondary);
  padding: 0 2px 8px; overflow: hidden; text-overflow: ellipsis; display: -webkit-box;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.dsh-push-repo-detail { display: flex; flex-direction: column; gap: 8px; padding: 2px 2px 12px; }
.dsh-push-chips { display: flex; flex-wrap: wrap; gap: 4px; }
.dsh-push-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dsh-push-empty { padding: 40px 8px; text-align: center; color: var(--dsw-alias-label-secondary); }
.dsh-push-dangerbox { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); }

/* ── sidebar tab ─────────────────────────────────────────────────────── */
.dsh-push-tab { display: flex; flex-direction: column; height: 100%; min-height: 0; font-size: 13px;
  /* 右侧栏同样偏窄，用与左侧栏一致的 18px。 */
  --dsh-push-pad-x: 18px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-specific-sidebar-fill); }
.dsh-push-tab-head { flex: none; padding: 8px var(--dsh-push-pad-x);
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-tab-repo { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-push-tab-repo-name { font-weight: 600; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-tab-repo-sub { display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  margin-top: 3px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-toolbar { flex: none; display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
/* 内容区：左右留出和内边距一致的空白。
 * 之前这里没有任何 padding，所有子元素都直接顶着容器边缘。 */
.dsh-push-scroll { flex: 1 1 auto; min-height: 0; overflow: auto;
  padding: 8px var(--dsh-push-pad-x) 20px; }
/* 右侧栏内部的行与分组：容器已有 18px，行内再退 2px，避免行内容
 * （名称、按钮）与容器边缘之间只剩视觉上的一线之差。 */
.dsh-push-tab .dsh-push-row { padding-left: 2px; padding-right: 2px; }
.dsh-push-tab .dsh-push-group-head { padding-left: 2px; padding-right: 2px; }
.dsh-push-tab .dsh-push-group + .dsh-push-group { margin-top: 12px; }
/* 分组之间要有明显间隙，否则几个区块会连成一片。 */
.dsh-push-tab .dsh-push-group { gap: 2px; }
/* 直接放在 scroll 里的子区块也要有底部留白。 */
.dsh-push-scroll > * + * { margin-top: 12px; }
.dsh-push-section { border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-section-head { display: flex; align-items: center; gap: 6px; min-height: 28px; padding: 0 10px;
  font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dsh-push-section-sub { display: flex; align-items: center; gap: 6px; min-height: 22px; padding: 0 10px;
  font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-file { display: flex; align-items: center; gap: 5px; min-height: 24px; padding: 0 8px 0 10px;
  cursor: pointer; }
.dsh-push-file:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-file-name { flex: 1 1 auto; min-width: 0; font-size: 12px; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-file-actions { display: flex; gap: 3px; flex: none; opacity: 0; }
.dsh-push-file:hover .dsh-push-file-actions, .dsh-push-file:focus-within .dsh-push-file-actions { opacity: 1; }
.dsh-push-commit { position: relative; display: flex; align-items: center; gap: 6px; height: 22px;
  padding-right: 10px; cursor: default; }
.dsh-push-commit:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-commit-graph { flex: none; color: var(--dsw-alias-label-secondary); }
.dsh-push-commit-dot { fill: var(--dsw-alias-brand-primary); stroke: none; }
.dsh-push-commit-subject { flex: 1 1 auto; min-width: 0; font-size: 12px; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-commit-sha { font-size: 11px; color: var(--dsw-alias-label-secondary); flex: none; }
.dsh-push-commit-meta { font-size: 11px; color: var(--dsw-alias-label-secondary); flex: none; }
.dsh-push-commit-actions { position: absolute; right: 4px; top: 1px; display: flex; gap: 2px; opacity: 0;
  padding: 1px 2px; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); }
.dsh-push-commit:hover .dsh-push-commit-actions, .dsh-push-commit:focus-within .dsh-push-commit-actions { opacity: 1; }
.dsh-push-ref { font-size: 10px; line-height: 14px; padding: 0 4px; border-radius: 4px;
  border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-brand-primary); white-space: nowrap; }
.dsh-push-form { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); max-height: 46vh; overflow: auto; }
.dsh-push-field { display: flex; flex-direction: column; gap: 3px; }
.dsh-push-field-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-inline { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dsh-push-files { max-height: 140px; overflow: auto; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; }
.dsh-push-filepick { display: flex; align-items: center; gap: 6px; padding: 2px 6px; font-size: 12px; }
.dsh-push-filepick span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-warn { font-size: 11px; line-height: 16px; color: var(--dsw-alias-state-warn-primary); }
.dsh-push-diff { margin: 0; max-height: 240px; overflow: auto; padding: 6px 8px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace;
  font-size: 11px; line-height: 16px; white-space: pre; }
.dsh-push-diff-line { display: block; }
.dsh-push-diff-line--add { color: var(--dsw-alias-state-success-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 10%, transparent); }
.dsh-push-diff-line--del { color: var(--dsw-alias-state-error-primary);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }
.dsh-push-diff-line--hunk { color: var(--dsw-alias-label-secondary); }
.dsh-push-toastbar { flex: none; min-height: 28px; padding: 4px 10px; font-size: 12px;
  border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-toastbar--ok { color: var(--dsw-alias-state-success-primary); }
.dsh-push-toastbar--err { color: var(--dsw-alias-state-error-primary); }
/* Remote association bar: the prominent "not linked yet" state, shown above
   the toolbar in BOTH states so the affordance never vanishes from the page. */
.dsh-push-remotebar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; padding: 6px 10px;
  font-size: 12px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); }
.dsh-push-remotebar-text { flex: 1 1 auto; min-width: 0; color: var(--dsw-alias-state-warn-primary); }
.dsh-push-remotebar-text--ok { color: var(--dsw-alias-label-secondary); }
/* The refspec preview under the push form: what will actually leave the repo. */
.dsh-push-refline { display: flex; align-items: center; gap: 5px; flex-wrap: wrap;
  font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
/* One local branch = its row plus an optional inline force-delete block. */
.dsh-push-branchrow { display: flex; flex-direction: column;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-branchrow:last-child { border-bottom: 0; }
.dsh-push-branchrow .dsh-push-filepick { border-bottom: 0; }
.dsh-push-branchrow-extra { display: flex; flex-direction: column; gap: 4px; padding: 0 6px 6px; }
/* Commit suggestions reuse the picker rows; this only softens the boxed look. */
.dsh-push-suggest { max-height: 132px; overflow: auto; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 6px; }
.dsh-push-output { margin: 0 0 4px; max-height: 96px; overflow: auto; white-space: pre-wrap;
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace;
  font-size: 11px; line-height: 15px; color: var(--dsw-alias-label-secondary); }

/* ── not-a-repository empty state ────────────────────────────────────── */
.dsh-push-repoempty { display: flex; flex-direction: column; align-items: center; gap: 8px;
  padding: 34px 12px 16px; text-align: center; }
.dsh-push-repoempty-icon { display: flex; color: var(--dsw-alias-label-secondary); }
.dsh-push-repoempty-title { font-size: 13px; font-weight: 600; }
.dsh-push-repoempty-path { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-family: ui-monospace, SFMono-Regular, Consolas, 'Liberation Mono', monospace; }
.dsh-push-repoempty-form { width: 100%; max-width: 300px; margin-top: 4px; text-align: left; }
.dsh-push-repoempty-form .dsh-push-form { border-bottom: 0; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); }

@media (hover: none) {
  .dsh-push-file-actions, .dsh-push-commit-actions { opacity: 1; }
}

/* ── pre-push review ─────────────────────────────────────────────── */
.dsh-push-rv-head { display: flex; align-items: center; gap: 6px;
  padding: 10px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
/* Marks a dialog the agent opened, so it never looks like a stray window. */
.dsh-push-rv-agenttag { font-size: 11px; padding: 1px 6px; border-radius: 999px;
  color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-rv-title { font-size: 13px; font-weight: 600; }
.dsh-push-rv-spacer { flex: 1 1 auto; }
.dsh-push-rv-muted { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-push-rv-sub { display: flex; align-items: center; gap: 8px; padding: 8px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
.dsh-push-rv-sub-label { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-push-rv-model { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.dsh-push-rv-select { height: 24px; max-width: 260px; font-size: 12px; }
.dsh-push-rv-number { width: 90px; }
.dsh-push-rv-settings { padding: 8px 14px; display: flex; flex-direction: column; gap: 6px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-rv-field { display: flex; align-items: center; gap: 10px; padding: 3px 0; }
.dsh-push-rv-field-label { flex: 0 0 88px; font-size: 12px;
  color: var(--dsw-alias-label-secondary); }
.dsh-push-rv-field-body { flex: 1 1 auto; min-width: 0; }
.dsh-push-rv-divider { height: 1px; background: var(--dsw-alias-border-l1); }
.dsh-push-rv-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 10px 14px; }
.dsh-push-rv-group { margin-bottom: 12px; }
.dsh-push-rv-group-head { font-size: 12px; font-weight: 600;
  color: var(--dsw-alias-label-secondary); padding-bottom: 5px; }
.dsh-push-rv-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 8px; }
.dsh-push-rv-card { display: flex; align-items: flex-start; gap: 7px; text-align: left;
  padding: 8px 9px; cursor: pointer; font-size: 12px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; }
.dsh-push-rv-card:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-rv-card.is-on { border-color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.dsh-push-rv-card-check { flex: none; width: 14px; height: 14px; margin-top: 1px;
  display: inline-flex; align-items: center; justify-content: center; border-radius: 3px;
  border: 1px solid var(--dsw-alias-border-l2); }
.dsh-push-rv-card.is-on .dsh-push-rv-card-check {
  border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dsh-push-rv-card-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dsh-push-rv-card-title { font-weight: 500; }
.dsh-push-rv-card-desc { font-size: 11px; color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; display: -webkit-box;
  -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.dsh-push-rv-card-del { flex: none; color: var(--dsw-alias-label-secondary); cursor: pointer;
  display: inline-flex; padding: 1px; border-radius: 3px; }
.dsh-push-rv-card-del:hover { color: var(--dsw-alias-state-error-primary); }
.dsh-push-rv-custom { padding: 9px 14px 12px; display: flex; flex-direction: column; gap: 6px; }
.dsh-push-rv-custom-head { display: flex; align-items: center; gap: 8px; font-size: 12px;
  color: var(--dsw-alias-label-secondary); }
.dsh-push-rv-custom-head .dsh-push-btn { margin-left: auto; }
.dsh-push-rv-inline { display: flex; align-items: center; gap: 5px; margin-left: auto; }
.dsh-push-rv-textarea { width: 100%; min-height: 58px; max-height: 120px; resize: vertical;
  font: inherit; font-size: 12px; padding: 6px 8px; border-radius: 6px;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l2); }
.dsh-push-rv-error { margin: 0 14px 10px; }
.dsh-push-rv-confirm { padding: 12px 14px; display: flex; flex-direction: column; gap: 8px;
  overflow: auto; min-height: 0; }
.dsh-push-rv-files { border: 1px solid var(--dsw-alias-border-l1); border-radius: 7px; }
.dsh-push-rv-files-head { display: flex; align-items: center; gap: 6px; width: 100%;
  padding: 7px 9px; font-size: 12px; cursor: pointer; color: var(--dsw-alias-label-primary);
  background: transparent; border: 0; text-align: left; }
.dsh-push-rv-filelist { max-height: 168px; overflow: auto; padding: 0 9px 8px; }
.dsh-push-rv-filerow { display: flex; align-items: center; gap: 8px; font-size: 11px;
  padding: 2px 0; }
.dsh-push-rv-filename { flex: 1 1 auto; min-width: 0; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-rv-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.dsh-push-rv-result { padding: 12px 14px; overflow: auto; min-height: 0; }
.dsh-push-rv-summary { margin: 0 0 10px; font-size: 12px; line-height: 19px; }
.dsh-push-rv-empty { font-size: 12px; color: var(--dsw-alias-label-secondary); padding: 8px 0; }
.dsh-push-rv-findings { display: flex; flex-direction: column; gap: 7px; }
.dsh-push-rv-finding { padding: 8px 10px; border-radius: 7px; font-size: 12px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  border-left-width: 3px; }
.dsh-push-rv-sev--blocker { border-left-color: var(--dsw-alias-state-error-primary); }
.dsh-push-rv-sev--high { border-left-color: var(--dsw-alias-state-warn-primary); }
.dsh-push-rv-sev--medium { border-left-color: var(--dsw-alias-brand-primary); }
.dsh-push-rv-sev--low { border-left-color: var(--dsw-alias-border-l2); }
.dsh-push-rv-sev--info { border-left-color: var(--dsw-alias-border-l2); }
.dsh-push-rv-finding-head { display: flex; align-items: baseline; gap: 7px; flex-wrap: wrap; }
.dsh-push-rv-sev { font-size: 11px; font-weight: 600; }
.dsh-push-rv-sev { font-size: 11px; font-weight: 600; }
/* 可点击的结果摘要：整块是按钮，但看起来像信息行。 */
.dsh-push-npm-reviewsummary { display: flex; flex-direction: column; gap: 4px;
  width: 100%; text-align: left; cursor: pointer; padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px;
  background: var(--dsw-alias-bg-layer-1); }
.dsh-push-npm-reviewsummary:hover {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-2); }

/* 可勾选的问题卡片：勾选框在左，内容在右。 */
.dsh-push-rv-finding { display: flex; gap: 8px; align-items: flex-start; }
.dsh-push-rv-finding.is-picked {
  outline: 1px solid var(--dsw-alias-brand-primary); }
.dsh-push-rv-finding-pick { margin: 2px 0 0; flex: none; }
.dsh-push-rv-finding-body { display: flex; flex-direction: column;
  gap: 3px; min-width: 0; flex: 1 1 auto; }

/* ── 审查进行中 ─────────────────────────────────────────────────── *//* ── 审查进行中 ─────────────────────────────────────────────────── */
.dsh-push-npm-reviewrunning { display: flex; flex-direction: column;
  gap: 8px; padding: 12px 4px; }
/* 每一步一行：圆点表示状态（已完成/进行中）。 */
.dsh-push-npm-step { display: flex; align-items: center; gap: 8px;
  font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dsh-push-npm-step-dot { width: 7px; height: 7px; border-radius: 50%;
  flex: none; background: var(--dsw-alias-border-l2); }
.dsh-push-npm-step-dot.is-done {
  background: var(--dsw-alias-state-success-primary); }
/* 进行中的那一步：用主色 + 轻微呼吸，表明它还在动。 */
.dsh-push-npm-step-dot.is-active {
  background: var(--dsw-alias-brand-primary);
  animation: dsh-push-pulse 1.4s ease-in-out infinite; }
@keyframes dsh-push-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.35; }
}
/* 已用时间：等宽数字，跳动时不抖。 */
.dsh-push-npm-elapsed { font-size: 12px; font-weight: 600;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums; padding-top: 2px; }

/* 严重度圆点：颜色继承 .dsh-push-rv-sev，父级修饰类决定具体色值。 *//* 严重度圆点：颜色继承 .dsh-push-rv-sev，父级修饰类决定具体色值。 */
.dsh-push-rv-dot { display: inline-block; width: 6px; height: 6px;
  border-radius: 50%; margin-right: 5px; background: currentColor;
  vertical-align: middle; }
/* 问题所在文件：等宽小字，弱化但可读。 */
.dsh-push-rv-finding-file { margin-top: 3px; font-size: 10px;
  color: var(--dsw-alias-label-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.dsh-push-rv-sev--blocker .dsh-push-rv-sev { color: var(--dsw-alias-state-error-primary); }
.dsh-push-rv-sev--high .dsh-push-rv-sev { color: var(--dsw-alias-state-warn-primary); }
.dsh-push-rv-finding-title { font-weight: 500; }
.dsh-push-rv-loc { margin-left: auto; font-family: ui-monospace, monospace; }
.dsh-push-rv-finding-detail { margin-top: 4px; color: var(--dsw-alias-label-secondary);
  line-height: 18px; }
.dsh-push-rv-finding-sug { margin-top: 4px; color: var(--dsw-alias-label-primary);
  line-height: 18px; }
.dsh-push-rv-effort { display: inline-flex; align-items: center; gap: 6px; }
.dsh-push-rv-slider { width: 96px; accent-color: var(--dsw-alias-brand-primary); }
.dsh-push-rv-effort-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-rv-badge { font-size: 11px; padding: 0 5px; border-radius: 5px;
  color: var(--dsw-alias-state-error-primary);
  border: 1px solid var(--dsw-alias-state-error-primary); }
/* 设置页：顶部固定平台切换器，正文是当前平台自己的一页。 */
.dsh-push-settings-head { flex: none; display: flex; align-items: center;
  gap: 8px; padding: 8px 12px 6px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-settings-body { display: flex; flex-direction: column; gap: 10px;
  padding: 10px 12px 16px; }

/* ── 平台切换 ─────────────────────────────────────────────────────── *//* ── 平台切换 ─────────────────────────────────────────────────────── */
.dsh-push-pswitch { position: relative; display: inline-flex; }
/* 控件本体：始终带描边，一眼能看出是可点的。 */
.dsh-push-pswitch-btn { display: inline-flex; align-items: center; gap: 6px;
  font: inherit; font-size: 12px; cursor: pointer;
  padding: 4px 8px; border-radius: 7px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary); }
.dsh-push-pswitch-btn:hover { border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-2); }
.dsh-push-pswitch-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px; }
.dsh-push-pswitch-label { line-height: 1; font-weight: 600; }
/* 宽形态（设置页）：平台名 + 「切换」+ 下箭头，右侧视觉重心更稳。 */
.dsh-push-pswitch-btn--wide { padding: 5px 10px; gap: 8px; }
.dsh-push-pswitch-action { line-height: 1; font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  padding-left: 8px;
  border-left: 1px solid var(--dsw-alias-border-l1); }
/* 箭头单独给一点左边距，和文字分开才不会读成一串。 */
.dsh-push-pswitch-caret { display: inline-flex; align-items: center;
  color: var(--dsw-alias-label-secondary); margin-left: 2px; }
.dsh-push-pswitch-btn:hover .dsh-push-pswitch-caret {
  color: var(--dsw-alias-label-primary); }
/* 菜单浮在内容之上，不挤压布局。 */
/* 菜单是浮层，父级不能裁。tab-head / page-head 都可能有 overflow。 */
.dsh-push-tab-dirbar { flex: none; padding: 6px var(--dsh-push-pad-x);
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-tab-head, .dsh-push-page-head { overflow: visible; }
/* 头部里的切换器是定位基准。 */
.dsh-push-tab-head .dsh-push-pswitch,
.dsh-push-page-head .dsh-push-pswitch { position: relative; z-index: 40; }
.dsh-push-pswitch-menu { position: absolute; top: calc(100% + 4px); left: 0;
  z-index: 30; min-width: 150px; padding: 4px; display: flex;
  flex-direction: column; gap: 2px; border-radius: 8px;
  background: var(--dsw-alias-bg-overlay);
  border: 1px solid var(--dsw-alias-border-l1);
  box-shadow: 0 8px 24px #0000001F; }
.dsh-push-pswitch-menuhead { font-size: 10px; letter-spacing: 0.06em;
  text-transform: uppercase; padding: 4px 8px 2px;
  color: var(--dsw-alias-label-secondary); }
.dsh-push-pswitch-item { display: flex; align-items: center; gap: 8px;
  font: inherit; font-size: 12px; cursor: pointer; text-align: left;
  padding: 6px 8px; border-radius: 6px; border: 0; background: transparent;
  color: var(--dsw-alias-label-primary); }
.dsh-push-pswitch-item:hover { background: var(--dsw-alias-bg-layer-2); }
.dsh-push-pswitch-item.is-on { color: var(--dsw-alias-brand-primary); }
.dsh-push-pswitch-item > span:nth-child(2) { flex: 1 1 auto; }

/* npm 标记：品牌红底，和 GitHub 的八爪猫一样是可辨识的图标。 */
.dsh-push-npm-mark { display: inline-flex; align-items: center;
  justify-content: center; border-radius: 3px; flex: none;
  background: #CB3837; color: #FFFFFF; font-weight: 700;
  letter-spacing: -0.02em; font-family: Georgia, serif; }

/* ── npm 三处界面各自的形状 ─────────────────────────────────────── */
/* 侧栏：浏览 */
.dsh-push-npm-browse { display: flex; flex-direction: column; gap: 6px; }
.dsh-push-npm-searchrow { width: 100%; }
/* 外观（高度/边框/圆角）全部由 .dsh-push-search 提供，这里不再重复声明，
 * 否则两套 padding 叠加会让它比仓库面板的搜索框更高。 */
.dsh-push-npm-searchrow input { flex: 1 1 auto; min-width: 0; font: inherit;
  font-size: 12px; border: 0; outline: none; background: transparent;
  color: var(--dsw-alias-label-primary); }
.dsh-push-npm-searchmeta { padding: 2px 2px 0; }
.dsh-push-npm-browse-main { cursor: pointer; gap: 8px; }
.dsh-push-npm-browse-desc { padding: 0 2px 4px; }

/* 设置页：账号卡片 + 包行 */
.dsh-push-npm-settings { display: flex; flex-direction: column; gap: 10px; }
.dsh-push-npm-pkgrow { align-items: center; }

/* 标签页：项目视角 */
.dsh-push-npm-project { display: flex; flex-direction: column; gap: 10px; }
.dsh-push-npm-checkhead { display: flex; align-items: center; gap: 8px;
  padding: 6px 0 2px; }
.dsh-push-npm-checks { display: flex; flex-direction: column; gap: 2px;
  padding: 2px 0 4px; }
.dsh-push-npm-check { display: grid;
  grid-template-columns: 14px minmax(0, 1fr) auto;
  align-items: baseline; gap: 8px; padding: 3px 2px; }
.dsh-push-npm-check-msg { font-size: 12px;
  color: var(--dsw-alias-label-primary); }

/* ── npm 目录条 ──────────────────────────────────────────────────── */
.dsh-push-npm-dirbar { display: flex; align-items: center; gap: 8px;
  padding: 6px 10px; margin-bottom: 8px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); min-width: 0; }
.dsh-push-npm-dirbar--compact { padding: 4px 8px; margin-bottom: 6px; }
.dsh-push-npm-dirbar-path { font-size: 11px; min-width: 0;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.dsh-push-npm-dirbar-empty { font-size: 11px;
  color: var(--dsw-alias-label-secondary); }

/* 侧栏里的审查条：一行说明 + 按钮，不抢视线。 */
.dsh-push-npm-reviewbar { padding: 2px 0 4px; align-items: center; }

/* ── 顶部入口：还没选目录时的引导区 ─────────────────────────────── *//* ── 顶部入口：还没选目录时的引导区 ─────────────────────────────── */
/* 占满内容区、居中，让「需要先做一件事」这个信息一眼可见，
 * 而不是藏在左下角一个 mini 按钮里。 */
.dsh-push-pickguide-wrap { flex: 1 1 auto; min-height: 0;
  display: flex; align-items: center; justify-content: center;
  padding: 32px 24px; }
.dsh-push-pickguide { display: flex; flex-direction: column;
  align-items: center; gap: 10px; max-width: 420px; text-align: center; }
.dsh-push-pickguide-title { font-size: 15px; font-weight: 600;
  color: var(--dsw-alias-label-primary); }
.dsh-push-pickguide-text { font-size: 12px; line-height: 18px;
  color: var(--dsw-alias-label-secondary); }
/* 大一号的按钮：比正文按钮高，hover/focus 与其它按钮一致。 */
.dsh-push-pickguide-btn { margin-top: 6px; height: 34px; padding: 0 20px;
  font-size: 13px; font-weight: 600; }
/* 有目录之后，面板自己占满剩余空间。 */
.dsh-push-pickguide-panel { flex: 1 1 auto; min-height: 0; display: flex; }
.dsh-push-pickguide-panel > * { flex: 1 1 auto; min-width: 0; }

/* 会话标题栏里的入口按钮：尺寸与宿主那排图标一致，避免显得突兀。 *//* 会话标题栏里的入口按钮：尺寸与宿主那排图标一致，避免显得突兀。 */
.dsh-push-headerbtn { display: inline-flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; flex: none; padding: 0; cursor: pointer;
  border-radius: 7px; border: 1px solid transparent; background: transparent;
  color: var(--dsw-alias-label-secondary); }
.dsh-push-headerbtn:hover { color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l1); }
/* ── npm 包卡片：与 repo 卡片同构（固定高度、描述两行、指标在底部） ── */
.dsh-push-pkgcard { display: flex; flex-direction: column; gap: 6px;
  min-height: 148px; padding: 12px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1); }
.dsh-push-pkgcard:hover { border-color: var(--dsw-alias-border-l3); }
.dsh-push-pkgcard--large { min-height: 168px; }
.dsh-push-pkgcard-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.dsh-push-pkgcard-name { flex: 1 1 auto; min-width: 0; font-size: 13px; font-weight: 600;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-pkgcard-meta { display: flex; align-items: center; gap: 5px;
  font-size: 11px; color: var(--dsw-alias-label-secondary); }
/* 描述是卡片里唯一会变化的部分，因此也限定两行并裁掉溢出，
 * 保证一排卡片永远等高。 */
.dsh-push-pkgcard-desc { flex: 1 1 auto; font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
  overflow: hidden; }
.dsh-push-pkgcard-metrics { display: flex; align-items: center; gap: 10px;
  font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-pkgcard-metric { display: inline-flex; align-items: center; gap: 4px; }
.dsh-push-pkgcard-actions { display: flex; align-items: center; gap: 6px;
  padding-top: 2px; }

/* ── npm 管理弹窗内部分页 ── */
.dsh-push-modal-tabs { flex: none; padding: 0 0 8px; }
.dsh-push-modal-page { display: flex; flex-direction: column; gap: 10px; }
.dsh-push-npm-versions { display: flex; flex-direction: column; gap: 1px;
  max-height: 300px; overflow: auto; }

/* npm 账号选择器：与 GitHub 面板的账号下拉同形，只是前面多一个 npm 标记 *//* npm 账号选择器：与 GitHub 面板的账号下拉同形，只是前面多一个 npm 标记 */
.dsh-push-npm-picker { display: inline-flex; align-items: center; gap: 4px;
  flex: none; min-width: 0; max-width: 150px; }
.dsh-push-npm-picker-select { max-width: 128px; height: 24px; font-size: 12px;
  padding: 0 4px; overflow: hidden; text-overflow: ellipsis; }

/* 初始化卡片 *//* 初始化卡片 */
.dsh-push-npm-init { display: flex; flex-direction: column; gap: 8px;
  padding: 10px 12px 12px; }

/* 打包审查：文件按体积倒序，等宽字体便于对齐路径 */
.dsh-push-npm-pack { display: flex; flex-direction: column; gap: 6px;
  padding: 4px 0 8px; }
.dsh-push-npm-packfiles { display: flex; flex-direction: column; gap: 1px;
  padding: 2px 0; max-height: 220px; overflow: auto; }
.dsh-push-npm-packfile { display: flex; align-items: baseline; gap: 10px;
  padding: 2px 2px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-npm-packfile:last-child { border-bottom: none; }
.dsh-push-npm-packfile > :first-child { flex: 1 1 auto; min-width: 0;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 11px; }
.dsh-push-npm-packfile > :last-child { flex: none;
  font-variant-numeric: tabular-nums; }

/* 包详情：事实行 / 安装命令 / 依赖名 + 依赖检查面板，统一一套视觉。 *//* 包详情：事实行 / 安装命令 / 依赖名 + 依赖检查面板，统一一套视觉。 *//* 包详情：事实行 / 安装命令 / 依赖名 + 依赖检查面板，统一一套视觉。 */
.dsh-push-npm-facts { display: flex; flex-wrap: wrap; gap: 6px;
  padding: 8px 0 6px; }
.dsh-push-npm-fact { display: inline-flex; align-items: baseline; gap: 5px;
  padding: 3px 8px; border-radius: 6px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-npm-fact-label { font-size: 10px;
  color: var(--dsw-alias-label-secondary); }
.dsh-push-npm-fact-value { font-size: 11px; font-weight: 600;
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums; }

.dsh-push-npm-install { display: flex; align-items: center; gap: 8px;
  padding: 6px 8px; margin: 2px 0 6px; border-radius: 7px;
  background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l1);
  overflow-x: auto; }
.dsh-push-npm-install code { flex: 1 1 auto; font-size: 11px;
  white-space: nowrap; color: var(--dsw-alias-label-primary); }

.dsh-push-npm-deplist { padding: 2px 0 8px; }
.dsh-push-npm-depnames { display: flex; flex-wrap: wrap; gap: 4px;
  padding-top: 4px; }

/* 依赖检查：名称 / 范围 / 最新 / 状态 四列，等宽数字对齐。 */
.dsh-push-npm-deps { display: flex; flex-direction: column; gap: 10px;
  padding: 6px 0 2px; }
.dsh-push-npm-depgroup-head { font-size: 10px; letter-spacing: 0.06em;
  text-transform: uppercase; color: var(--dsw-alias-label-secondary);
  padding: 4px 0 2px; }
.dsh-push-npm-dep { display: grid;
  grid-template-columns: minmax(0, 1.6fr) 78px 74px auto;
  align-items: center; gap: 8px; padding: 4px 2px;
  border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-npm-dep:last-child { border-bottom: none; }
.dsh-push-npm-dep-name { font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; }
.dsh-push-npm-dep-range { font-size: 10px;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-npm-dep-latest { font-size: 10px; text-align: right;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums; }

/* ── npm 包详情 ───────────────────────────────────────────────────── *//* ── npm 包详情 ───────────────────────────────────────────────────── *//* ── npm 包详情 ───────────────────────────────────────────────────── */
.dsh-push-npm-detail { display: flex; flex-direction: column; gap: 2px;
  padding: 6px 0 2px; flex-basis: 100%; }
.dsh-push-npm-version { display: flex; align-items: center; gap: 6px;
  font-size: 11px; color: var(--dsw-alias-label-secondary); }
/* ── 信息密度 ─────────────────────────────────────────────────────── */
.dsh-push-density-controls { display: flex; align-items: center; gap: 10px;
  flex-wrap: wrap; padding: 2px 0 4px; }
/* 滑杆自己也要跟着缩放，否则文字变大后它显得过细；但不要继承 zoom，
   它就在被缩放的根容器里，保持原生宽度即可。 */
.dsh-push-density-slider { flex: 1 1 160px; min-width: 120px; height: 18px;
  accent-color: var(--dsw-alias-brand-primary); cursor: pointer; }
.dsh-push-density-presets { display: flex; align-items: center; gap: 4px; }
.dsh-push-density-preset { font: inherit; font-size: 11px; cursor: pointer;
  padding: 3px 9px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); }
.dsh-push-density-preset:hover { color: var(--dsw-alias-label-primary); }
.dsh-push-density-preset.is-on { color: var(--dsw-alias-brand-primary);
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-2); }
.dsh-push-density-value { font-size: 11px;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums; }
/* ── repository cards ─────────────────────────────────────────────── */
.dsh-push-viewswitch { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dsh-push-repocards { display: grid; gap: 10px;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); align-items: stretch; }
.dsh-push-repocards--large { grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); }
/* A DEFINITE height per size. Without it, overflow:auto on the description
   has no box to scroll within, and the card would grow instead of scrolling.
   Both sizes are fixed so a grid of cards stays on a straight line. */
.dsh-push-repocard { display: flex; flex-direction: column; min-width: 0;
  height: 196px;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px; overflow: hidden; }
.dsh-push-repocard--large { height: 236px; }
.dsh-push-repocard-body { display: flex; flex-direction: column; gap: 6px;
  padding: 10px 11px 8px; flex: 1 1 auto; min-height: 0; min-width: 0; }
.dsh-push-repocard--large .dsh-push-repocard-body { padding: 12px 13px 10px; gap: 8px; }
.dsh-push-repocard-head { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-push-repocard-name { flex: 1 1 auto; min-width: 0; text-align: left; cursor: pointer;
  font: inherit; font-size: 12px; font-weight: 600; padding: 0; border: 0;
  background: transparent; color: var(--dsw-alias-label-primary);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-repocard-name:hover { color: var(--dsw-alias-brand-primary); }
.dsh-push-repocard--large .dsh-push-repocard-name { font-size: 13px; }
/* The ONLY scrolling region in a card. 'min-height: 0' is required for a flex
   child to scroll rather than stretch its parent; 'overscroll-behavior' stops
   a scroll inside the card from scrolling the page behind it. */
.dsh-push-repocard-descscroll { flex: 1 1 auto; min-height: 0;
  overflow-y: auto; overscroll-behavior: contain;
  /* Room for the scrollbar so the text does not shift when it appears. */
  scrollbar-gutter: stable; }
.dsh-push-repocard-descscroll::-webkit-scrollbar { width: 6px; }
.dsh-push-repocard-descscroll::-webkit-scrollbar-thumb {
  background: var(--dsw-alias-border-l2); border-radius: 3px; }
.dsh-push-repocard-desc { font-size: 11px; line-height: 16px;
  color: var(--dsw-alias-label-secondary);
  /* Full text, wrapped: no clamp, because the box scrolls instead. */
  white-space: pre-wrap; overflow-wrap: anywhere; }
.dsh-push-repocard-meta { display: flex; align-items: center; gap: 8px;
  font-size: 11px; color: var(--dsw-alias-label-secondary); min-width: 0; }
.dsh-push-repocard-branch { display: inline-flex; align-items: center; gap: 3px;
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-repocard-actions { display: flex; align-items: center; gap: 6px;
  padding: 0 11px 9px; }
.dsh-push-repocard--large .dsh-push-repocard-actions { padding: 0 13px 10px; }
/* Counts: one line, fixed height, so adding them cannot change a row's
   height (the list row must keep its original metrics). */
/* Metrics live OUTSIDE the scroller: fixed height, never shrinking, so they
   sit on the same line on every card in the grid. */
.dsh-push-repocard-stats { display: flex; align-items: center; gap: 10px;
  flex: none; height: 18px; font-size: 11px;
  color: var(--dsw-alias-label-secondary); }
/* One metric: icon and number side by side. 'font-variant-numeric' keeps the
   digits from jittering as counts change width. */
.dsh-push-metric { display: inline-flex; align-items: center; gap: 3px;
  height: 18px; line-height: 18px; white-space: nowrap; }
.dsh-push-metric-n { font-variant-numeric: tabular-nums; }
/* The list row keeps the exact height it had before metrics were added, so
   nothing below it shifts. */
.dsh-push-row-stats { display: inline-flex; align-items: center; gap: 8px;
  height: 16px; line-height: 16px; font-size: 11px; flex: none;
  color: var(--dsw-alias-label-secondary); }
.dsh-push-row-stats .dsh-push-metric { height: 16px; line-height: 16px; }
/* (.dsh-push-stat belongs to the overview grid and is defined near it.) */
.dsh-push-langbar { display: flex; height: 5px; width: 100%; flex: none;
  background: var(--dsw-alias-bg-layer-2); }
.dsh-push-langbar--empty { opacity: .4; }
.dsh-push-langseg { height: 100%; }
.dsh-push-langseg--rest { background: var(--dsw-alias-border-l2); }
.dsh-push-langlegend { display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
  font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-langlegend-item { display: inline-flex; align-items: center; gap: 3px; }
.dsh-push-langdot { width: 7px; height: 7px; border-radius: 50%; flex: none;
  background: var(--dsw-alias-brand-primary); }
/* ── release assets ───────────────────────────────────────────────── */
/* Two related release fields share a row on a wide dialog and stack when
   narrow, so neither gets squeezed to an unusable width. */
.dsh-push-fieldpair { display: grid; gap: 8px;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }
.dsh-push-assetdrop { display: flex; align-items: center; gap: 8px;
  padding: 8px 10px; border-radius: 7px; cursor: pointer;
  border: 1px dashed var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dsh-push-assetdrop:hover { border-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary); }
.dsh-push-assetlist { display: flex; flex-direction: column; gap: 4px; font-size: 11px; }
.dsh-push-assetrow { display: flex; align-items: center; gap: 6px; }

/* ── Cloudflare 模块 ───────────────────────────────────────────────── */
.dsh-push-cf-accounts { display: flex; flex-direction: column; gap: 8px; }
.dsh-push-acc-cards { display: flex; flex-direction: column; gap: 8px; }
.dsh-push-row-main { display: flex; align-items: center; gap: 8px; flex: 1 1 auto;
  min-width: 0; overflow: hidden; }
.dsh-push-row-main > * { min-width: 0; }
.dsh-push-cf-overview-grid { display: grid; grid-template-columns: repeat(3, 1fr);
  gap: 10px; padding: 4px 0 2px; }
.dsh-push-cf-overview-cell { display: flex; flex-direction: column; gap: 2px;
  padding: 12px 10px; border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px; background: var(--dsw-alias-bg-subtle); }
.dsh-push-cf-overview-value { font-size: 20px; font-weight: 700;
  color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dsh-push-cf-overview-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-cf-picker { display: flex; align-items: center; gap: 6px; }
.dsh-push-cf-picker .dsh-push-select { min-width: 150px; }
.dsh-push-cf-kind { font-size: 12px; color: var(--dsw-alias-label-secondary);
  padding: 4px 0 2px; }
.dsh-push-cf-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 11px; opacity: .8; padding-top: 2px; }
.dsh-push-cf-deploy-url { display: flex; align-items: center; gap: 6px;
  font-size: 11px; padding: 2px 0; }
.dsh-push-cf-deploy-url a { color: var(--dsw-alias-brand-primary); text-decoration: none;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-cf-deploy-url a:hover { text-decoration: underline; }
.dsh-push-cf-review { display: flex; flex-direction: column; gap: 8px; }

/* 设置页信息面板：多卡布局 */
.dsh-push-cf-dashboard { display: flex; flex-direction: column; gap: 10px; padding: 2px 0; }
.dsh-push-cf-stat-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.dsh-push-cf-stat { display: flex; flex-direction: column; gap: 2px; align-items: flex-start;
  padding: 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
  background: var(--dsw-alias-bg-subtle); cursor: pointer; text-align: left; }
.dsh-push-cf-stat:hover { border-color: var(--dsw-alias-brand-primary); }
.dsh-push-cf-stat-value { font-size: 18px; font-weight: 700;
  color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dsh-push-cf-stat-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dsh-push-cf-mini { display: flex; flex-direction: column; gap: 4px;
  padding-top: 6px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-cf-mini-head { display: flex; align-items: center; justify-content: space-between;
  gap: 8px; font-size: 11px; font-weight: 600;
  color: var(--dsw-alias-label-secondary); text-transform: uppercase;
  letter-spacing: 0.04em; }
.dsh-push-cf-zone-list, .dsh-push-cf-deploy-list { display: flex; flex-direction: column; gap: 3px; }
.dsh-push-cf-zone-row, .dsh-push-cf-deploy-row { display: flex; align-items: center; gap: 8px;
  font-size: 11px; padding: 2px 0; min-width: 0; }
.dsh-push-cf-zone-row > .dsh-push-mono, .dsh-push-cf-deploy-row > .dsh-push-mono {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-push-cf-usage-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.dsh-push-cf-usage-cell { display: flex; flex-direction: column; gap: 1px; }
.dsh-push-cf-usage-value { font-size: 15px; font-weight: 700;
  color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dsh-push-cf-usage-label { font-size: 10px; color: var(--dsw-alias-label-secondary); }
.dsh-push-cf-warn { font-size: 10px; opacity: .75; }
/* 左栏面板：可展开的资源项 */
.dsh-push-cf-item { display: flex; flex-direction: column; }
.dsh-push-cf-expand { display: inline-flex; align-items: center; justify-content: center;
  width: 16px; height: 16px; flex: none; padding: 0; border: 0; cursor: pointer;
  background: transparent; color: var(--dsw-alias-label-secondary); }
.dsh-push-cf-expand:hover { color: var(--dsw-alias-label-primary); }
.dsh-push-cf-sub { display: flex; flex-direction: column; gap: 5px;
  padding: 5px 0 8px 22px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.dsh-push-cf-sub-head { display: flex; align-items: center; gap: 8px;
  font-size: 11px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.dsh-push-cf-sub-head > span:first-child { flex: 1 1 auto; }
.dsh-push-cf-dnslist { display: flex; flex-direction: column; gap: 2px; }
.dsh-push-cf-dnsrow { display: flex; align-items: center; gap: 6px; font-size: 11px;
  padding: 2px 0; min-width: 0; }
.dsh-push-cf-dnsrow > .dsh-push-mono { overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; max-width: 38%; }
.dsh-push-cf-dnsrow > .dsh-push-hint { overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; max-width: 40%; }
.dsh-push-cf-dnsform { gap: 5px; padding: 6px 0; }
.dsh-push-cf-check { display: inline-flex; align-items: center; gap: 4px; font-size: 11px;
  color: var(--dsw-alias-label-secondary); }
.dsh-push-cf-actions { padding: 4px 0 6px; }
.dsh-push-cf-notice { color: var(--dsw-alias-state-success-primary); }
.dsh-push-cf-empty-state { display: flex; flex-direction: column; gap: 3px;
  padding: 6px 0; }
.dsh-push-cf-envhead { margin-top: 6px; }
.dsh-push-cf-envform { gap: 5px; padding: 6px 0; }
.dsh-push-cf-envlist { display: flex; flex-direction: column; gap: 2px; }
.dsh-push-cf-envrow { display: flex; align-items: center; gap: 6px; font-size: 11px;
  padding: 2px 0; min-width: 0; }
.dsh-push-cf-envrow > .dsh-push-mono { overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; }
.dsh-push-linklike { background: none; border: none; padding: 0; cursor: pointer;
  color: var(--dsw-alias-brand-primary); font-size: 11px; }
.dsh-push-linklike:hover { text-decoration: underline; }
`;

    /** One <style> element in document.head; no client.css route is owned here. */
    function injectStyles() {
      if (typeof document === 'undefined') return;
      const existing = document.getElementById(STYLE_ID);
      if (existing) {
        // 插件重载后样式表可能已经存在：必须把新内容写进去，
        // 否则「改了 CSS 却看不出变化」，只有整页刷新才生效。
        if (existing.textContent !== CSS) existing.textContent = CSS;
        return;
      }
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.dataset.dshGithubLink = '1';
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }

