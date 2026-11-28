window.__ModuleLoader__.load({
  // Must equal package.json `name`: the loader keys client modules by package
  // name, so a mismatch registers the module under an id nobody resolves and
  // every surface vanishes while the Host half still reports active.
  id: 'dsh-devdock',
  factory: (require) => {
    'use strict';
    /**
     * Browser half of dsh-push.
     *
     * Three surfaces, all fed by CONTRACT.md over `/api/push`:
     *   A. `settings.section` id `push` — accounts card + contribution graph +
     *      notifications + repository management + connection settings.
     *   B. `sidebar.panellist` icon + `main` page key `push` — remote repos.
     *   C. `ctx.get('betterSidebar').registerTab(...)` — the workspace Git tab.
     *
     * The stylesheet is emitted inline (one <style> element in document.head)
     * because this deliverable owns no Host route to serve a client.css from.
     */
    const module = { exports: {} };
    const exports = module.exports;

    const React = require('react');
    const { useState, useEffect, useRef, useCallback } = React;
    const h = React.createElement;

    /** HTTP prefix every request goes through (CONTRACT §0). */
    const API = '/api/push';
    /** Value of the CSRF convention header on non-GET requests (CONTRACT §0). */
    const PLUGIN_ID = 'push';

    /** `/local/status` poll cadence while the sidebar tab is visible. */
    const STATUS_POLL_MS = 20000;
    /** Inline status line lifetime. */
    const TOAST_MS = 4000;
    /** Git graph geometry (one row per commit, one column per lane). */
    const ROW_H = 22;
    const LANE_W = 12;
    /**
     * A patch is capped at 200_000 chars by the host. Rendering that as React
     * elements would cost tens of thousands of spans, so the viewer stops at
     * this many lines and says so — the tail of a huge diff is never silently
     * dropped as if it were the whole change.
     */
    const DIFF_LINE_LIMIT = 4000;

    /** Contribution heatmap: 53 week columns over the trailing year. */
    const CONTRIB_WEEKS = 53;
    const CONTRIB_SKELETON = [0, 1, 2, 3, 4, 5, 6];
    /** GitHub's token page, linked when the calendar needs a wider scope. */
    const TOKEN_URL = 'https://github.com/settings/tokens';
    /** Rows shown in the settings-side repository manager. */
    const SIDE_REPO_LIMIT = 8;

    const STYLE_ID = 'dsh-push-style';

