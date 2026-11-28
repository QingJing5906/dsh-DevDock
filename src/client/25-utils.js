    /* ──────────────────────────── small utils ───────────────────────────── */

    function relativeTime(ts) {
      if (!ts) return '';
      const then = new Date(ts).getTime();
      if (!Number.isFinite(then)) return '';
      const diff = Date.now() - then;
      if (diff < 60000) return t('relJustNow');
      const minutes = Math.floor(diff / 60000);
      if (minutes < 60) return t('relMinutes', { n: minutes });
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return t('relHours', { n: hours });
      const days = Math.floor(hours / 24);
      if (days === 1) return t('relYesterday');
      if (days < 30) return t('relDays', { n: days });
      return new Date(then).toLocaleDateString();
    }

    /**
     * 复制到剪贴板，返回是否成功。
     *
     * 两条路径：`navigator.clipboard` 优先（仅安全上下文有），失败或不存在时
     * 退回 `textarea + execCommand`。**必须返回布尔值**——调用方拿它决定
     * 提示「已复制」还是「复制失败」，返回 undefined 会让每次复制都报失败。
     *
     * 注意：整个客户端是一个作用域，这里不能有同名的第二份定义——函数声明
     * 会整体提升，后定义的那份会静默覆盖这一份。`verify-client-fragments`
     * 里有专门的重名检查。
     *
     * @param {string} text
     * @returns {Promise<boolean>} 是否复制成功
     */
    async function copyText(text) {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch (err) {
        /* 落到下面的兜底路径 */
      }
      // 非安全上下文（或宿主禁了剪贴板 API）时的兜底：老办法仍然可用。
      try {
        if (typeof document === 'undefined') return false;
        const area = document.createElement('textarea');
        area.value = String(text);
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        const done = document.execCommand('copy');
        area.remove();
        return Boolean(done);
      } catch (err) {
        return false;
      }
    }

    /**
     * Bucket `/local/status.files` for display.
     *
     * A file is reported once with three independent flags, so a file that is
     * staged AND then edited again cannot appear in both lists. Priority is
     * conflict (it blocks everything) → untracked (it has no index entry) →
     * staged (it is what the next commit would take) → unstaged.
     */
    function groupFiles(files) {
      const groups = { staged: [], unstaged: [], untracked: [], conflicted: [] };
      for (const file of files || []) {
        if (file.conflicted) groups.conflicted.push(file);
        else if (file.untracked) groups.untracked.push(file);
        else if (file.staged) groups.staged.push(file);
        else groups.unstaged.push(file);
      }
      return groups;
    }

    function splitPatch(patch) {
      const lines = String(patch || '').split('\n');
      const shown = lines.slice(0, DIFF_LINE_LIMIT);
      return { lines: shown, folded: lines.length > shown.length };
    }

    /** Local-time `YYYY-MM-DD`; `toISOString` would shift the day in UTC+8. */
    function dateKey(date) {
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      return date.getFullYear() + '-' + month + '-' + day;
    }

    /**
     * 53 columns of 7 days, ending on the newest day GitHub returned (or today
     * when the response is empty). Rows are weekdays with Sunday on top.
     */
    function buildContributionWeeks(days) {
      const counts = new Map();
      let newest = 0;
      for (const day of days || []) {
        const key = String((day && day.date) || '');
        if (!key) continue;
        counts.set(key, Number(day.count) || 0);
        const stamp = new Date(key + 'T00:00:00').getTime();
        if (Number.isFinite(stamp) && stamp > newest) newest = stamp;
      }

      const anchor = new Date(newest || Date.now());
      anchor.setHours(0, 0, 0, 0);
      anchor.setDate(anchor.getDate() - anchor.getDay()); // Sunday of that week

      const weeks = [];
      for (let w = CONTRIB_WEEKS - 1; w >= 0; w -= 1) {
        const column = [];
        for (let d = 0; d < 7; d += 1) {
          const date = new Date(anchor.getTime());
          date.setDate(date.getDate() - w * 7 + d);
          const key = dateKey(date);
          column.push({ date: key, count: counts.get(key) || 0 });
        }
        weeks.push(column);
      }
      return weeks;
    }

    /** Count → intensity step, matching the five CSS opacity levels. */
    function contributionLevel(count) {
      if (!count) return 0;
      if (count <= 3) return 1;
      if (count <= 6) return 2;
      if (count <= 9) return 3;
      return 4;
    }

    /**
     * Notification `type` → copy key. The host forwards GitHub's own strings,
     * which are capitalised ('Issue', 'PullRequest', 'Discussion', 'Release').
     */
    const NOTIFICATION_TYPES = {
      issue: 'noteIssue',
      pullrequest: 'notePr',
      pull_request: 'notePr',
      discussion: 'noteDiscussion',
      release: 'noteRelease',
      commit: 'noteCommit',
      checksuite: 'noteCommit',
      comment: 'noteComment',
    };

    function notificationLabel(type) {
      const raw = String(type || '').replace(/[-\s]/g, '').toLowerCase();
      const key = NOTIFICATION_TYPES[raw];
      return key ? t(key) : t('noteOther');
    }

    /** `owner/name` whichever shape the host used for the repository field. */
    function notificationRepo(item) {
      if (!item) return '';
      if (item.repo) return String(item.repo);
      if (item.repository) return String(item.repository);
      if (item.owner && item.name) return item.owner + '/' + item.name;
      if (item.owner && item.repoName) return item.owner + '/' + item.repoName;
      return '';
    }

