    /* ──────────────────────────── HTTP helper ───────────────────────────── */

    /** CONTRACT §0 error codes → copy keys. */
    const ERROR_KEYS = {
      FORBIDDEN: 'errForbidden',
      BAD_REQUEST: 'errBadRequest',
      NOT_FOUND: 'errNotFound',
      NO_ACCOUNT: 'errNoAccount',
      UNAUTHORIZED: 'errUnauthorized',
      RATE_LIMITED: 'errRateLimited',
      NETWORK: 'errNetwork',
      GIT_MISSING: 'errGitMissing',
      GIT_FAILED: 'errGitFailed',
      NOT_A_REPO: 'errNotARepo',
      CONFLICT: 'errConflict',
      INTERNAL: 'errInternal',
    };

    /**
     * The single fetch seam: adds the CSRF header on non-GET, always sends
     * `content-type: application/json`, unwraps the `{ok,data|error}` envelope
     * and throws a Chinese Error on failure. Callers only see payload data.
     */
    async function api(ctx, path, options) {
      const opts = options || {};
      const method = opts.method || 'GET';
      const headers = { 'content-type': 'application/json' };
      if (method !== 'GET') headers['x-dsh-plugin'] = PLUGIN_ID;

      let response;
      try {
        response = await fetch(path, {
          method,
          headers,
          body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
          credentials: 'same-origin',
        });
      } catch (err) {
        // A rejected fetch means the request never reached the Host at all
        // (server down, offline, DNS). The Host's own NETWORK payload is a
        // DIFFERENT thing and is handled by the envelope branch below, where
        // its specific diagnosis is preserved instead of being replaced by
        // the generic sentence here.
        const netErr = new Error(t('errNetwork'));
        netErr.code = 'NETWORK';
        netErr.detail = err && err.message ? String(err.message) : '';
        throw netErr;
      }

      let payload = null;
      try {
        payload = await response.json();
      } catch (err) {
        payload = null;
      }

      if (!response.ok || !payload || payload.ok === false) {
        const info = payload && payload.error ? payload.error : null;
        const code = info && info.code ? info.code : 'HTTP_' + response.status;
        // The Host writes a specific, actionable Chinese message (it knows
        // whether it was a TLS failure, a missing scope, a rate limit, …).
        // Prefer THAT over the generic per-code label: replacing a precise
        // diagnosis with "网络请求失败，请检查网络连接" is what made a TLS
        // certificate error look like a dead connection. The generic label is
        // only a fallback for envelopes that carry no message.
        const hostMessage = info && typeof info.message === 'string' ? info.message.trim() : '';
        const message = hostMessage
          || (ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : t('unknownError'));
        const wrapped = new Error(message);
        wrapped.code = code;
        // Keep the label so a caller can show a short headline beside the
        // detailed sentence.
        wrapped.label = ERROR_KEYS[code] ? t(ERROR_KEYS[code]) : '';
        wrapped.status = info && info.status;
        throw wrapped;
      }
      return payload.data;
    }

