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

    /* ────────────────────────────── copy ────────────────────────────────── */

    const MESSAGES = {
      zh: {
        /* generic */
        cancel: '取消',
        confirm: '确认',
        close: '关闭',
        refresh: '刷新',
        loading: '加载中…',
        busy: '处理中…',
        unknownError: '未知错误',

        /* settings — accounts */
        accountSection: '账号',
        current: '当前',
        remove: '移除',
        confirmRemove: '确认移除',
        confirmRemoveInline: '再点一次移除',
        addAccountNew: '添加新账号',
        addAccountHint: '支持 Personal Access Token，或设备码登录',
        tokenPlaceholder: 'ghp_... 或 github_pat_...',
        tokenAdd: '添加',
        tokenHint: '该令牌需要 repo 权限；同一账号再次添加会覆盖旧令牌',
        scopeUnknown: '权限未知',
        deviceLogin: '使用设备码登录',
        deviceHint: '需要先在下方填写 OAuth Client ID',
        deviceOpenHint: '在浏览器打开以下地址，并输入设备码：',
        deviceWaiting: '正在等待浏览器授权…',
        deviceExpired: '设备码已过期，请重新发起',
        deviceDone: '设备码登录成功',
        cancelDevice: '停止等待',
        copyCode: '复制设备码',
        copied: '已复制',
        copyFailed: '复制失败',

        /* settings — contributions */
        contribTitle: '贡献图',
        contribTotal: '最近一年 {n} 次贡献',
        contribCell: '{n} 次提交',
        contribToken: '去生成带 read:user 权限的令牌',

        /* settings — notifications */
        notifTitle: '最近消息',
        notifEmpty: '暂无未读消息',
        notifRead: '标记已读',
        noteIssue: 'Issue',
        notePr: 'PR',
        noteDiscussion: '讨论',
        noteRelease: '发布',
        noteCommit: '提交',
        noteComment: '评论',
        noteOther: '通知',

        /* settings — repositories */
        sideRepos: '仓库管理',
        openAll: '查看全部',
        sideReposTruncated: '仅显示最近 {n} 个仓库',

        /* settings — connection */
        // 齿轮里现在既有连接参数也有信息密度，叫「设置」才找得到。
      connSection: '设置',
        oauthClientId: 'OAuth Client ID',
        oauthClientIdHint: '留空则无法使用设备码登录',
        gitPath: 'Git 路径',
        gitPathPlaceholder: '留空则使用系统 git',
        defaultRemote: '默认远端',
        defaultRemotePlaceholder: 'origin',
        showPrivate: '显示私有仓库',
        save: '保存',
        saved: '已保存',
        gitVersion: 'git 版本',
        gitMissing: '未检测到 git',

        /* repos page */
        pageTitle: 'GitHub 仓库',
        pageSearchPlaceholder: '搜索仓库…',
        filterAll: '全部',
        filterPrivate: '私有',
        repoNew: '新建仓库',
        repoName: '仓库名',
        repoPrivate: '私有仓库',
      repoPublic: '公开仓库',
      repoNonePrivate: '该账号下没有私有仓库',
      repoNonePublic: '该账号下没有公开仓库',
        repoDesc: '描述（可选）',
        repoCreate: '创建',
        repoLoadMore: '加载更多',
        repoOpen: '在浏览器打开',
        repoClone: '复制 clone 地址',
        repoBranches: '分支',
        repoNoAccount: '先到 设置 › GitHub 添加账号',
        repoDelete: '删除',
        repoDeleteConfirm: '确认删除',
        repoDeleteWarn: '删除会永久移除 GitHub 上的该仓库，无法撤销。需要令牌具备 delete_repo 权限。',
        repoEmpty: '没有匹配的仓库',
        repoNoRepos: '该账号下没有仓库',
        repoPrivateBadge: '私有',
        repoDefaultBranch: '默认分支',
        repoUpdated: '更新于',
        repoNoDetail: '未取到分支信息',
        repoSwitchLabel: '切换账号',
        repoNoLogin: '未登录',

        /* repository management dialog (§3c) */
        manageTitle: '仓库管理',
        manageOpen: '管理仓库',
        manageLoading: '正在读取仓库信息…',
        manageRefresh: '重新读取',
        tabOverview: '概览',
        tabBranches: '分支',
        tabSettings: '设置',
        tabReleases: '发布',
        tabCollaborators: '协作者',
        tabWebhooks: 'Webhook',
        statStars: '星标',
        statForks: '复刻',
        statWatchers: '关注',
        statIssues: '开放 issue',
        statPRs: '开放 PR',
        statSize: '体积',
        statLanguage: '语言',
        statLicense: '许可证',
        statCreated: '创建于',
        statUpdated: '更新于',
        statPushed: '最后推送',
        sizeKb: '{n} KB',
        sizeMb: '{n} MB',
        manageNoValue: '—',
        manageTopics: 'Topics',
        manageTopicsEmpty: '还没有 topics',
        topicPlaceholder: '添加 topic 后回车',
        topicAdd: '添加',
        topicRemove: '移除该 topic',
        manageHomepage: '主页',
        manageNoHomepage: '未设置主页',
        manageWarnings: '以下信息未能完整读取：',
        manageBranchesEmpty: '该仓库没有分支',
        branchDefault: '默认',
        branchProtected: '受保护',
        branchSetDefault: '设为默认',
        branchProtect: '保护',
        branchUnprotect: '取消保护',
        branchRename: '重命名',
        branchRenameApply: '确定',
        branchDelete: '删除',
        branchDeleteConfirm: '确认删除分支',
        branchDeleteWarn: '删除远端分支无法撤销，本地分支不受影响。',
        branchNameRequired: '分支名不能为空',
        branchDefaultProtected: '默认分支不能删除',
        manageSettingsSaved: '仓库设置已保存',
        fieldRequired: '请填写必填字段',
        fieldDescription: '描述',
        fieldHomepage: '主页地址',
        fieldPrivate: '私有仓库',
        fieldPrivateHint: '切换可见性会改变仓库地址的访问权限',
        fieldArchived: '已归档',
        fieldArchivedHint: '归档后仓库变为只读，不能推送',
        fieldDefaultBranch: '默认分支',
        saveSettings: '保存设置',
        dangerZone: '危险操作',
        dangerRename: '重命名仓库',
        dangerRenameHint: '旧链接会被 GitHub 重定向，但本地远端需要手动更新。',
        dangerRenameField: '新名称',
        dangerTransfer: '转移仓库',
        dangerTransferHint: '原所有者将失去管理权限，Webhook、协作者与 Actions 配置可能失效。',
        dangerTransferField: '新所有者',
        dangerDelete: '删除仓库',
        dangerDeleteHint: '永久移除 GitHub 上的该仓库，无法撤销。需要 delete_repo 权限。',
        confirmTypeName: '输入 {name} 以确认',
        confirmNameMismatch: '名称不匹配，请输入完整仓库名 {name}',
        releaseNew: '新建发布',
        releaseTag: '标签',
        releaseName: '发布标题',
        releaseBody: '发布说明',
        releaseDraft: '草稿',
        releasePrerelease: '预发布',
        releaseCreate: '创建',
        releaseEdit: '编辑',
        releaseSave: '保存',
        releaseDelete: '删除',
        releaseDeleteConfirm: '确认删除发布',
        releaseEmpty: '还没有发布',
        releaseTagRequired: '请填写标签名',
        releaseDraftBadge: '草稿',
        releasePreBadge: '预发布',
        releaseCreatedAt: '发布于',
        collaboratorsEmpty: '没有协作者',
        collaboratorsAdd: '添加协作者',
        collaboratorsUser: 'GitHub 用户名',
        collaboratorsPermission: '权限',
        collaboratorsRemove: '移除',
        collaboratorsRemoveConfirm: '确认移除',
        collaboratorsRoleAdmin: '管理员',
        collaboratorsRoleWrite: '写入',
        collaboratorsRoleRead: '只读',
        webhooksEmpty: '没有 Webhook',
        webhookActive: '启用',
        webhookInactive: '停用',
        webhookEvents: '{n} 个事件',
        fieldNullWarning: '该项当前不可用',
        manageClosed: '仓库已删除，弹窗已关闭',

        /* push target picker (§3b) */
        pickerLocalGroup: '本地远端',
        pickerGithubGroup: 'GitHub 仓库',
        pickerPlaceholder: '搜索或选择推送目标…',
        pickerSearching: '搜索中…',
        pickerSearchPlaceholder: '键入以搜索 GitHub 仓库',
        pickerNoMatch: '没有匹配的仓库',
        pickerNoLocal: '本地没有远端',
        pickerNoGithub: '该账号下没有仓库',
        pickerClear: '清除选择',
        pickerPrivate: '私有',
        pickerPublic: '公开',
        pickerSelectedLocal: '本地远端',
        pickerSelectedGithub: 'GitHub 仓库',
        pickerTarget: '推送目标',
        pickerMemory: '上次推送到 {name}',
        pickerNoTarget: '未选择推送目标，将使用默认远端',

        /* workspace tab */
        tabTitle: 'GitHub',
      viewList: "列表",
      viewCard: "卡片",
      viewSizeSmall: "小",
      viewSizeLarge: "大",
      repoPublicBadge: "公开",
      repoNoDescription: "暂无简介",
      langTitle: "语言构成",
      langEmpty: "暂无语言数据",
      accountOpenProfile: "打开 GitHub 主页",
      assetTitle: "发布附件",
      assetUpload: "上传文件",
      assetDrop: "选择或拖入文件",
      assetUploading: "上传中…",
      assetUploaded: "已上传",
      assetEmpty: "还没有附件",
      assetTooLarge: "文件超过 200 MB，无法上传",
      assetHint: "附件会附加到这条发布上，例如构建产物、安装包",
      releaseTarget: "目标提交",
      releaseTargetHint: "留空则使用默认分支的最新提交",
      releaseBranchPick: "选择分支或标签",
      assetDelete: "删除附件",
      assetDeleteConfirm: "确认删除",
      assetSizeKb: "{n} KB",
      releaseFrom: "发版自",
      releaseFromHint: "选一个分支、标签或填写提交 SHA；留空则用默认分支最新提交",
      tabPickInclude: "包含",
      tabPickExclude: "排除",
      tabPickHint: "是否包含在本次提交中",
      rvAgentAsked: "Agent 请求",
      rvAgentAskedHint: "这次审查由智能体发起，需要你确认审查项后才会执行",
      densityTitle: "信息密度",
      densityHint: "调整字号与间距，四个界面同时生效；拖动滑杆可无级调节。",
      density_small: "小",
      density_medium: "中",
      density_large: "大",
      npmSection: "npm",
      npmReadOnly: "账号与包",
      npmTokenPlaceholder: "粘贴 npm Granular Access Token",
      npmAdd: "添加账号",
      npmCurrent: "当前",
      npmSwitch: "切换",
      npmRemove: "移除",
      npmNoPackages: "还没有读取到包（令牌需要是 read-only 或 read-write）",
      npmVersionCount: "共 {n} 个版本",
      npmLatest: "latest",
      npmDeprecated: "已废弃",
      platformSwitch: "切换",
      platformSwitchTo: "切换平台",
      npmDepsTitle: "工作区依赖",
      npmDepsSummary: "共 {total} 个 · {outdated} 个有更新",
      npmDepsNoCwd: "当前没有工作区目录。",
      npmDepsReading: "正在读取 package.json 并比对线上版本…",
      npmDepsEmpty: "这个 package.json 里没有依赖。",
      npmDepOutdated: "有更新",
      npmDepCurrent: "已最新",
      npmDepUnknown: "读取失败",
      npmDepGroupOutdated: "可更新",
      npmDepGroupCurrent: "已是最新",
      npmDepGroupFailed: "读取失败",
      npmFactVersions: "版本",
      npmFactSize: "体积",
      npmFactFiles: "文件",
      npmFactLicense: "许可",
      npmFactDeps: "依赖",
      npmCopyInstall: "复制安装命令",
      npmDepsOfLatest: "最新版依赖",
      npmAccountSection: "npm 账号",
      npmNoAccountHint: "在设置里添加一个 Granular Access Token",
      npmAddSave: "保存",
      npmAddAccount: "添加 npm 账号",
      npmTokenClassic: "Classic 令牌",
      npmTokenGranular: "Granular 令牌",
      npmSearchPlaceholder: "搜索 npm 包，回车确认",
      npmSearchAction: "搜索",
      npmSearchResult: "搜索「{q}」· {n} 个结果",
      npmSearchEmpty: "没有找到匹配的包",
      npmMineTitle: "我维护的包",
      npmNeedLogin: "还没有登录 npm，可在 设置 › npm 里添加令牌。",
      npmPackagesSection: "我的包",
      npmProjectTitle: "这个项目",
      npmPkgName: "包名",
      npmPkgVersion: "版本",
      npmPreflightTitle: "发布前自检",
      npmPreflightOk: "可以发布",
      npmPreflightBlocked: "有阻断项",
      npmInitTitle: "创建 package.json",
      npmInitHint: "这个目录还没有 package.json。填个包名就能开始，之后可以继续改。",
      npmInitNamePlaceholder: "包名（小写，可留空用目录名）",
      npmInitAction: "创建",
      npmPackTitle: "打包",
      npmPackSummary: "共 {n} 个文件 · {size}",
      npmPackFiles: "文件",
      npmPackSize: "压缩后",
      npmPackUnpacked: "解压后",
      npmPackMore: "还有 {n} 个较小的文件未显示",
      npmPackAction: "生成压缩包",
      npmPacked: "已生成 {file}",
      npmPublishHint: "发布会读取这个目录的 package.json，版本号取自其中的 version。",
      npmOtpPlaceholder: "6 位验证码",
      npmPublishAction: "发布到 npm",
      npmPublished: "已发布 {name}@{version}",
      npmAccountSwitch: "npm 账号",
      npmTabOverview: "概览",
      npmTabVersions: "版本",
      npmTabPublish: "发布",
      npmUpdated: "更新于",
      npmNoDate: "无日期",
      npmNoDescription: "暂无简介",
      npmNotMine: "他人包",
      npmDistTags: "dist-tags",
      npmPublishTag: "发布标签",
      npmPublishNeedWorkspace: "需要先选择一个工作区目录才能发布。",
      npmPublishVersionNote: "将发布的版本：{version}（取自 package.json）",
      npmPublishConfirm: "确认发布",
      headerPickDir: "选择目录",
      headerNeedDirTitle: "先选一个目录",
      headerNeedDirText: "DevDock 要管理这个目录里的 Git 仓库和 npm 项目，所以需要一个工作目录。选过之后会记住。",
      headerPickDirBig: "选择目录",
      headerClearDir: "清除",
      npmReviewTitle: "发布前审查",
      npmReviewHint: "先检查即将发布的包内容，再决定是否发布。规则扫描（敏感信息）始终执行，模型审查可选。",
      npmReviewOpen: "发布前审查",
      npmReviewFindings: "问题",
      npmReviewBlockerCount: "阻断项",
      npmReviewBlocker: "存在阻断级问题。仍可发布，但请确认这些内容确实要公开。",
      npmNoDirYet: "还没有选择目录",
      npmChangeDir: "换目录",
      npmReviewHintShort: "发布前先检查包内容",
      npmReviewSummary: "{n} 个问题（{b} 个阻断）",
      npmReviewResultTitle: "审查结果",
      npmReviewNeedDir: "请先在上方选择一个目录，审查需要读取包内容。",
      npmReviewRunningTitle: "正在审查",
      npmReviewStep1: "已读取 npm 将要打包的文件",
      npmReviewStep2: "规则扫描：敏感信息、空包、README、体积",
      npmReviewStep3Rules: "正在整理结果",
      npmReviewStep3Model: "正在调用模型审查（{model}）",
      npmReviewElapsed: "已用时 {s} 秒",
      npmReviewWaitHint: "可以直接关掉这个窗口，结果不会丢失。",
      npmReviewSlowHint: "模型审查通常需要 10–60 秒，取决于包的大小和模型速度。",
      rvRunningFooter: "审查进行中，请稍候…",
      pjReviewTitle: "项目审查",
      pjScope: "审查范围",
      pjScopeGit: "Git 未提交改动",
      pjScopeNpm: "npm 包内容",
      pjNeedDir: "还没有选择目录，审查需要读取项目文件。",
      pjRun: "开始审查",
      pjReviewRunning: "正在审查项目",
      pjStepGit: "收集 git 未提交改动",
      pjStepNpm: "收集 npm 包内容",
      pjStepModel: "调用模型审查（{model}）",
      pjStepRules: "整理规则扫描结果",
      pjWaitHint: "一次审查覆盖 git 与 npm 两部分，结果按来源标注。可以关掉窗口，结果不会丢失。",
      pjReviewResult: "审查结果",
      pjSkipped: "已跳过：",
      pjChooseHint: "勾选要处理的问题",
      pjChooseAll: "全选",
      pjChooseNone: "取消全选",
      pjChosen: "已选 {n} 项",
      pjCopyPrompt: "复制修复提示词",
      pjCopied: "已复制",
      pjViewResult: "查看结果",
      rvTitle: "推送前审查",
      rvClose: "关闭",
      rvSettings: "设置",
      rvModel: "模型配置",
      rvNoModels: "宿主未提供模型配置",
      rvEffort: "思考强度",
      rvEffortDefault: "默认",
      rvPresets: "审查项",
      rvCustom: "自定义",
      rvCustomPrompt: "自定义提示词",
      rvCustomPlaceholder: "补充你想让审查额外注意的内容…",
      rvSavePreset: "存档为预设",
      rvSavePresetTitle: "给这条提示词起个名字",
      rvSave: "保存",
      rvClear: "清空",
      rvCancel: "取消",
      rvNext: "下一步",
      rvSelected: "已选 {n} 项审查",
      rvSelectionEmpty: "尚未选择审查项",
      rvConfirmTitle: "确认审查",
      rvConfirmModel: "模型",
      rvConfirmEffort: "思考强度",
      rvConfirmFiles: "本次审查涉及 {n} 个文件",
      rvConfirmFilesHint: "点击展开",
      rvConfirmFeatures: "将使用的审查项",
      rvConfirmCustomChip: "自定义提示词",
      rvBack: "返回配置",
      rvStart: "开始审查",
      rvRunning: "审查中…",
      rvRunningWith: "正在使用 {model} 审查",
      rvResult: "审查结果",
      rvRerun: "重新审查",
      rvDone: "关闭",
      rvNoFindings: "未发现问题",
      rvDegraded: "本次只执行了规则检查，未调用模型。",
      rvTruncated: "改动较多，超出部分未送审。",
      rvStagedOnly: "只审查已暂存内容",
      rvMaxFiles: "最大文件数",
      rvIncludeUntracked: "包含未跟踪文件",
      rvApproxFiles: "约 {n} 个文件",
      rvAgentReview: "Agent 审查",
      rvBlockedBadge: "审查发现阻断级问题",
      rvFileSkipped: "未送审",
      rvSeverityBlocker: "阻断",
      rvSeverityHigh: "高",
      rvSeverityMedium: "中",
      rvSeverityLow: "低",
      rvSeverityInfo: "提示",
      rvPresetSaved: "已存档",
      rvDeletePreset: "删除这条预设",
        tabDesc: '当前工作区的版本状态、Git 树与推送',
        tabNoRemote: '未关联远端',
        tabDetached: '分离 HEAD',
        tabChanges: '改动',
        tabStaged: '已暂存',
        tabUnstaged: '未暂存',
        tabUntracked: '未跟踪',
        tabConflicted: '冲突',
        tabGraph: 'Git 图',
        tabEmptyLog: '还没有提交记录',
        tabNoFiles: '没有文件改动',
        tabCommit: '提交',
        tabPush: '推送',
        tabPull: '拉取',
        tabFetch: '抓取',
        tabReset: '撤回',
        tabBranch: '分支',
        tabTag: '标签',
        tabCommitMessage: '提交信息',
        tabCommitMessagePlaceholder: '这次改了什么',
        tabIncludeFiles: '包含在本次提交中',
        tabStage: '暂存',
        tabUnstage: '取消暂存',
        tabStageHint: '决定提交时是否包含该文件（Host 的提交接口按文件暂存）',
        tabCommitAndPush: '提交并推送',
        tabCommitOnly: '仅提交',
        tabRemote: '远端',
        tabBranchName: '分支名',
        tabForce: '强制推送',
        tabForceWarn: '强制推送会用本地历史覆盖远端，可能丢弃他人的提交。',
        tabRebase: '以 rebase 方式合并',
        tabPrune: '清理远端已删除的分支',
        tabResetMode: '撤回方式',
        tabModeSoft: 'soft — 仅移动 HEAD，改动保留在暂存区',
        tabModeMixed: 'mixed — 移动 HEAD 并重置暂存区，工作区保留',
        tabModeHard: 'hard — 丢弃全部未提交改动（不可恢复）',
        tabTargetRef: '目标 ref',
        tabHardWarn: 'hard 会丢弃工作区改动且不可恢复，请输入「确认」继续。',
        tabConfirmWord: '确认',
        tabNewBranch: '新建分支',
        tabFrom: '起点（留空则用当前 HEAD）',
        tabCheckout: '检出',
        tabTagName: '标签名',
        tabTagRef: '目标 ref',
        tabPushTag: '同时推送标签',
        tabRestore: '还原',
        tabRestoreConfirm: '确认还原',
        tabRestoreHint: '再次点击即丢弃该文件的工作区改动',
        tabInitTitle: '初始化仓库',
        tabInitName: '仓库名',
        tabInitPrivate: '私有仓库',
        tabInitPrivateHint: '私有',
        tabInitRemote: '同时创建 GitHub 远端',
        tabInitRemoteName: '远端名',
        tabCreateRepo: '创建 Git 仓库',
        tabInitSubmit: '创建仓库',
        tabNoCwd: '无法确定当前工作区路径',
        tabNotRepo: '当前目录还不是 Git 仓库',
        tabCheckoutAction: '检出',
        tabRevert: '反向提交',
        tabCopySha: '复制 sha',
        tabTagHere: '打标签',
        tabResetHere: '在此撤回',
        tabDone: '{label}完成',
        tabOutput: '输出',
        tabDiffTruncated: 'diff 过长，仅显示前 {n} 行',
        tabDiffFolded: 'diff 已折叠其余行',
        tabPickAtLeastOne: '请至少选择一个文件',
        tabMessageRequired: '请填写提交信息',
        tabBranchRequired: '请填写分支名',
        tabTagRequired: '请填写标签名',
        tabInitNameRequired: '请填写仓库名',
        tabNotGitReady: '未找到 git，请先在 设置 › GitHub 配置 git 路径',
        tabTagList: '已有标签',
        tabBranchList: '本地分支',
        tabNoTags: '没有标签',

        /* workspace tab — 关联远端 (POST /local/remote, GET /local/remotes) */
        remoteLinkCta: '关联远端',
        remoteChangeCta: '更换远端',
        remoteUnlinked: '未关联远端',
        remoteUnlinkedHint: '这个仓库还没有远端，推送前先关联一个。',
        remoteLinkedHint: '当前远端 {name} → {url}',
        remoteName: '远端名',
        remoteUrl: '远端地址',
        remoteUrlPlaceholder: 'https://github.com/owner/repo.git 或 git@github.com:owner/repo.git',
        remotePickGithub: 'GitHub 仓库选择',
        remotePickGithubHint: '选中后会填入该仓库的 https 地址',
        remoteManual: '手动粘贴地址',
        remoteNameRequired: '请填写远端名',
        remoteUrlRequired: '请填写远端地址',
        remoteSaveAction: '保存远端',
        remoteListTitle: '已有远端',

        /* workspace tab — 推送指定版本号 */
        pushVersionSource: '版本来源',
        pushVersionBranch: '当前分支',
        pushVersionCommit: '指定提交',
        pushVersionTag: '指定标签',
        pushCommitSearch: '搜索或输入提交 sha',
        pushCommitEmpty: '没有匹配的提交',
        pushSourceRequired: '请选择或填写要推送的提交 / 标签',
        pushTagPick: '选择标签',
        pushTargetBranchRequired: '推送指定版本时必须填写目标分支（git 不能把提交推到隐式目标）',
        pushRefspec: '将推送',
        pushRefspecHint: '{source} → {remote}/{branch}',
        pushRefspecNoBranch: '{source} → {remote}（远端默认分支）',
        pushThisVersion: '推送此版本',
        pushForgetMemory: '忘记记忆',
        pushForgetMemoryHint: '清除当前分支记住的推送目标',
        pushMemoryForgotten: '已清除推送目标记忆',

        /* workspace tab — 暂存 */
        stashTitle: '暂存',
        stashHint: '把工作区改动收进 stash，之后可恢复',
        stashMessage: '暂存说明（可选）',
        stashIncludeUntracked: '包含未跟踪文件',
        stashCreate: '暂存',
        stashList: '暂存列表',
        stashEmpty: '没有暂存记录',
        stashPop: '恢复',
        stashPopHint: '恢复该暂存并从列表中移除',

        /* workspace tab — 合并 */
        mergeTitle: '合并',
        mergeHint: '把某个分支、标签或提交合并进当前分支',
        mergeRef: '要合并的分支 / 标签 / 提交',
        mergeRun: '合并',
        mergeConflicts: '合并产生冲突，解决后请重新提交',

        /* workspace tab — 删除分支 */
        branchDeleteAction: '删除',
        branchDeleteConfirmAction: '确认删除',
        branchDeleteForce: '强制删除',
        branchDeleteForceConfirm: '确认强制删除',
        branchDeleteNotMerged: '该分支还没有完全合并；确认后可强制删除，会丢弃它的提交。',

        /* workspace tab — 更多操作 / 危险操作 */
        tabMore: '更多操作',
        moreDangerZone: '危险操作',
        discardAllTitle: '清空工作区',
        discardAllHint: '丢弃全部未提交改动（含未跟踪文件），不可恢复。',
        discardAllArm: '清空工作区',
        discardAllConfirm: '输入「确认」后才可执行',
        discardAllTypeWord: '请输入「{word}」后继续',

        /* relative time */
        relJustNow: '刚刚',
        relMinutes: '{n} 分钟前',
        relHours: '{n} 小时前',
        relYesterday: '昨天',
        relDays: '{n} 天前',

        /* Cloudflare */
        cfSection: 'Cloudflare',
        cfAuthGlobal: 'Global API Key（全权限，免勾选）',
        cfAuthToken: 'API Token（可细粒度）',
        cfAuthGlobalShort: 'Global API Key',
        cfAuthTokenShort: 'API Token',
        cfTokenPlaceholder: '粘贴 Cloudflare API Token',
        cfKeyPlaceholder: 'cfk_... 或旧版十六进制',
        cfEmailPlaceholder: 'Cloudflare 账户邮箱',
        cfGlobalHint: 'Global API Key 拥有账户全部权限，只需邮箱 + Key，不用逐个勾选。在 My Profile › API Tokens 页底部「Global API Key」处点 View 获取（新版以 cfk_ 开头）。',
        cfAdd: '添加账号',
        cfCurrent: '当前',
        cfSwitch: '切换',
        cfRemove: '移除',
        cfTokenHint: 'Token 需含 Account:Read、Workers Scripts:Edit、Pages:Edit、Zone:Read 等权限组',
        cfTokenPage: '去 Cloudflare 生成 Token',
        cfNoAccountHint: '在设置里添加一个 API Token 或 Global API Key',
        cfOverviewTitle: '项目概览',
        cfOverviewPages: 'Pages 项目',
        cfOverviewWorkers: 'Workers',
        cfOverviewZones: '域名',
        cfOverviewLoading: '正在读取概览…',
        cfSelectAccount: '选择账户',
        cfSelectAccountHint: '一个凭据可能属于多个账户，选一个作为当前账户',
        cfProjectsTitle: 'Pages 项目',
        cfWorkersTitle: 'Workers',
        cfZonesTitle: '域名',
        cfOpenDash: '在控制台打开',
        cfEmpty: '没有数据',
        cfNeedAccount: '请先登录 Cloudflare 账号',
        cfNoAccountLong: '在 设置 › DevDock › Cloudflare 里添加一个 API Token 或 Global API Key。',
        cfNewProject: '新建项目',
        cfNewProjectHint: '项目名会成为 <名称>.pages.dev 的默认站点；之后可在控制台绑定自定义域名。',
        cfProjectName: '项目名',
        cfCreate: '创建',
        cfDelete: '删除',
        cfDeleteConfirm: '确认删除',
        cfDeployTitle: '部署',
        cfDetecting: '正在探测目录…',
        cfDetectPages: '识别为 Pages 静态站点',
        cfDetectWorker: '识别为 Worker 项目',
        cfDetectNone: '这个目录既不是 Pages 静态产物，也不是 Worker 项目',
        cfNeedDir: '先选一个目录',
        cfNeedDirHint: '部署需要读取这个目录里的产物或 Worker 源码。可以在上方「选择目录」里指定。',
        cfPickProject: '选择 Pages 项目…',
        cfBranchOptional: '分支（可选，留空用生产分支）',
        cfDeployAction: '部署',
        cfDeploying: '部署中…',
        cfDeployedPages: 'Pages 部署完成',
        cfDeployedWorker: 'Worker 部署完成',
        cfDeployUrl: '访问地址',
        cfDeployOpenDash: '在控制台查看',
        cfReviewOpen: '部署前审查',
        cfReviewHint: '先检查即将上传的文件，再决定是否部署。规则扫描（敏感信息）始终执行，模型审查可选。',
        cfReviewBlocker: '存在阻断级问题。仍可部署，但请确认这些内容确实要公开。',
        cfReviewNone: '未发现明显问题',
        cfNeedWorker: '请填写 Worker 名',
        cfSource: '关联仓库',
        cfBranch: '分支',
        cfOverviewRoutes: '路由',
        cfEnvTitle: '环境变量',
        cfEnvAdd: '添加',
        cfEnvKey: '键名（如 API_KEY）',
        cfEnvValue: '值',
        cfEnvSecret: '作为密钥保存',
        cfEnvPlain: '普通',
        cfEnvEmpty: '还没有环境变量',
        cfEnvSaved: '环境变量已保存',
        cfSave: '保存',
        cfEdit: '编辑',
        cfDnsEdit: '编辑 DNS 记录',
        cfDnsNew: '新增 DNS 记录',
        cfDnsUpdated: 'DNS 记录已更新',
        cfDeployments: '部署历史',
        cfNoDeployments: '还没有部署记录',
        cfZoneStatus: '域名状态',
        cfZonePendingCount: '{n} 个待生效',
        cfRecentDeployments: '最近部署',
        cfDeploySkipped: '跳过',
        cfDeployOk: '成功',
        cfUsageTitle: '用量',
        cfUsageHint: '近 24 小时',
        cfUsageWorkerRequests: 'Worker 请求',
        cfUsageWorkerErrors: 'Worker 错误',
        cfUsagePagesRequests: 'Pages 函数',
        cfPartialWarn: '部分信息未读取',
        cfPanelTitle: 'Cloudflare 资源',
        cfRoutesTitle: '路由',
        cfAddRoute: '新增路由',
        cfRouteScript: 'Worker 名',
        cfRoutePattern: '路由 pattern（如 example.com/*）',
        cfNoRoutes: '还没有 Worker 路由',
        cfRouteAdded: '路由已新增',
        cfZoneActions: '域名操作',
        cfPurgeCache: '清缓存',
        cfDevModeOnShort: '开发模式：开',
        cfDevModeOffShort: '开发模式：关',
        cfDevModeOn: '开发模式已开启',
        cfDevModeOff: '开发模式已关闭',
        cfCachePurged: '缓存已清除',
        cfAddDns: '新增 DNS',
        cfDnsName: '记录名（@ 或子域）',
        cfDnsContent: '内容（IP / 目标 / 文本）',
        cfDnsProxied: '走 Cloudflare 代理',
        cfDnsAdded: 'DNS 记录已新增',
        cfDnsDeleted: 'DNS 记录已删除',
        cfNoDns: '这个域名没有 DNS 记录',
        cfProxied: '已代理',
        cfExpand: '展开部署历史',
        cfExpandDns: '展开 DNS 记录',
        cfCollapse: '收起',
        cfRollback: '回滚',
        cfRolledBack: '已回滚到该部署',
        cfCreated: '已创建',
        cfDeleted: '已删除',
        cfNoDeployment: '还没有部署',
        cfCreateWorker: '新建 Worker 项目',
        cfNothingToDo: '文件已存在，未做改动',
        cfCreateWorkerHint: '在当前目录生成 wrangler.toml 与入口文件，之后可直接部署。',
        cfWorkerNameLabel: 'Worker 名',
        cfWorkerInit: '生成项目文件',
        cfWorkerInited: '已生成 Worker 项目文件',
        cfLinkWorker: '关联 Worker',
        cfNotAProject: '当前目录不是 Pages 静态产物，也不是 Worker 项目',
        cfNotAProjectHint: '可以在下面新建一个 Worker 项目，或先构建前端产物再部署。',

        gitDirPick: '选择目录',
        gitDirChange: '更换目录',
        gitDirReset: '跟随会话',
        gitDirPicked: '已指定',
        gitDirNone: '未选择目录',
        tabNotRepoHint: '如果 Git 仓库在子目录里，可以用「选择目录」直接指过去。',

        /* contract error codes */
        errForbidden: '请求被拒绝（缺少插件校验头）',
        errBadRequest: '请求参数不正确',
        errNotFound: '未找到目标',
        errNoAccount: '尚未添加 GitHub 账号',
        errUnauthorized: '账号凭据失效或权限不足，请重新登录',
        errRateLimited: '触发 GitHub 频率限制，请稍后再试',
        errNetwork: '网络请求失败，请检查网络连接',
        errGitMissing: '未找到 git 可执行文件，请在设置中填写 git 路径',
        errGitFailed: 'Git 命令执行失败',
        errNotARepo: '当前目录不是 Git 仓库',
        errConflict: '存在待解决的冲突',
        errInternal: '插件内部错误',
      },
      en: {
        cancel: 'Cancel',
        confirm: 'Confirm',
        close: 'Close',
        refresh: 'Refresh',
        loading: 'Loading…',
        busy: 'Working…',
        unknownError: 'Unknown error',

        accountSection: 'Accounts',
        current: 'Current',
        remove: 'Remove',
        confirmRemove: 'Confirm remove',
        confirmRemoveInline: 'Click again to remove',
        addAccountNew: 'Add an account',
        addAccountHint: 'Use a personal access token, or sign in with a device code',
        tokenPlaceholder: 'ghp_... or github_pat_...',
        tokenAdd: 'Add',
        tokenHint: 'The token needs repo scope; adding the same account again replaces its token',
        scopeUnknown: 'Scopes unknown',
        deviceLogin: 'Sign in with device code',
        deviceHint: 'Requires an OAuth Client ID below',
        deviceOpenHint: 'Open this address in a browser and enter the code:',
        deviceWaiting: 'Waiting for browser authorisation…',
        deviceExpired: 'The device code expired — start again',
        deviceDone: 'Device sign-in succeeded',
        cancelDevice: 'Stop waiting',
        copyCode: 'Copy code',
        copied: 'Copied',
        copyFailed: 'Copy failed',

        contribTitle: 'Contributions',
        contribTotal: '{n} contributions in the last year',
        contribCell: '{n} commits',
        contribToken: 'Create a token with read:user scope',

        notifTitle: 'Recent notifications',
        notifEmpty: 'No unread notifications',
        notifRead: 'Mark as read',
        noteIssue: 'Issue',
        notePr: 'PR',
        noteDiscussion: 'Discussion',
        noteRelease: 'Release',
        noteCommit: 'Commit',
        noteComment: 'Comment',
        noteOther: 'Notification',

        sideRepos: 'Repositories',
        openAll: 'View all',
        sideReposTruncated: 'Showing the {n} most recent repositories',

        connSection: 'Settings',
        oauthClientId: 'OAuth Client ID',
        oauthClientIdHint: 'Leave empty to disable device sign-in',
        gitPath: 'Git path',
        gitPathPlaceholder: 'Empty uses git from PATH',
        defaultRemote: 'Default remote',
        defaultRemotePlaceholder: 'origin',
        showPrivate: 'Show private repositories',
        save: 'Save',
        saved: 'Saved',
        gitVersion: 'git version',
        gitMissing: 'git not found',

        pageTitle: 'GitHub repositories',
        pageSearchPlaceholder: 'Search repositories…',
        filterAll: 'All',
        filterPrivate: 'Private',
        repoNew: 'New repository',
        repoName: 'Name',
        repoPrivate: 'Private',
      repoPublic: 'Public',
      repoNonePrivate: 'No private repositories for this account',
      repoNonePublic: 'No public repositories for this account',
        repoDesc: 'Description (optional)',
        repoCreate: 'Create',
        repoLoadMore: 'Load more',
        repoOpen: 'Open in browser',
        repoClone: 'Copy clone URL',
        repoBranches: 'Branches',
        repoNoAccount: 'Add an account under Settings › GitHub first',
        repoDelete: 'Delete',
        repoDeleteConfirm: 'Confirm delete',
        repoDeleteWarn: 'This permanently removes the repository on GitHub and cannot be undone. The token needs delete_repo scope.',
        repoEmpty: 'No matching repositories',
        repoNoRepos: 'This account has no repositories',
        repoPrivateBadge: 'Private',
        repoDefaultBranch: 'Default branch',
        repoUpdated: 'Updated',
        repoNoDetail: 'No branch information',
        repoSwitchLabel: 'Switch account',
        repoNoLogin: 'Not signed in',

        manageTitle: 'Manage repository',
        manageOpen: 'Manage repository',
        manageLoading: 'Reading repository…',
        manageRefresh: 'Reload',
        tabOverview: 'Overview',
        tabBranches: 'Branches',
        tabSettings: 'Settings',
        tabReleases: 'Releases',
        tabCollaborators: 'Collaborators',
        tabWebhooks: 'Webhooks',
        statStars: 'Stars',
        statForks: 'Forks',
        statWatchers: 'Watchers',
        statIssues: 'Open issues',
        statPRs: 'Open PRs',
        statSize: 'Size',
        statLanguage: 'Language',
        statLicense: 'License',
        statCreated: 'Created',
        statUpdated: 'Updated',
        statPushed: 'Last push',
        sizeKb: '{n} KB',
        sizeMb: '{n} MB',
        manageNoValue: '—',
        manageTopics: 'Topics',
        manageTopicsEmpty: 'No topics yet',
        topicPlaceholder: 'Type a topic and press Enter',
        topicAdd: 'Add',
        topicRemove: 'Remove this topic',
        manageHomepage: 'Homepage',
        manageNoHomepage: 'No homepage set',
        manageWarnings: 'Some information could not be read:',
        manageBranchesEmpty: 'This repository has no branches',
        branchDefault: 'Default',
        branchProtected: 'Protected',
        branchSetDefault: 'Set as default',
        branchProtect: 'Protect',
        branchUnprotect: 'Unprotect',
        branchRename: 'Rename',
        branchRenameApply: 'Apply',
        branchDelete: 'Delete',
        branchDeleteConfirm: 'Confirm delete',
        branchDeleteWarn: 'Deleting a remote branch cannot be undone; local branches are unaffected.',
        branchNameRequired: 'A branch name is required',
        branchDefaultProtected: 'The default branch cannot be deleted',
        manageSettingsSaved: 'Repository settings saved',
        fieldRequired: 'This field is required',
        fieldDescription: 'Description',
        fieldHomepage: 'Homepage',
        fieldPrivate: 'Private',
        fieldPrivateHint: 'Changing visibility changes who can reach the repository',
        fieldArchived: 'Archived',
        fieldArchivedHint: 'An archived repository is read-only and cannot be pushed to',
        fieldDefaultBranch: 'Default branch',
        saveSettings: 'Save settings',
        dangerZone: 'Danger zone',
        dangerRename: 'Rename repository',
        dangerRenameHint: 'Old links are redirected by GitHub, but local remotes must be updated by hand.',
        dangerRenameField: 'New name',
        dangerTransfer: 'Transfer repository',
        dangerTransferHint: 'The current owner loses admin rights; webhooks, collaborators and Actions may break.',
        dangerTransferField: 'New owner',
        dangerDelete: 'Delete repository',
        dangerDeleteHint: 'Permanently removes the repository on GitHub. Needs delete_repo scope.',
        confirmTypeName: 'Type {name} to confirm',
        confirmNameMismatch: 'Name does not match — type the full repository name {name}',
        releaseNew: 'New release',
        releaseTag: 'Tag',
        releaseName: 'Release title',
        releaseBody: 'Release notes',
        releaseDraft: 'Draft',
        releasePrerelease: 'Pre-release',
        releaseCreate: 'Create',
        releaseEdit: 'Edit',
        releaseSave: 'Save',
        releaseDelete: 'Delete',
        releaseDeleteConfirm: 'Confirm delete',
        releaseEmpty: 'No releases yet',
        releaseTagRequired: 'A tag name is required',
        releaseDraftBadge: 'Draft',
        releasePreBadge: 'Pre-release',
        releaseCreatedAt: 'Released',
        collaboratorsEmpty: 'No collaborators',
        collaboratorsAdd: 'Add collaborator',
        collaboratorsUser: 'GitHub username',
        collaboratorsPermission: 'Permission',
        collaboratorsRemove: 'Remove',
        collaboratorsRemoveConfirm: 'Confirm remove',
        collaboratorsRoleAdmin: 'Admin',
        collaboratorsRoleWrite: 'Write',
        collaboratorsRoleRead: 'Read',
        webhooksEmpty: 'No webhooks',
        webhookActive: 'Active',
        webhookInactive: 'Disabled',
        webhookEvents: '{n} events',
        fieldNullWarning: 'This section is currently unavailable',
        manageClosed: 'Repository deleted — the dialog was closed',

        pickerLocalGroup: 'Local remotes',
        pickerGithubGroup: 'GitHub repositories',
        pickerPlaceholder: 'Search or pick a push target…',
        pickerSearching: 'Searching…',
        pickerSearchPlaceholder: 'Type to search GitHub repositories',
        pickerNoMatch: 'No matching repository',
        pickerNoLocal: 'No local remotes',
        pickerNoGithub: 'This account has no repositories',
        pickerClear: 'Clear selection',
        pickerPrivate: 'Private',
        pickerPublic: 'Public',
        pickerSelectedLocal: 'Local remote',
        pickerSelectedGithub: 'GitHub repo',
        pickerTarget: 'Push target',
        pickerMemory: 'Last pushed to {name}',
        pickerNoTarget: 'No target picked — the default remote will be used',

        tabTitle: 'GitHub',
      viewList: "List",
      viewCard: "Cards",
      viewSizeSmall: "Small",
      viewSizeLarge: "Large",
      repoPublicBadge: "Public",
      repoNoDescription: "No description",
      langTitle: "Languages",
      langEmpty: "No language data",
      accountOpenProfile: "Open GitHub profile",
      assetTitle: "Release assets",
      assetUpload: "Upload file",
      assetDrop: "Choose or drop a file",
      assetUploading: "Uploading…",
      assetUploaded: "Uploaded",
      assetEmpty: "No assets yet",
      assetTooLarge: "The file exceeds 200 MB",
      assetHint: "Assets are attached to this release, e.g. build output or installers",
      releaseTarget: "Target commit",
      releaseTargetHint: "Leave blank to use the default branch tip",
      releaseBranchPick: "Pick a branch or tag",
      assetDelete: "Delete",
      assetDeleteConfirm: "Confirm",
      assetSizeKb: "{n} KB",
      releaseFrom: "Release from",
      releaseFromHint: "A branch, tag, or commit SHA; blank uses the default branch tip",
      tabPickInclude: "Include",
      tabPickExclude: "Exclude",
      tabPickHint: "Include this file in the next commit",
      rvAgentAsked: "Agent request",
      rvAgentAskedHint: "The agent asked for this review; nothing runs until you confirm the items",
      densityTitle: "Information density",
      densityHint: "Scales text and spacing across all four surfaces; drag for continuous adjustment.",
      density_small: "Small",
      density_medium: "Medium",
      density_large: "Large",
      npmSection: "npm",
      npmReadOnly: "Accounts and packages",
      npmTokenPlaceholder: "Paste an npm Granular Access Token",
      npmAdd: "Add account",
      npmCurrent: "Current",
      npmSwitch: "Switch",
      npmRemove: "Remove",
      npmNoPackages: "No packages read yet (the token needs read access)",
      npmVersionCount: "{n} versions",
      npmLatest: "latest",
      npmDeprecated: "deprecated",
      platformSwitch: "Switch",
      platformSwitchTo: "Switch platform",
      npmDepsTitle: "Workspace dependencies",
      npmDepsSummary: "{total} total · {outdated} with updates",
      npmDepsNoCwd: "No workspace directory.",
      npmDepsReading: "Reading package.json and checking the registry…",
      npmDepsEmpty: "This package.json declares no dependencies.",
      npmDepOutdated: "Update",
      npmDepCurrent: "Current",
      npmDepUnknown: "Failed",
      npmDepGroupOutdated: "Can update",
      npmDepGroupCurrent: "Up to date",
      npmDepGroupFailed: "Failed",
      npmFactVersions: "Versions",
      npmFactSize: "Size",
      npmFactFiles: "Files",
      npmFactLicense: "License",
      npmFactDeps: "Deps",
      npmCopyInstall: "Copy install",
      npmDepsOfLatest: "Latest dependencies",
      npmAccountSection: "npm accounts",
      npmNoAccountHint: "Add a Granular Access Token in Settings",
      npmAddSave: "Save",
      npmAddAccount: "Add npm account",
      npmTokenClassic: "Classic token",
      npmTokenGranular: "Granular token",
      npmSearchPlaceholder: "Search npm packages, Enter to run",
      npmSearchAction: "Search",
      npmSearchResult: "“{q}” · {n} results",
      npmSearchEmpty: "No matching packages",
      npmMineTitle: "Packages I maintain",
      npmNeedLogin: "Not signed in to npm. Add a token in Settings › npm.",
      npmPackagesSection: "My packages",
      npmProjectTitle: "This project",
      npmPkgName: "Name",
      npmPkgVersion: "Version",
      npmPreflightTitle: "Publish preflight",
      npmPreflightOk: "Ready to publish",
      npmPreflightBlocked: "Blocked",
      npmInitTitle: "Create package.json",
      npmInitHint: "This directory has no package.json yet. Enter a name to start.",
      npmInitNamePlaceholder: "Package name (lowercase, blank = folder name)",
      npmInitAction: "Create",
      npmPackTitle: "Pack",
      npmPackSummary: "{n} files · {size}",
      npmPackFiles: "Files",
      npmPackSize: "Tarball",
      npmPackUnpacked: "Unpacked",
      npmPackMore: "{n} smaller files not shown",
      npmPackAction: "Build tarball",
      npmPacked: "Created {file}",
      npmPublishHint: "Publishing reads this directory's package.json; the version comes from its version field.",
      npmOtpPlaceholder: "6-digit code",
      npmPublishAction: "Publish to npm",
      npmPublished: "Published {name}@{version}",
      npmAccountSwitch: "npm account",
      npmTabOverview: "Overview",
      npmTabVersions: "Versions",
      npmTabPublish: "Publish",
      npmUpdated: "Updated",
      npmNoDate: "No date",
      npmNoDescription: "No description",
      npmNotMine: "Not mine",
      npmDistTags: "dist-tags",
      npmPublishTag: "Publish tag",
      npmPublishNeedWorkspace: "Select a workspace directory before publishing.",
      npmPublishVersionNote: "Version to publish: {version} (from package.json)",
      npmPublishConfirm: "Confirm publish",
      headerPickDir: "Choose folder",
      headerNeedDirTitle: "Choose a folder first",
      headerNeedDirText: "DevDock works with the Git repositories and npm projects inside a folder. Your choice is remembered.",
      headerPickDirBig: "Choose folder",
      headerClearDir: "Clear",
      npmReviewTitle: "Pre-publish review",
      npmReviewHint: "Review what will be published before it goes out. Secret scanning always runs; model review is optional.",
      npmReviewOpen: "Pre-publish review",
      npmReviewFindings: "Findings",
      npmReviewBlockerCount: "Blockers",
      npmReviewBlocker: "Blocking issues found. You can still publish, but make sure this content is meant to be public.",
      npmNoDirYet: "No folder selected",
      npmChangeDir: "Change",
      npmReviewHintShort: "Check the package before publishing",
      npmReviewSummary: "{n} findings ({b} blockers)",
      npmReviewResultTitle: "Review results",
      npmReviewNeedDir: "Choose a folder above first — the review reads the package contents.",
      npmReviewRunningTitle: "Reviewing",
      npmReviewStep1: "Read the files npm will pack",
      npmReviewStep2: "Rule scan: secrets, empty package, README, size",
      npmReviewStep3Rules: "Collecting results",
      npmReviewStep3Model: "Asking the model ({model})",
      npmReviewElapsed: "{s}s elapsed",
      npmReviewWaitHint: "You can close this dialog — the result is kept.",
      npmReviewSlowHint: "Model review usually takes 10–60 seconds depending on package size and model speed.",
      rvRunningFooter: "Review in progress…",
      pjReviewTitle: "Project review",
      pjScope: "Scope",
      pjScopeGit: "Uncommitted Git changes",
      pjScopeNpm: "npm package contents",
      pjNeedDir: "No folder selected — the review reads project files.",
      pjRun: "Start review",
      pjReviewRunning: "Reviewing the project",
      pjStepGit: "Collecting uncommitted Git changes",
      pjStepNpm: "Collecting npm package contents",
      pjStepModel: "Asking the model ({model})",
      pjStepRules: "Collecting rule-scan results",
      pjWaitHint: "One review covers both git and npm; findings are labelled by source. You can close this dialog — the result is kept.",
      pjReviewResult: "Review results",
      pjSkipped: "Skipped:",
      pjChooseHint: "Select findings to act on",
      pjChooseAll: "Select all",
      pjChooseNone: "Clear",
      pjChosen: "{n} selected",
      pjCopyPrompt: "Copy fix prompt",
      pjCopied: "Copied",
      pjViewResult: "View results",
      rvTitle: "Pre-push review",
      rvClose: "Close",
      rvSettings: "Settings",
      rvModel: "Model",
      rvNoModels: "The host provides no model configuration",
      rvEffort: "Reasoning effort",
      rvEffortDefault: "Default",
      rvPresets: "Review checks",
      rvCustom: "Custom",
      rvCustomPrompt: "Custom prompt",
      rvCustomPlaceholder: "Anything else the review should watch for…",
      rvSavePreset: "Save as preset",
      rvSavePresetTitle: "Name this prompt",
      rvSave: "Save",
      rvClear: "Clear",
      rvCancel: "Cancel",
      rvNext: "Next",
      rvSelected: "{n} checks selected",
      rvSelectionEmpty: "No checks selected",
      rvConfirmTitle: "Confirm review",
      rvConfirmModel: "Model",
      rvConfirmEffort: "Reasoning effort",
      rvConfirmFiles: "Reviewing {n} files",
      rvConfirmFilesHint: "Click to expand",
      rvConfirmFeatures: "Checks that will run",
      rvConfirmCustomChip: "Custom prompt",
      rvBack: "Back",
      rvStart: "Start review",
      rvRunning: "Reviewing…",
      rvRunningWith: "Reviewing with {model}",
      rvResult: "Review result",
      rvRerun: "Review again",
      rvDone: "Close",
      rvNoFindings: "No problems found",
      rvDegraded: "Only the rule-based pass ran; no model was called.",
      rvTruncated: "The diff was large; the remainder was not reviewed.",
      rvStagedOnly: "Only staged changes",
      rvMaxFiles: "Max files",
      rvIncludeUntracked: "Include untracked files",
      rvApproxFiles: "about {n} files",
      rvAgentReview: "Agent review",
      rvBlockedBadge: "The review found blocking issues",
      rvFileSkipped: "skipped",
      rvSeverityBlocker: "Blocker",
      rvSeverityHigh: "High",
      rvSeverityMedium: "Medium",
      rvSeverityLow: "Low",
      rvSeverityInfo: "Info",
      rvPresetSaved: "Saved",
      rvDeletePreset: "Delete this preset",
        tabDesc: 'Version state, Git tree and push for the current workspace',
        tabNoRemote: 'No remote linked',
        tabDetached: 'Detached HEAD',
        tabChanges: 'Changes',
        tabStaged: 'Staged',
        tabUnstaged: 'Unstaged',
        tabUntracked: 'Untracked',
        tabConflicted: 'Conflicted',
        tabGraph: 'Git graph',
        tabEmptyLog: 'No commits yet',
        tabNoFiles: 'No changed files',
        tabCommit: 'Commit',
        tabPush: 'Push',
        tabPull: 'Pull',
        tabFetch: 'Fetch',
        tabReset: 'Reset',
        tabBranch: 'Branch',
        tabTag: 'Tag',
        tabCommitMessage: 'Commit message',
        tabCommitMessagePlaceholder: 'What changed',
        tabIncludeFiles: 'Include in this commit',
        tabStage: 'Stage',
        tabUnstage: 'Unstage',
        tabStageHint: 'Whether the commit includes this file (the host stages per file on commit)',
        tabCommitAndPush: 'Commit and push',
        tabCommitOnly: 'Commit only',
        tabRemote: 'Remote',
        tabBranchName: 'Branch',
        tabForce: 'Force push',
        tabForceWarn: 'A force push overwrites remote history and can discard other people’s commits.',
        tabRebase: 'Rebase when pulling',
        tabPrune: 'Prune deleted remote branches',
        tabResetMode: 'Reset mode',
        tabModeSoft: 'soft — move HEAD only, keep changes staged',
        tabModeMixed: 'mixed — move HEAD and reset the index, keep the worktree',
        tabModeHard: 'hard — discard every uncommitted change (irreversible)',
        tabTargetRef: 'Target ref',
        tabHardWarn: 'hard discards worktree changes irreversibly. Type the confirmation word to continue.',
        tabConfirmWord: 'CONFIRM',
        tabNewBranch: 'Create branch',
        tabFrom: 'Start point (empty uses HEAD)',
        tabCheckout: 'Check out',
        tabTagName: 'Tag name',
        tabTagRef: 'Target ref',
        tabPushTag: 'Also push the tag',
        tabRestore: 'Discard',
        tabRestoreConfirm: 'Confirm discard',
        tabRestoreHint: 'Click again to discard this file’s worktree changes',
        tabInitTitle: 'Initialise repository',
        tabInitName: 'Repository name',
        tabInitPrivate: 'Private',
        tabInitPrivateHint: 'Private',
        tabInitRemote: 'Also create the GitHub remote',
        tabInitRemoteName: 'Remote name',
        tabCreateRepo: 'Create Git repository',
        tabInitSubmit: 'Create repository',
        tabNoCwd: 'Cannot determine the workspace path',
        tabNotRepo: 'This directory is not a Git repository yet',
        tabCheckoutAction: 'Check out',
        tabRevert: 'Revert',
        tabCopySha: 'Copy sha',
        tabTagHere: 'Tag here',
        tabResetHere: 'Reset here',
        tabDone: '{label} done',
        tabOutput: 'Output',
        tabDiffTruncated: 'Diff too long — showing the first {n} lines',
        tabDiffFolded: 'Diff folded',
        tabPickAtLeastOne: 'Pick at least one file',
        tabMessageRequired: 'Enter a commit message',
        tabBranchRequired: 'Enter a branch name',
        tabTagRequired: 'Enter a tag name',
        tabInitNameRequired: 'Enter a repository name',
        tabNotGitReady: 'git was not found — set its path under Settings › GitHub',
        tabTagList: 'Tags',
        tabBranchList: 'Local branches',
        tabNoTags: 'No tags',

        remoteLinkCta: 'Link a remote',
        remoteChangeCta: 'Change remote',
        remoteUnlinked: 'No remote linked',
        remoteUnlinkedHint: 'This repository has no remote yet — link one before pushing.',
        remoteLinkedHint: 'Remote {name} → {url}',
        remoteName: 'Remote name',
        remoteUrl: 'Remote URL',
        remoteUrlPlaceholder: 'https://github.com/owner/repo.git or git@github.com:owner/repo.git',
        remotePickGithub: 'Pick a GitHub repository',
        remotePickGithubHint: 'Selecting one fills in that repository’s https URL',
        remoteManual: 'Paste a URL manually',
        remoteNameRequired: 'Enter a remote name',
        remoteUrlRequired: 'Enter a remote URL',
        remoteSaveAction: 'Save remote',
        remoteListTitle: 'Existing remotes',

        pushVersionSource: 'Version to push',
        pushVersionBranch: 'Current branch',
        pushVersionCommit: 'Specific commit',
        pushVersionTag: 'Specific tag',
        pushCommitSearch: 'Search or type a commit sha',
        pushCommitEmpty: 'No matching commit',
        pushSourceRequired: 'Pick or type the commit / tag to push',
        pushTagPick: 'Pick a tag',
        pushTargetBranchRequired: 'A target branch is required to push a specific version (git cannot push a commit to an implicit destination)',
        pushRefspec: 'Will push',
        pushRefspecHint: '{source} → {remote}/{branch}',
        pushRefspecNoBranch: '{source} → {remote} (remote default branch)',
        pushThisVersion: 'Push this version',
        pushForgetMemory: 'Forget memory',
        pushForgetMemoryHint: 'Clear the push target remembered for this branch',
        pushMemoryForgotten: 'Remembered push target cleared',

        stashTitle: 'Stash',
        stashHint: 'Park working-tree changes in a stash and restore them later',
        stashMessage: 'Stash message (optional)',
        stashIncludeUntracked: 'Include untracked files',
        stashCreate: 'Stash',
        stashList: 'Stashes',
        stashEmpty: 'No stashes',
        stashPop: 'Restore',
        stashPopHint: 'Restore this stash and drop it from the list',

        mergeTitle: 'Merge',
        mergeHint: 'Merge a branch, tag or commit into the current branch',
        mergeRef: 'Branch / tag / commit to merge',
        mergeRun: 'Merge',
        mergeConflicts: 'The merge produced conflicts — resolve them and commit again',

        branchDeleteAction: 'Delete',
        branchDeleteConfirmAction: 'Confirm delete',
        branchDeleteForce: 'Force delete',
        branchDeleteForceConfirm: 'Confirm force delete',
        branchDeleteNotMerged: 'This branch is not fully merged; a forced delete discards its commits.',

        tabMore: 'More',
        moreDangerZone: 'Danger zone',
        discardAllTitle: 'Clear the working tree',
        discardAllHint: 'Discards every uncommitted change, untracked files included. Irreversible.',
        discardAllArm: 'Clear working tree',
        discardAllConfirm: 'Type the word before this can run',
        discardAllTypeWord: 'Type "{word}" to continue',

        relJustNow: 'just now',
        relMinutes: '{n} min ago',
        relHours: '{n} h ago',
        relYesterday: 'yesterday',
        relDays: '{n} d ago',

        cfSection: 'Cloudflare',
        cfAuthGlobal: 'Global API Key (full access)',
        cfAuthToken: 'API Token (scoped)',
        cfAuthGlobalShort: 'Global API Key',
        cfAuthTokenShort: 'API Token',
        cfTokenPlaceholder: 'Paste a Cloudflare API Token',
        cfKeyPlaceholder: 'cfk_... or legacy hex',
        cfEmailPlaceholder: 'Cloudflare account email',
        cfGlobalHint: 'A Global API Key carries every account permission — just email + key. Get it under My Profile › API Tokens, bottom section (new keys start with cfk_).',
        cfAdd: 'Add account',
        cfCurrent: 'Current',
        cfSwitch: 'Switch',
        cfRemove: 'Remove',
        cfTokenHint: 'The token needs Account:Read, Workers Scripts:Edit, Pages:Edit, Zone:Read and similar permission groups',
        cfTokenPage: 'Create a token on Cloudflare',
        cfNoAccountHint: 'Add a Cloudflare API Token or Global API Key in Settings',
        cfOverviewTitle: 'Project overview',
        cfOverviewPages: 'Pages projects',
        cfOverviewWorkers: 'Workers',
        cfOverviewZones: 'Zones',
        cfOverviewLoading: 'Reading overview…',
        cfSelectAccount: 'Choose account',
        cfSelectAccountHint: 'A credential can belong to several accounts — pick the current one',
        cfProjectsTitle: 'Pages projects',
        cfWorkersTitle: 'Workers',
        cfZonesTitle: 'Zones',
        cfOpenDash: 'Open in dashboard',
        cfEmpty: 'No data',
        cfNeedAccount: 'Sign in to Cloudflare first',
        cfNoAccountLong: 'Add a Cloudflare API Token or Global API Key under Settings › DevDock › Cloudflare.',
        cfNewProject: 'New project',
        cfNewProjectHint: 'The name becomes the default <name>.pages.dev site; add a custom domain in the dashboard later.',
        cfProjectName: 'Project name',
        cfCreate: 'Create',
        cfDelete: 'Delete',
        cfDeleteConfirm: 'Confirm delete',
        cfDeployTitle: 'Deploy',
        cfDetecting: 'Detecting folder…',
        cfDetectPages: 'Detected a Pages static site',
        cfDetectWorker: 'Detected a Worker project',
        cfDetectNone: 'This folder is neither a Pages static build nor a Worker project',
        cfNeedDir: 'Choose a folder first',
        cfNeedDirHint: 'Deploying reads the build output or Worker source from this folder. Use Choose folder above.',
        cfPickProject: 'Pick a Pages project…',
        cfBranchOptional: 'Branch (optional, defaults to production)',
        cfDeployAction: 'Deploy',
        cfDeploying: 'Deploying…',
        cfDeployedPages: 'Pages deployment finished',
        cfDeployedWorker: 'Worker deployment finished',
        cfDeployUrl: 'URL',
        cfDeployOpenDash: 'Open in dashboard',
        cfReviewOpen: 'Pre-deploy review',
        cfReviewHint: 'Review the files that would be uploaded before deploying. Secret scanning always runs; model review is optional.',
        cfReviewBlocker: 'Blocking issues found. You can still deploy, but make sure this content is meant to be public.',
        cfReviewNone: 'No problems found',
        cfNeedWorker: 'Enter a Worker name',
        cfSource: 'Linked repo',
        cfBranch: 'Branch',
        cfOverviewRoutes: 'Routes',
        cfEnvTitle: 'Environment variables',
        cfEnvAdd: 'Add',
        cfEnvKey: 'Key (e.g. API_KEY)',
        cfEnvValue: 'Value',
        cfEnvSecret: 'Store as secret',
        cfEnvPlain: 'plain',
        cfEnvEmpty: 'No environment variables yet',
        cfEnvSaved: 'Environment variable saved',
        cfSave: 'Save',
        cfEdit: 'Edit',
        cfDnsEdit: 'Edit DNS record',
        cfDnsNew: 'New DNS record',
        cfDnsUpdated: 'DNS record updated',
        cfDeployments: 'Deployments',
        cfNoDeployments: 'No deployments yet',
        cfZoneStatus: 'Zone status',
        cfZonePendingCount: '{n} pending',
        cfRecentDeployments: 'Recent deployments',
        cfDeploySkipped: 'skipped',
        cfDeployOk: 'ok',
        cfUsageTitle: 'Usage',
        cfUsageHint: 'last 24h',
        cfUsageWorkerRequests: 'Worker requests',
        cfUsageWorkerErrors: 'Worker errors',
        cfUsagePagesRequests: 'Pages functions',
        cfPartialWarn: 'Some data unavailable',
        cfPanelTitle: 'Cloudflare resources',
        cfRoutesTitle: 'Routes',
        cfAddRoute: 'Add route',
        cfRouteScript: 'Worker name',
        cfRoutePattern: 'Route pattern (e.g. example.com/*)',
        cfNoRoutes: 'No worker routes yet',
        cfRouteAdded: 'Route added',
        cfZoneActions: 'Zone actions',
        cfPurgeCache: 'Purge cache',
        cfDevModeOnShort: 'Dev mode: on',
        cfDevModeOffShort: 'Dev mode: off',
        cfDevModeOn: 'Development mode enabled',
        cfDevModeOff: 'Development mode disabled',
        cfCachePurged: 'Cache purged',
        cfAddDns: 'Add DNS',
        cfDnsName: 'Name (@ or subdomain)',
        cfDnsContent: 'Content (IP / target / text)',
        cfDnsProxied: 'Proxy through Cloudflare',
        cfDnsAdded: 'DNS record added',
        cfDnsDeleted: 'DNS record deleted',
        cfNoDns: 'This zone has no DNS records',
        cfProxied: 'proxied',
        cfExpand: 'Expand deployments',
        cfExpandDns: 'Expand DNS records',
        cfCollapse: 'Collapse',
        cfRollback: 'Rollback',
        cfRolledBack: 'Rolled back to that deployment',
        cfCreated: 'Created',
        cfDeleted: 'Deleted',
        cfNoDeployment: 'No deployment yet',
        cfCreateWorker: 'Create Worker project',
        cfNothingToDo: 'Files already exist, nothing changed',
        cfCreateWorkerHint: 'Generate wrangler.toml and an entry file here, then deploy directly.',
        cfWorkerNameLabel: 'Worker name',
        cfWorkerInit: 'Generate project files',
        cfWorkerInited: 'Worker project files created',
        cfLinkWorker: 'Link Worker',
        cfNotAProject: 'This folder is neither a Pages build nor a Worker project',
        cfNotAProjectHint: 'Create a Worker project below, or build your frontend output first.',

        gitDirPick: 'Choose folder',
        gitDirChange: 'Change folder',
        gitDirReset: 'Follow session',
        gitDirPicked: 'Pinned',
        gitDirNone: 'No folder chosen',
        tabNotRepoHint: 'If the repository lives in a subfolder, point this panel at it with Choose folder.',

        errForbidden: 'Request rejected (missing plugin header)',
        errBadRequest: 'Invalid request parameters',
        errNotFound: 'Not found',
        errNoAccount: 'No GitHub account added yet',
        errUnauthorized: 'Credentials expired or lack permission — sign in again',
        errRateLimited: 'GitHub rate limit reached — try again later',
        errNetwork: 'Network request failed — check the connection',
        errGitMissing: 'git not found — set its path in the settings',
        errGitFailed: 'Git command failed',
        errNotARepo: 'This directory is not a Git repository',
        errConflict: 'There are unresolved conflicts',
        errInternal: 'Plugin internal error',
      },
    };

    /**
     * Host locale service is optional and version-dependent: it is probed via
     * ctx.get (never injected, because a missing injection parks the whole
     * fiber INACTIVE). Absent or unrecognised → Chinese, the plugin's default.
     */
    let hostLocale = null;

    function attachHostLocale(ctx) {
      try {
        hostLocale = ctx && typeof ctx.get === 'function' ? ctx.get('locale') : null;
      } catch (err) {
        hostLocale = null;
      }
    }

    function activeLang() {
      let active;
      try {
        active = hostLocale && typeof hostLocale.getLocale === 'function'
          ? hostLocale.getLocale().active
          : undefined;
      } catch (err) {
        active = undefined;
      }
      if (!active) {
        try {
          active = hostLocale && typeof hostLocale.getSnapshot === 'function'
            ? hostLocale.getSnapshot().active
            : undefined;
        } catch (err) {
          active = undefined;
        }
      }
      const raw = String(active || (typeof navigator !== 'undefined' && navigator.language) || '');
      return /^en/i.test(raw) ? 'en' : 'zh';
    }

    function t(key, params) {
      const table = MESSAGES[activeLang()] || MESSAGES.zh;
      let text = table[key];
      if (text === undefined) text = MESSAGES.zh[key];
      if (text === undefined) return key;
      if (!params) return text;
      return String(text).replace(/\{(\w+)\}/g, (m, name) => (
        params[name] === undefined || params[name] === null ? '' : String(params[name])
      ));
    }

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

    /* ───────────────────────────── icons ────────────────────────────────── */

    /** GitHub mark (24x24 octicon/simple-icons path, filled with currentColor). */
    const GITHUB_PATH = 'M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577'
      + ' 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7'
      + 'c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998'
      + '.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22'
      + '-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405'
      + ' 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176'
      + '.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22'
      + ' 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297'
      + 'c0-6.627-5.373-12-12-12';

    function GithubMark(props) {
      const px = (props && props.size) || 16;
      return h('svg', {
        width: px, height: px, viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false',
      }, h('path', { fill: 'currentColor', d: GITHUB_PATH }));
    }

    /** Stroke glyphs, drawn at the caller's size with currentColor. */
    const ICONS = {
      refresh: ['M20 11a8 8 0 1 0-2.3 6.7', 'M20 4v7h-7'],
      search: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-3.6-3.6'],
      branch: ['M6 4v11', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M18 9a6 6 0 0 1-6 6H6'],
      check: ['M20 6L9 17l-5-5'],
      close: ['M6 6l12 12', 'M18 6L6 18'],
      chevron: ['M9 6l6 6-6 6'],
      // 展开/下拉专用的朝下箭头；用朝右的 chevron 会被读成「进入」。
      chevronDown: ['M6 9l6 6 6-6'],
      gear: [
        'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
        'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
      ],
      external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
      copy: ['M9 9h10v10H9z', 'M15 9V5H5v10h4'],
      plus: ['M12 5v14', 'M5 12h14'],
      star: ['M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.6 9.7l5.8-.8z'],
      fork: ['M7 4v9a3 3 0 0 0 3 3h4', 'M7 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M17 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
      issue: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 8v5', 'M12 16.5h.01'],
    };

    function Icon(props) {
      const name = props && props.name;
      const size = (props && props.size) || 13;
      const paths = ICONS[name] || ICONS.chevron;
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: '2', strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': 'true', focusable: 'false',
      }, paths.map((d, i) => h('path', { key: i, d })));
    }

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

    /* ───────────────────── push target picker (CONTRACT §3b) ────────────── */

    /**
     * How long the picker waits after the last keystroke before asking
     * `/push/remotes?q=` for the full result set.
     *
     * The local filter already narrows the prefetched page on every keystroke,
     * so this delay is invisible while typing quickly and still gives the user
     * the complete repository list a moment later. GitHub's search endpoint is
     * rate-limited much more tightly than the plain REST list, which is why the
     * query is not fired per character.
     */
    const PICKER_DEBOUNCE_MS = 300;

    /** Does one `/push/remotes` row match the typed term? */
    function pickerMatches(item, term) {
      const needle = String(term || '').toLowerCase();
      if (!needle) return true;
      const fullName = String(item.fullName || '').toLowerCase();
      const name = String(item.name || '').toLowerCase();
      return fullName.indexOf(needle) !== -1 || name.indexOf(needle) !== -1;
    }

    /**
     * Pick the destination of a push (CONTRACT §3b), both ways the user asked
     * for: browse the dropdown, or type to search GitHub.
     *
     * `value` is either `{ remote }` (a git remote that already exists) or
     * `{ target: { owner, repo } }` (a GitHub repository, which the host pushes
     * to by URL without touching `.git/config`). Those are exactly the two
     * shapes `/local/push` accepts, so the form can submit the selection
     * unchanged.
     */
    function RepoPicker(props) {
      const ctx = props.ctx;
      const remotes = props.remotes || [];
      const value = props.value || null;

      const [open, setOpen] = useState(false);
      const [term, setTerm] = useState('');
      const [prefetch, setPrefetch] = useState([]);
      const [results, setResults] = useState([]);
      const [resultTerm, setResultTerm] = useState('');
      const [searching, setSearching] = useState(false);
      const [githubError, setGithubError] = useState('');
      const [high, setHigh] = useState(0);

      const aliveRef = useRef(true);
      /** Monotonic ticket: only the newest search may write its result. */
      const requestRef = useRef(0);
      const timerRef = useRef(null);

      useEffect(() => {
        aliveRef.current = true;
        return () => {
          aliveRef.current = false;
          if (timerRef.current) clearTimeout(timerRef.current);
          timerRef.current = null;
          // Invalidate whatever is still in flight so it cannot set state on
          // an unmounted component.
          requestRef.current += 1;
        };
      }, []);

      // Prefetch one page for browsing. Failing here is expected when no
      // account is signed in yet: the local remotes still work, so this is a
      // muted line in the dropdown rather than an error banner.
      useEffect(() => {
        let live = true;
        (async () => {
          try {
            const data = await api(ctx, API + '/push/remotes?page=1');
            if (!live || !aliveRef.current) return;
            setPrefetch((data && data.items) || []);
            setGithubError('');
          } catch (err) {
            if (!live || !aliveRef.current) return;
            setPrefetch([]);
            setGithubError(err.message);
          }
        })();
        return () => { live = false; };
      }, [ctx]);

      // Debounced GitHub search. Clearing the previous timer on every keystroke
      // is what makes it a debounce; the ticket makes a slow answer for an
      // older term unable to overwrite a newer one.
      useEffect(() => {
        if (!open) return undefined;
        const needle = term.trim();
        if (timerRef.current) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        if (!needle) {
          requestRef.current += 1;
          setSearching(false);
          setResults([]);
          setResultTerm('');
          return undefined;
        }
        setSearching(true);
        timerRef.current = setTimeout(async () => {
          timerRef.current = null;
          requestRef.current += 1;
          const ticket = requestRef.current;
          try {
            const data = await api(ctx, API + '/push/remotes?q=' + encodeURIComponent(needle) + '&page=1');
            if (!aliveRef.current || ticket !== requestRef.current) return;
            setResults((data && data.items) || []);
            setResultTerm(needle);
            setGithubError('');
          } catch (err) {
            if (!aliveRef.current || ticket !== requestRef.current) return;
            setResults([]);
            setResultTerm(needle);
            setGithubError(err.message);
          } finally {
            if (aliveRef.current && ticket === requestRef.current) setSearching(false);
          }
        }, PICKER_DEBOUNCE_MS);
        return () => {
          if (timerRef.current) {
            clearTimeout(timerRef.current);
            timerRef.current = null;
          }
        };
      }, [open, term, ctx]);

      const needle = term.trim();
      const lower = needle.toLowerCase();
      // While the debounced answer is pending (or its term is behind), the
      // prefetched page is filtered locally, so typing always reacts at once.
      const githubItems = needle
        ? (resultTerm === needle ? results : prefetch.filter((item) => pickerMatches(item, needle)))
        : prefetch;
      const localRows = needle
        ? remotes.filter((row) => (
          String(row.name || '').toLowerCase().indexOf(lower) !== -1
          || String(row.url || '').toLowerCase().indexOf(lower) !== -1
        ))
        : remotes;

      /* One flat list of selectable rows, so ArrowUp/Down and Enter only ever
         deal with indices and the group headings stay purely visual. */
      const options = [];
      for (const row of localRows) {
        options.push({
          key: 'local:' + row.name,
          kind: 'local',
          name: row.name,
          detail: row.owner && row.repo ? row.owner + '/' + row.repo : (row.url || ''),
          value: { remote: row.name },
        });
      }
      for (const item of githubItems) {
        options.push({
          key: 'github:' + item.fullName,
          kind: 'github',
          name: item.fullName,
          detail: item.defaultBranch || '',
          isPrivate: item.private === true,
          value: { target: { owner: item.owner, repo: item.name } },
        });
      }
      const active = options.length === 0 ? -1 : Math.max(0, Math.min(high, options.length - 1));

      const choose = (option) => {
        if (!option) return;
        if (props.onChange) props.onChange(option.value);
        setOpen(false);
        setTerm('');
        setHigh(0);
      };

      const close = () => {
        setOpen(false);
        setTerm('');
        setHigh(0);
      };

      const onKeyDown = (event) => {
        if (!event) return;
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          setHigh(options.length === 0 ? 0 : (active + 1) % options.length);
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          setHigh(options.length === 0 ? 0 : (active <= 0 ? options.length - 1 : active - 1));
        } else if (event.key === 'Enter') {
          event.preventDefault();
          choose(options[active]);
        } else if (event.key === 'Escape') {
          event.preventDefault();
          close();
        }
      };

      /* ── current selection, resolved to `owner/name` where that is known ── */
      let current = null;
      let kindLabel = t('pickerSelectedGithub');
      if (value && value.target) {
        const owner = String(value.target.owner || '');
        const repo = String(value.target.repo || '');
        const hit = prefetch.concat(results).find((item) => (
          item.owner === owner && item.name === repo
        ));
        current = {
          name: owner + '/' + repo,
          isPrivate: hit ? hit.private === true : null,
        };
      } else if (value && value.remote) {
        const row = remotes.find((item) => item.name === value.remote);
        const owner = row && row.owner ? String(row.owner) : '';
        const repo = row && row.repo ? String(row.repo) : '';
        kindLabel = t('pickerSelectedLocal');
        current = {
          name: owner && repo ? owner + '/' + repo : String(value.remote),
          isPrivate: null,
        };
      }

      let pillText = kindLabel;
      let pillClass = 'dsh-push-pill';
      if (current && current.isPrivate !== null) {
        pillText = current.isPrivate ? t('pickerPrivate') : t('pickerPublic');
      }
      if (current && current.isPrivate === true) pillClass += ' dsh-push-pill--warn';

      const renderRow = (option) => h('button', {
        key: option.key,
        type: 'button',
        role: 'option',
        'aria-selected': options[active] === option ? 'true' : 'false',
        className: 'dsh-push-picker-row' + (options[active] === option ? ' is-active' : ''),
        title: option.detail || option.name,
        onMouseEnter: () => setHigh(options.indexOf(option)),
        onClick: () => choose(option),
      },
        option.kind === 'local'
          ? h(Icon, { name: 'branch', size: 11 })
          : h(GithubMark, { size: 11 }),
        h('span', { className: 'dsh-push-picker-row-name' }, option.name),
        option.kind === 'local' && option.detail
          ? h('span', { className: 'dsh-push-hint' }, option.detail)
          : null,
        option.kind === 'github'
          ? h('span', { className: 'dsh-push-pill' },
            option.isPrivate ? t('pickerPrivate') : t('pickerPublic'))
          : null);

      const listRows = [];
      if (localRows.length > 0) {
        listRows.push(h('div', {
          className: 'dsh-push-picker-group',
          key: 'group-local',
        }, t('pickerLocalGroup')));
        for (const option of options) {
          if (option.kind === 'local') listRows.push(renderRow(option));
        }
      }
      if (githubItems.length > 0) {
        listRows.push(h('div', {
          className: 'dsh-push-picker-group',
          key: 'group-github',
        }, t('pickerGithubGroup')));
        for (const option of options) {
          if (option.kind === 'github') listRows.push(renderRow(option));
        }
      }
      if (options.length === 0) {
        // Both sources can be empty at once (a repository with no remotes and
        // no signed-in account), so the hint names whichever is missing
        // instead of claiming a search found nothing.
        if (needle) {
          listRows.push(h('div', { className: 'dsh-push-picker-empty', key: 'empty' },
            t('pickerNoMatch')));
        } else {
          if (remotes.length === 0) {
            listRows.push(h('div', { className: 'dsh-push-picker-empty', key: 'empty-local' },
              t('pickerNoLocal')));
          }
          listRows.push(h('div', { className: 'dsh-push-picker-empty', key: 'empty-github' },
            githubError || t('pickerNoGithub')));
        }
      }
      if (searching) {
        listRows.push(h('div', {
          className: 'dsh-push-picker-empty dsh-push-inline',
          key: 'searching',
        },
          h('span', { className: 'dsh-push-spin', 'aria-hidden': 'true' }),
          h('span', null, t('pickerSearching'))));
      }

      return h('div', { className: 'dsh-push-picker' },
        open
          ? h('div', { className: 'dsh-push-picker-box' },
            h(Icon, { name: 'search', size: 12 }),
            h('input', {
              type: 'text',
              value: term,
              placeholder: t('pickerSearchPlaceholder'),
              autoFocus: true,
              spellCheck: false,
              disabled: props.disabled || undefined,
              'aria-label': t('pickerTarget'),
              onChange: (event) => {
                setTerm(event.target.value);
                setHigh(0);
              },
              onKeyDown: onKeyDown,
            }),
            searching ? h('span', { className: 'dsh-push-spin', 'aria-hidden': 'true' }) : null,
            h('button', {
              type: 'button',
              className: 'dsh-push-iconbtn',
              title: t('close'),
              'aria-label': t('close'),
              onClick: close,
            }, h(Icon, { name: 'close', size: 11 })))
          : h('div', {
            className: 'dsh-push-picker-box',
            role: 'button',
            tabIndex: 0,
            'aria-label': t('pickerTarget'),
            'aria-expanded': 'false',
            onClick: () => {
              if (props.disabled) return;
              setOpen(true);
              setHigh(0);
            },
            onKeyDown: (event) => {
              if (!event) return;
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                if (!props.disabled) {
                  setOpen(true);
                  setHigh(0);
                }
              }
            },
          },
            h('span', { className: 'dsh-push-picker-selected' },
              current
                ? h('span', {
                  className: 'dsh-push-picker-name dsh-push-mono',
                  title: current.name,
                }, current.name)
                : h('span', { className: 'dsh-push-hint' }, t('pickerPlaceholder')),
              current ? h('span', { className: pillClass }, pillText) : null),
            h('span', { className: 'dsh-push-page-spacer' }),
            current
              ? h('button', {
                type: 'button',
                className: 'dsh-push-iconbtn',
                title: t('pickerClear'),
                'aria-label': t('pickerClear'),
                onClick: (event) => {
                  if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
                  if (props.onChange) props.onChange(null);
                },
              }, h(Icon, { name: 'close', size: 11 }))
              : null,
            h(Icon, { name: 'chevron', size: 12 })),
        open
          ? h('div', { className: 'dsh-push-picker-list', role: 'listbox' }, listRows)
          : null);
    }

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

    /* ─────────────────── A. settings.section: accounts + connection ─────── */

    /** The active account as a card; clicking anywhere toggles the dropdown. */
    function AccountCard(props) {
      const account = props.account;
      const scopes = account && Array.isArray(account.scopes) ? account.scopes : [];
      const name = (account && (account.name || account.login)) || '';
      return h('button', {
        type: 'button',
        className: 'dsh-push-acc-card',
        'aria-expanded': props.open ? 'true' : 'false',
        onClick: props.onToggle,
      },
        h(Avatar, { url: account && account.avatarUrl, login: account && account.login, size: 40 }),
        h('span', { className: 'dsh-push-acc-card-main' },
          h('span', { className: 'dsh-push-acc-card-name' }, name),
          h('span', { className: 'dsh-push-acc-card-sub' },
            h('span', { className: 'dsh-push-acc-card-login' }, '@' + ((account && account.login) || '')),
            // A fine-grained token reports no scopes at all, which is not the
            // same thing as "no permission" — say what is actually known.
            scopes.length === 0
              ? h('span', { className: 'dsh-push-pill dsh-push-pill--muted' }, t('scopeUnknown'))
              : h('span', {
                className: 'dsh-push-pill',
                title: scopes.join(', '),
              }, scopes[0] + (scopes.length > 1 ? ' +' + (scopes.length - 1) : '')))),
        // A direct way to the account's GitHub profile. It sits LEFT of the
        // chevron because the chevron owns the card's own expand action, and a
        // second click target inside the card must not look like part of it.
        account && account.htmlUrl
          ? h('a', {
            className: 'dsh-push-acc-card-profile',
            href: account.htmlUrl,
            target: '_blank',
            rel: 'noreferrer',
            title: t('accountOpenProfile'),
            'aria-label': t('accountOpenProfile'),
            onClick: (event) => { if (event) event.stopPropagation(); },
          }, h(Icon, { name: 'external', size: 12 }))
          : null,
        h('span', { className: 'dsh-push-chevron' + (props.open ? ' dsh-push-chevron--open' : '') },
          h(Icon, { name: 'chevron', size: 14 })));
    }

    /** One account row: pick it, or arm-then-remove it. */
    function AccountRow(props) {
      const account = props.account;
      return h('div', {
        className: 'dsh-push-acc-row' + (props.active ? ' dsh-push-acc-row--active' : ''),
      },
        h('button', {
          type: 'button',
          className: 'dsh-push-acc-row-main',
          onClick: props.onPick,
          title: account.login,
        },
          h(Avatar, { url: account.avatarUrl, login: account.login, size: 24 }),
          h('span', { className: 'dsh-push-acc-row-login' }, account.login),
          props.active ? h('span', { className: 'dsh-push-pill dsh-push-pill--active' }, t('current')) : null),
        h('button', {
          type: 'button',
          className: props.armed ? 'dsh-push-btn dsh-push-btn--danger dsh-push-btn--mini' : 'dsh-push-iconbtn',
          title: props.armed ? t('confirmRemove') : t('remove'),
          'aria-label': props.armed ? t('confirmRemove') : t('remove'),
          onClick: props.onRemove,
        }, props.armed
          ? h('span', null, t('confirmRemoveInline'))
          : h(Icon, { name: 'close', size: 12 })));
    }

    /** Token + device-code sign-in, shown inside the card in add mode. */
    function AddAccountPanel(props) {
      const device = props.device;
      const token = props.token || '';
      return h('div', { className: 'dsh-push-acc-panel' },
        h('div', { className: 'dsh-push-inline' },
          h('input', {
            className: 'dsh-push-input dsh-push-acc-token',
            type: 'password',
            placeholder: t('tokenPlaceholder'),
            value: token,
            autoComplete: 'off',
            spellCheck: false,
            onChange: (e) => props.onToken(e.target.value),
            onKeyDown: (e) => { if (e.key === 'Enter') props.onAdd(); },
          }),
          h(Btn, {
            kind: 'primary',
            disabled: props.busy || !token.trim(),
            onClick: props.onAdd,
          }, t('tokenAdd'))),
        h('div', { className: 'dsh-push-hint' }, t('tokenHint')),
        h('div', { className: 'dsh-push-divider' }),
        h('div', { className: 'dsh-push-inline' },
          device
            ? h(Btn, { onClick: props.onStopDevice }, t('cancelDevice'))
            : h(Btn, { disabled: props.busy, onClick: props.onStartDevice }, t('deviceLogin')),
          h('span', { className: 'dsh-push-hint' }, t('deviceHint'))),

        device
          ? h('div', { className: 'dsh-push-device' },
            h('div', { className: 'dsh-push-hint' }, t('deviceOpenHint')),
            h('div', { className: 'dsh-push-inline' },
              h('span', { className: 'dsh-push-device-code dsh-push-mono' }, device.userCode),
              h(Btn, { mini: true, onClick: props.onCopy }, t('copyCode'))),
            device.verificationUri
              ? h('a', {
                className: 'dsh-push-link',
                href: device.verificationUri,
                target: '_blank',
                rel: 'noreferrer',
              }, device.verificationUri)
              : null,
            h('div', { className: 'dsh-push-hint' }, t('deviceWaiting')))
          : null,

        props.deviceError ? h('div', { className: 'dsh-push-error' }, props.deviceError) : null,
        props.deviceNotice ? h('div', { className: 'dsh-push-ok' }, props.deviceNotice) : null,

        h('div', { className: 'dsh-push-inline' },
          h(Btn, { onClick: props.onClose }, t('cancel'))));
    }

    /** (a) GitHub-style contribution heatmap for the active account. */
    function ContributionsSection(props) {
      const ctx = props.ctx;
      const login = props.login;
      const [data, setData] = useState(null);
      const [days, setDays] = useState([]);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');

      const aliveRef = useRef(true);
      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
          const next = await api(ctx, API + '/contributions?login=' + encodeURIComponent(login)
            + '&days=365');
          if (!aliveRef.current) return;
          setData(next || {});
          setDays((next && (next.days || next.contributions)) || []);
        } catch (err) {
          if (!aliveRef.current) return;
          setData(null);
          setDays([]);
          setError(err.message);
        } finally {
          if (aliveRef.current) setLoading(false);
        }
      }, [ctx, login]);

      useEffect(() => { load(); }, [load]);

      const unavailable = Boolean(data && data.unavailable === true);
      const total = data && typeof data.total === 'number' ? data.total : 0;
      const weeks = buildContributionWeeks(days);

      let body;
      if (loading && !data) {
        body = h('div', { className: 'dsh-push-contrib-skel', 'aria-hidden': 'true' },
          CONTRIB_SKELETON.map((row) => h('div', { key: row, className: 'dsh-push-contrib-skel-row' })));
      } else if (error) {
        body = h('div', { className: 'dsh-push-error' }, error);
      } else if (unavailable) {
        // A token without `read:user` cannot read the calendar; that is a
        // normal state, not a failure, so it renders as one muted line.
        body = h('div', { className: 'dsh-push-inline' },
          h('span', { className: 'dsh-push-hint' }, data.message || t('contribTitle')),
          h('a', {
            className: 'dsh-push-link',
            href: TOKEN_URL,
            target: '_blank',
            rel: 'noreferrer',
          }, t('contribToken')));
      } else {
        body = h('div', { className: 'dsh-push-contrib-grid' },
          weeks.map((column, columnIndex) => h('div', {
            className: 'dsh-push-contrib-week',
            key: columnIndex,
          }, column.map((day) => {
            const level = contributionLevel(day.count);
            return h('div', {
              key: day.date,
              className: 'dsh-push-contrib-day' + (level > 0 ? ' dsh-push-contrib--l' + level : ''),
              title: day.date + ' · ' + t('contribCell', { n: day.count }),
            });
          }))));
      }

      return h('div', { className: 'dsh-push-side' },
        h('div', { className: 'dsh-push-side-head' },
          h('span', { className: 'dsh-push-side-title' }, t('contribTitle')),
          data && !unavailable && total >= 0
            ? h('span', { className: 'dsh-push-pill' }, t('contribTotal', { n: total }))
            : null,
          h('span', { className: 'dsh-push-page-spacer' }),
          h(Btn, { mini: true, title: t('refresh'), onClick: load },
            h(Icon, { name: 'refresh', size: 11 }))),
        body);
    }

    /** (b) Recent notifications for the active account. */
    function NotificationsSection(props) {
      const ctx = props.ctx;
      const [items, setItems] = useState([]);
      const [unreadCount, setUnreadCount] = useState(0);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [busyId, setBusyId] = useState('');

      const aliveRef = useRef(true);
      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
          // `all=false` only asks GitHub for the unread threads the section shows.
          const data = await api(ctx, API + '/notifications?all=false&limit=8');
          if (!aliveRef.current) return;
          const list = (data && (data.items || data.notifications)) || [];
          setItems(list);
          setUnreadCount(typeof (data && data.unreadCount) === 'number'
            ? data.unreadCount
            : list.filter((item) => item && item.unread).length);
        } catch (err) {
          if (!aliveRef.current) return;
          setItems([]);
          setUnreadCount(0);
          setError(err.message);
        } finally {
          if (aliveRef.current) setLoading(false);
        }
      }, [ctx]);

      useEffect(() => { load(); }, [load]);

      const markRead = async (item) => {
        if (!item || busyId === item.id) return;
        setBusyId(item.id);
        setError('');
        try {
          await api(ctx, API + '/notifications/read', { method: 'POST', body: { id: item.id } });
          if (!aliveRef.current) return;
          setItems((prev) => prev.map((row) => (
            row.id === item.id ? Object.assign({}, row, { unread: false }) : row
          )));
          setUnreadCount((prev) => Math.max(0, prev - 1));
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        } finally {
          if (aliveRef.current) setBusyId('');
        }
      };

      const openItem = (item) => {
        if (!item || !item.url) return;
        if (typeof window === 'undefined' || typeof window.open !== 'function') return;
        window.open(item.url, '_blank', 'noopener');
      };

      const rows = items.map((item) => {
        const meta = [notificationRepo(item), item.updatedAt ? relativeTime(item.updatedAt) : '']
          .filter(Boolean).join(' · ');
        return h('div', {
          className: 'dsh-push-note' + (item.unread ? ' dsh-push-note--unread' : ''),
          key: String(item.id),
          title: item.title || '',
          onClick: () => openItem(item),
        },
          h('span', { className: 'dsh-push-note-dot' + (item.unread ? ' dsh-push-note-dot--on' : '') }),
          h('div', { className: 'dsh-push-note-main' },
            h('div', { className: 'dsh-push-note-head' },
              h('span', { className: 'dsh-push-note-title' }, item.title || ''),
              h('span', { className: 'dsh-push-note-chip' }, notificationLabel(item.type))),
            meta ? h('div', { className: 'dsh-push-note-meta' }, meta) : null),
          item.unread
            ? h('div', { className: 'dsh-push-note-actions' },
              h(Btn, {
                mini: true,
                disabled: busyId === item.id,
                title: t('notifRead'),
                onClick: () => markRead(item),
              }, t('notifRead')))
            : null);
      });

      return h('div', { className: 'dsh-push-side' },
        h('div', { className: 'dsh-push-side-head' },
          h('span', { className: 'dsh-push-side-title' }, t('notifTitle')),
          unreadCount > 0
            ? h('span', { className: 'dsh-push-pill dsh-push-pill--active' }, String(unreadCount))
            : null,
          h('span', { className: 'dsh-push-page-spacer' }),
          h(Btn, { mini: true, title: t('refresh'), onClick: load },
            h(Icon, { name: 'refresh', size: 11 }))),
        error ? h('div', { className: 'dsh-push-error' }, error) : null,
        items.length === 0
          ? h('div', { className: 'dsh-push-hint' }, loading ? t('loading') : t('notifEmpty'))
          : rows);
    }

    /** (c) Repository management, compact: at most eight rows plus "view all". */
    function ReposSection(props) {
      const ctx = props.ctx;
      const [state, setState] = useState(null);
      const [repos, setRepos] = useState([]);
      const [query, setQuery] = useState('');
      const [search, setSearch] = useState('');
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [expanded, setExpanded] = useState('');
      const [detail, setDetail] = useState(null);
      const [detailError, setDetailError] = useState('');
      const [deleteArm, setDeleteArm] = useState('');
      const [form, setForm] = useState({ name: '', description: '', isPrivate: true });
      const [notice, setNotice] = useState('');
      // Which half of the account the list is showing. Private is the default
      // because that is usually where the working repos live.
      const [visibility, setVisibility] = useState('private');
      // List vs. cards, remembered independently of the settings page because
      // List vs. cards, and the card size. Remembered per surface so switching
      // away and back does not reset a deliberate choice.
      const [viewMode, setViewMode] = useState(() => readViewPref('section', 'card'));
      const [cardSize, setCardSize] = useState(() => readViewPref('section.size', 'small'));
      // The repository whose management dialog is open, if any. It is kept as
      // the repo OBJECT rather than a flag + id so the dialog can paint its
      // header before `/repos/manage` answers.
      const [manageRepo, setManageRepo] = useState(null);

      const aliveRef = useRef(true);
      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      useEffect(() => {
        if (!notice) return undefined;
        const id = setTimeout(() => { if (aliveRef.current) setNotice(''); }, TOAST_MS);
        return () => clearTimeout(id);
      }, [notice]);

      const loadState = useCallback(async () => {
        try {
          const next = await api(ctx, API + '/state');
          if (aliveRef.current) setState(next);
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      }, [ctx]);

      const loadRepos = useCallback(async (term) => {
        setLoading(true);
        setError('');
        try {
          const params = new URLSearchParams();
          params.set('page', '1');
          if (term) params.set('q', term);
          params.set('affiliation', 'owner,collaborator,organization_member');
          params.set('sort', 'updated');
          const data = await api(ctx, API + '/repos?' + params.toString());
          if (!aliveRef.current) return;
          setRepos((data && data.items) || []);
        } catch (err) {
          if (!aliveRef.current) return;
          setError(err.message);
          setRepos([]);
        } finally {
          if (aliveRef.current) setLoading(false);
        }
      }, [ctx]);

      useEffect(() => { loadState(); loadRepos(''); }, [loadState, loadRepos]);

      // Cards need each repo's language mix, which the list payload does not
      // carry. Without this, every card bar on the settings page stayed in the
      // empty state while the README promised a proportion bar.
      // The language cache lives outside React, so filling it does not
      // repaint anything by itself. Bump a counter when the fetch settles;
      // the re-render then picks the data up through languageOf().
      const [, bumpLang] = useState(0);
      useEffect(() => {
        if (repos.length === 0) return undefined;
        let live = true;
        prefetchLanguages(ctx, repos).then(() => {
          if (live) bumpLang((n) => n + 1);
        });
        return () => { live = false; };
      }, [ctx, repos]);

      const runSearch = () => {
        setSearch(query.trim());
        setExpanded('');
        setDetail(null);
        loadRepos(query.trim());
      };

      const toggleDetail = async (repo) => {
        if (expanded === repo.fullName) {
          setExpanded('');
          setDetail(null);
          return;
        }
        setExpanded(repo.fullName);
        setDetail(null);
        setDetailError('');
        try {
          const params = new URLSearchParams();
          params.set('owner', repo.owner);
          params.set('name', repo.name);
          const data = await api(ctx, API + '/repos/detail?' + params.toString());
          if (aliveRef.current) setDetail(data);
        } catch (err) {
          if (aliveRef.current) setDetailError(err.message);
        }
      };

      const createRepo = async () => {
        const name = form.name.trim();
        if (!name) {
          setNotice(t('tabInitNameRequired'));
          return;
        }
        try {
          await api(ctx, API + '/repos/create', {
            method: 'POST',
            body: { name, private: form.isPrivate, description: form.description, autoInit: false },
          });
          if (!aliveRef.current) return;
          setForm({ name: '', description: '', isPrivate: true });
          setNotice(t('tabDone', { label: t('repoCreate') }));
          await loadRepos(search);
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      };

      const deleteRepo = async (repo) => {
        setDeleteArm('');
        try {
          await api(ctx, API + '/repos/delete', {
            method: 'POST',
            // §3c requires an explicit confirmation for destructive repo
            // actions; these surfaces already arm a two-step confirm in the
            // UI, so the flag records the user's intent rather than bypassing
            body: { owner: repo.owner, name: repo.name, confirm: true },
          });
          if (!aliveRef.current) return;
          setNotice(t('tabDone', { label: t('repoDelete') }));
          setExpanded('');
          setDetail(null);
          await loadRepos(search);
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      };

      const copyClone = async (repo) => {
        const ok = await copyText(repo.cloneUrl || '');
        if (aliveRef.current) setNotice(ok ? t('copied') : t('copyFailed'));
      };

      const loggedIn = Boolean(state && (state.accounts || []).length > 0);
      // Private and public repos are managed separately: the API returns one
      // mixed list, so the split is applied here and the two tallies are shown
      // on the control itself, letting the user see the shape of the account
      // without switching tabs.
      const privateCount = repos.filter((repo) => repo.private).length;
      const publicCount = repos.length - privateCount;
      const visible = visibility === 'private'
        ? repos.filter((repo) => repo.private)
        : repos.filter((repo) => !repo.private);
      const shown = visible.slice(0, SIDE_REPO_LIMIT);

      const renderRepo = (repo) => {
        const open = expanded === repo.fullName;
        const armed = deleteArm === repo.fullName;
        return h('div', { className: 'dsh-push-repo', key: repo.fullName },
          h('div', { className: 'dsh-push-repo-head', onClick: () => toggleDetail(repo) },
            h(Icon, { name: 'chevron', size: 12 }),
            // The NAME is a button of its own: clicking a repository's name
            // opens the management dialog, while clicking anywhere else on the
            // row still expands the quick branch list. The row's own handler
            // is cancelled so the two never fire together.
            h('button', {
              type: 'button',
              className: 'dsh-push-repo-name dsh-push-repo-name--link',
              title: repo.fullName + ' — ' + t('manageOpen'),
              onClick: (event) => {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
                setManageRepo(repo);
              },
            }, repo.fullName),
            repo.private ? h('span', { className: 'dsh-push-pill' }, t('repoPrivateBadge')) : null,
            h('span', { className: 'dsh-push-page-spacer' }),
            /* Metrics sit to the RIGHT of the name, before the timestamp, and
               are single-line with a fixed line-height: the row keeps exactly
               the height it had before. */
            h(RepoMetrics, { repo, size: 10, className: 'dsh-push-row-stats' }),
            h('span', { className: 'dsh-push-repo-meta', title: repo.updatedAt || '' },
              relativeTime(repo.updatedAt))),

          open
            ? h('div', { className: 'dsh-push-repo-detail' },
              h('div', { className: 'dsh-push-row-hint' },
                t('repoDefaultBranch') + ': ' + repo.defaultBranch
                + (repo.language ? ' · ' + repo.language : '')),

              h('div', { className: 'dsh-push-section-sub', style: { padding: 0 } }, t('repoBranches')),
              detail && Array.isArray(detail.branches) && detail.branches.length > 0
                ? h('div', { className: 'dsh-push-chips' }, detail.branches.map((branch) => h('span', {
                  className: 'dsh-push-pill',
                  key: branch.name,
                  title: branch.sha || '',
                }, branch.name)))
                : h('div', { className: 'dsh-push-row-hint' }, detailError || t('repoNoDetail')),

              h('div', { className: 'dsh-push-actions' },
                h(Btn, { onClick: () => setManageRepo(repo) }, t('manageOpen')),
                h('a', {
                  className: 'dsh-push-btn',
                  href: repo.htmlUrl,
                  target: '_blank',
                  rel: 'noreferrer',
                }, h(Icon, { name: 'external', size: 12 }), t('repoOpen')),
                h(Btn, { onClick: () => copyClone(repo) }, t('repoClone')),
                armed
                  ? h(Btn, { kind: 'danger', onClick: () => deleteRepo(repo) }, t('repoDeleteConfirm'))
                  : h(Btn, { kind: 'danger', onClick: () => setDeleteArm(repo.fullName) }, t('repoDelete')),
                armed ? h(Btn, { onClick: () => setDeleteArm('') }, t('cancel')) : null),

              armed
                ? h('div', { className: 'dsh-push-dangerbox' },
                  h('div', { className: 'dsh-push-error' }, t('repoDeleteWarn')))
                : null)
            : null);
      };

      return h('div', { className: 'dsh-push-side' },
        h('div', { className: 'dsh-push-side-head' },
          h('span', { className: 'dsh-push-side-title' }, t('sideRepos')),
          h('span', { className: 'dsh-push-page-spacer' }),
          h(Btn, { mini: true, onClick: props.onOpenAll }, t('openAll'))),

        h('div', { className: 'dsh-push-inline' },
          h('div', { className: 'dsh-push-search dsh-push-search--compact' },
            h(Icon, { name: 'search', size: 12 }),
            h('input', {
              type: 'text',
              value: query,
              placeholder: t('pageSearchPlaceholder'),
              disabled: !loggedIn,
              onChange: (e) => setQuery(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') runSearch(); },
            })),
          h(Btn, { disabled: !loggedIn, onClick: runSearch }, t('refresh'))),

        /* Private vs public get their own lists rather than one mixed feed:
           they are managed differently (a delete is far riskier on the public
           side), and the counts make the split visible at a glance. */
        h('div', { className: 'dsh-push-inline dsh-push-segrow' },
          h(Segmented, {
            value: visibility,
            onChange: (next) => {
              setVisibility(next);
              setExpanded('');
              setDetail(null);
            },
            options: [
              { value: 'private', label: t('repoPrivate'), count: privateCount },
              { value: 'public', label: t('repoPublic'), count: publicCount },
            ],
          })),

        h('div', { className: 'dsh-push-inline dsh-push-segrow' },
          h(ViewSwitch, {
            mode: viewMode,
            size: cardSize,
            onMode: (next) => { setViewMode(next); writeViewPref('section', next); },
            onSize: (next) => { setCardSize(next); writeViewPref('section.size', next); },
          })),

        !loggedIn
          ? h('div', { className: 'dsh-push-hint' }, t('repoNoAccount'))
          : loading && repos.length === 0
            ? h('div', { className: 'dsh-push-hint' }, t('loading'))
            : error
              ? h('div', { className: 'dsh-push-error' }, error)
              : shown.length === 0
                ? h('div', { className: 'dsh-push-hint' },
                  search
                    ? t('repoEmpty')
                    : (visibility === 'private' ? t('repoNonePrivate') : t('repoNonePublic')))
                : (viewMode === 'card'
                  ? h('div', {
                    className: 'dsh-push-repocards'
                      + (cardSize === 'large' ? ' dsh-push-repocards--large' : ''),
                  }, shown.map((repo) => h(RepoCard, {
                    key: repo.fullName,
                    repo,
                    size: cardSize,
                    languages: languageOf(repo),
                    // ReposSection owns its own manage dialog; calling a
                    // prop that SettingsSection never passes crashed the click.
                    onOpen: () => setManageRepo(repo),
                    onManage: () => setManageRepo(repo),
                  })))
                  : shown.map(renderRepo)),

        visible.length > SIDE_REPO_LIMIT
          ? h('div', { className: 'dsh-push-inline' },
            h('span', { className: 'dsh-push-hint' },
              t('sideReposTruncated', { n: SIDE_REPO_LIMIT })),
            h(Btn, { mini: true, onClick: props.onOpenAll }, t('openAll')))
          : null,

        h('div', { className: 'dsh-push-inline' },
          h('input', {
            className: 'dsh-push-input',
            type: 'text',
            placeholder: t('repoName'),
            value: form.name,
            disabled: !loggedIn,
            style: { flex: '1 1 140px', width: 'auto' },
            onChange: (e) => setForm(Object.assign({}, form, { name: e.target.value })),
          }),
          h('label', { className: 'dsh-push-inline' },
            h(Switch, {
              checked: form.isPrivate,
              label: t('repoPrivate'),
              onChange: (next) => setForm(Object.assign({}, form, { isPrivate: next })),
            }),
            h('span', { className: 'dsh-push-row-hint' }, t('repoPrivate'))),
          h(Btn, { kind: 'primary', disabled: !loggedIn, onClick: createRepo }, t('repoCreate'))),

        notice ? h('div', { className: 'dsh-push-ok' }, notice) : null,

        /* The management dialog lives inside this section's tree, so it
           inherits the theme tokens and unmounts with the page. */
        h(RepoManageModal, {
          open: Boolean(manageRepo),
          repo: manageRepo,
          ctx,
          onClose: () => setManageRepo(null),
          // A mutation can change the list (a rename, a visibility flip), so
          // the list and the account document are re-read on every change.
          onChanged: () => { loadRepos(search); },
          onDeleted: () => {
            setManageRepo(null);
            setNotice(t('manageClosed'));
            setExpanded('');
            setDetail(null);
            loadRepos(search);
          },
        }));
    }

    function SettingsSection(props) {
            const ctx = props.ctx;
      // 字号与间距的全局缩放，四档界面共用同一个值。
      const [density, setDensity] = useDensity();
      // 设置页自己也记一个平台；三个入口互不影响。
      const [platform, setPlatform] = useState(() => readPlatform('settings'));
      const switchPlatform = (id) => {
        setPlatform(id);
        writePlatform('settings', id);
      }; const [state, setState] = useState(null);
      const [draft, setDraft] = useState({ oauthClientId: '', gitPath: '', defaultRemote: 'origin', showPrivate: true });
      const [error, setError] = useState('');
      const [busy, setBusy] = useState(false);
      const [savedAt, setSavedAt] = useState(0);
      const [token, setToken] = useState('');
      const [removeArmed, setRemoveArmed] = useState('');
      const [device, setDevice] = useState(null);
      const [deviceError, setDeviceError] = useState('');
      const [deviceNotice, setDeviceNotice] = useState('');
      const [open, setOpen] = useState(false);
      const [addMode, setAddMode] = useState(false);
      // Global options are collapsed by default: they are set once and then
      // never touched again, so they must not push the account panels down.
      const [connOpen, setConnOpen] = useState(false);


      const aliveRef = useRef(true);
      const pollRef = useRef(null);
      const seededRef = useRef(false);

      useEffect(() => {
        aliveRef.current = true;
        return () => {
          aliveRef.current = false;
          if (pollRef.current) clearTimeout(pollRef.current);
          pollRef.current = null;
        };
      }, []);

      const load = useCallback(async () => {
        try {
          const next = await api(ctx, API + '/state');
          if (aliveRef.current) {
            setState(next);
            setError('');
          }
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      }, [ctx]);

      useEffect(() => { load(); }, [load]);

      // Seed the editable draft once: a later /state refresh (after adding an
      // account, say) must not overwrite whatever is still being typed here.
      useEffect(() => {
        if (!state || seededRef.current) return;
        seededRef.current = true;
        setDraft({
          oauthClientId: (state.settings && state.settings.oauthClientId) || '',
          gitPath: (state.settings && state.settings.gitPath) || '',
          defaultRemote: (state.settings && state.settings.defaultRemote) || 'origin',
          showPrivate: !(state.settings && state.settings.showPrivate === false),
        });
      }, [state]);

      useEffect(() => {
        if (!savedAt) return undefined;
        const id = setTimeout(() => { if (aliveRef.current) setSavedAt(0); }, 2000);
        return () => clearTimeout(id);
      }, [savedAt]);

      /** POST through the shared helper, folding failures into the inline error. */
      const post = useCallback(async (path, body) => {
        setBusy(true);
        setError('');
        try {
          return await api(ctx, API + path, { method: 'POST', body });
        } catch (err) {
          if (aliveRef.current) setError(err.message);
          return null;
        } finally {
          if (aliveRef.current) setBusy(false);
        }
      }, [ctx]);

      const stopPoll = useCallback(() => {
        if (pollRef.current) clearTimeout(pollRef.current);
        pollRef.current = null;
        setDevice(null);
      }, []);

      /**
       * Device flow (RFC 8628): the host starts it and relays GitHub's poll
       * answer. `slow_down` is GitHub asking us to back off, so the interval
       * grows instead of the poll stopping; the deadline comes from expiresIn
       * because GitHub silently drops an expired device code.
       */
      const startDevice = useCallback(async () => {
        if (pollRef.current) clearTimeout(pollRef.current);
        pollRef.current = null;
        setDevice(null);
        setDeviceError('');
        setDeviceNotice('');
        setError('');
        setBusy(true);
        let started = null;
        try {
          started = await api(ctx, API + '/accounts/device/start', { method: 'POST', body: {} });
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        } finally {
          if (aliveRef.current) setBusy(false);
        }
        if (!started || !aliveRef.current) return;

        setDevice(started);
        const deadline = Date.now() + Math.max(10, Number(started.expiresIn) || 900) * 1000;
        let interval = Math.max(5, Number(started.interval) || 5) * 1000;

        const tick = async () => {
          if (!aliveRef.current) return;
          let result = null;
          try {
            result = await api(ctx, API + '/accounts/device/poll', {
              method: 'POST',
              body: { deviceCode: started.deviceCode },
            });
          } catch (err) {
            if (aliveRef.current) {
              setDeviceError(err.message);
              setDevice(null);
            }
            return;
          }
          if (!aliveRef.current) return;
          if (result && result.status === 'done') {
            setDevice(null);
            setDeviceError('');
            setDeviceNotice(t('deviceDone'));
            if (result.accounts) {
              setState((prev) => (prev
                ? Object.assign({}, prev, {
                  accounts: result.accounts,
                  activeAccountId: result.activeAccountId || prev.activeAccountId,
                })
                : prev));
            } else {
              load();
            }
            return;
          }
          if (result && result.status === 'slow_down') interval += 5000;
          if (Date.now() >= deadline) {
            setDevice(null);
            setDeviceError(t('deviceExpired'));
            return;
          }
          pollRef.current = setTimeout(tick, interval);
        };
        pollRef.current = setTimeout(tick, interval);
      }, [ctx, load]);

      const accounts = (state && state.accounts) || [];
      const activeId = state ? state.activeAccountId : null;
      const activeAccount = accounts.find((account) => account.id === activeId) || null;
      const gitAvailable = state ? state.gitAvailable : null;

      const addToken = async () => {
        const value = token.trim();
        if (!value) return;
        const result = await post('/accounts/token', { token: value });
        if (result && aliveRef.current) {
          setToken('');
          setState((prev) => (prev
            ? Object.assign({}, prev, { accounts: result.accounts, activeAccountId: result.activeAccountId })
            : prev));
        }
      };

      const activate = async (accountId) => {
        const result = await post('/accounts/activate', { accountId });
        if (result && aliveRef.current) {
          setState((prev) => (prev
            ? Object.assign({}, prev, { activeAccountId: result.activeAccountId || accountId })
            : prev));
        }
      };

      const removeAccount = async (accountId) => {
        setRemoveArmed('');
        const result = await post('/accounts/remove', { accountId });
        if (result && aliveRef.current) {
          setState((prev) => (prev
            ? Object.assign({}, prev, { accounts: result.accounts, activeAccountId: result.activeAccountId })
            : prev));
        }
      };

      const saveSettings = async () => {
        const result = await post('/settings', {
          oauthClientId: draft.oauthClientId.trim(),
          gitPath: draft.gitPath.trim(),
          defaultRemote: draft.defaultRemote.trim() || 'origin',
          showPrivate: draft.showPrivate,
        });
        if (result && aliveRef.current) {
          if (result.settings) setState((prev) => (prev ? Object.assign({}, prev, { settings: result.settings }) : prev));
          setSavedAt(Date.now());
        }
      };

      const copyCode = async () => {
        if (!device) return;
        const ok = await copyText(device.userCode);
        if (aliveRef.current) setDeviceNotice(ok ? t('copied') : t('copyFailed'));
      };

      const toggleCard = () => {
        setAddMode(false);
        setOpen((prev) => !prev);
      };

      const openAdd = () => {
        setOpen(true);
        setAddMode(true);
        setError('');
      };

      const closeAdd = () => {
        stopPoll();
        setDeviceError('');
        setDeviceNotice('');
        setAddMode(false);
        setOpen(false);
      };

      const pickAccount = (accountId) => {
        setAddMode(false);
        setOpen(false);
        if (accountId !== activeId) activate(accountId);
      };

      const removeRow = (accountId) => {
        if (removeArmed !== accountId) {
          setRemoveArmed(accountId);
          return;
        }
        removeAccount(accountId);
      };

      const openAll = () => {
        try {
          const layout = typeof ctx.get === 'function' ? ctx.get('layout') : null;
          if (layout && typeof layout.selectPanel === 'function') layout.selectPanel('push');
        } catch (err) {
          /* the full page is only reachable when a layout service exists */
        }
      };

      const addPanel = h(AddAccountPanel, {
        busy,
        token,
        device,
        deviceError,
        deviceNotice,
        onToken: setToken,
        onAdd: addToken,
        onStartDevice: startDevice,
        onStopDevice: stopPoll,
        onCopy: copyCode,
        onClose: closeAdd,
      });

      let accountBody;
      if (accounts.length === 0) {
        accountBody = addMode
          ? addPanel
          : h('button', {
            type: 'button',
            className: 'dsh-push-acc-card dsh-push-acc-card--empty',
            onClick: openAdd,
          },
            // The plus glyph is drawn by the icon; the label carries no "+" of
            // its own, otherwise the card shows two of them side by side.
            h('span', { className: 'dsh-push-acc-card-empty' },
              h(Icon, { name: 'plus', size: 14 }),
              t('addAccountNew')),
            h('span', { className: 'dsh-push-acc-card-hint' }, t('addAccountHint')));
      } else {
        accountBody = [
          h(AccountCard, {
            key: 'card',
            account: activeAccount || accounts[0],
            open: open,
            onToggle: toggleCard,
          }),
          open
            ? h('div', { className: 'dsh-push-acc-drop', key: 'drop' },
              addMode
                ? addPanel
                : [
                  accounts.map((account) => h(AccountRow, {
                    key: account.id,
                    account,
                    active: account.id === activeId,
                    armed: removeArmed === account.id,
                    onPick: () => pickAccount(account.id),
                    onRemove: () => removeRow(account.id),
                  })),
                  h('button', {
                    key: 'add-row',
                    type: 'button',
                    className: 'dsh-push-acc-addrow',
                    onClick: openAdd,
                  },
                    h(Icon, { name: 'plus', size: 12 }),
                    t('addAccountNew')),
                ])
            : null,
        ];
      }

      /* npm 有自己的一页：只显示 npm 的账号与包，不混进 GitHub 的内容。 */
      if (platform === 'npm') {
        return h('div', { className: 'dsh-push-root dsh-push-settings', style: densityStyle(density) },
          h('div', { className: 'dsh-push-settings-head' },
            h(PlatformSwitcher, { value: platform, onChange: switchPlatform, variant: 'settings' })),
          h('div', { className: 'dsh-push-settings-body' },
            h(NpmSection, { ctx })));
      }

      if (platform === 'cloudflare') {
        return h('div', { className: 'dsh-push-root dsh-push-settings', style: densityStyle(density) },
          h('div', { className: 'dsh-push-settings-head' },
            h(PlatformSwitcher, { value: platform, onChange: switchPlatform, variant: 'settings' })),
          h('div', { className: 'dsh-push-settings-body' },
            h(CloudflareSection, { ctx })));
      }

      return h('div', { className: 'dsh-push-root dsh-push-settings', style: densityStyle(density) },
        // GitHub 的一页，顶部同样有平台切换器。
        h('div', { className: 'dsh-push-settings-head' },
          h(PlatformSwitcher, { value: platform, onChange: switchPlatform, variant: 'settings' })),
        /* ── accounts ── */
        h('div', { className: 'dsh-push-group' },
          h('div', { className: 'dsh-push-group-head' },
            h('span', null, t('accountSection')),
            // Global, rarely-touched options live behind this gear instead of
            // occupying a permanent section below the account panels. It sits
            // in the section head's top-right corner, which is where the rest
            // of the host puts per-page options.
            h('button', {
              type: 'button',
              className: 'dsh-push-iconbtn dsh-push-gearbtn' + (connOpen ? ' is-on' : ''),
              title: t('connSection'),
              'aria-label': t('connSection'),
              'aria-expanded': connOpen ? 'true' : 'false',
              onClick: () => setConnOpen((v) => !v),
            }, h(Icon, { name: 'gear', size: 14 }))),
          h('div', { className: 'dsh-push-acc-stack' }, accountBody)),

        /* ── active-account panels ── */
        activeAccount
          ? [
            // Keyed by login: switching accounts must reload both remote panels.
            h(ContributionsSection, { key: 'contrib:' + activeAccount.login, ctx, login: activeAccount.login }),
            h(NotificationsSection, { key: 'notif:' + activeAccount.login, ctx }),
            h(ReposSection, {
              key: 'repos:' + activeAccount.login,
              ctx,
              onOpenAll: openAll,
            }),
          ]
          : null,
        state && !gitAvailable
          ? h('div', { className: 'dsh-push-error' }, t('errGitMissing'))
          : null,

        /* ── global options: a modal, not a section at the bottom ──
         *
         * These four fields are set once and then left alone, so inline they
         * pushed the account panels down and read as a stray block. A modal
         * keeps the overview page about the account and still gives the fields
         * a proper place to live (Escape / backdrop / × all close it). */
        h(Modal, {
          open: connOpen,
          onClose: () => setConnOpen(false),
          title: t('connSection'),
          footer: [
            h('div', { className: 'dsh-push-modal-status', key: 'status' },
              error ? h('div', { className: 'dsh-push-error' }, error) : null,
              savedAt ? h('div', { className: 'dsh-push-ok' }, t('saved')) : null),
            h(Btn, { key: 'close', onClick: () => setConnOpen(false) }, t('close')),
            h(Btn, {
              key: 'save',
              kind: 'primary',
              disabled: busy,
              onClick: saveSettings,
            }, t('save')),
          ],
        },
          h(Row, { title: t('oauthClientId'), hint: t('oauthClientIdHint') },
            h('input', {
              className: 'dsh-push-input',
              type: 'text',
              value: draft.oauthClientId,
              spellCheck: false,
              style: { width: '220px' },
              onChange: (e) => setDraft(Object.assign({}, draft, { oauthClientId: e.target.value })),
            })),

          h(Row, { title: t('gitPath'), hint: t('gitPathPlaceholder') },
            h('input', {
              className: 'dsh-push-input',
              type: 'text',
              placeholder: t('gitPathPlaceholder'),
              value: draft.gitPath,
              spellCheck: false,
              style: { width: '220px' },
              onChange: (e) => setDraft(Object.assign({}, draft, { gitPath: e.target.value })),
            })),

          h(Row, { title: t('defaultRemote') },
            h('input', {
              className: 'dsh-push-input',
              type: 'text',
              placeholder: t('defaultRemotePlaceholder'),
              value: draft.defaultRemote,
              spellCheck: false,
              style: { width: '140px' },
              onChange: (e) => setDraft(Object.assign({}, draft, { defaultRemote: e.target.value })),
            })),

          h(Row, { title: t('showPrivate') },
            h(Switch, {
              checked: draft.showPrivate,
              label: t('showPrivate'),
              onChange: (next) => setDraft(Object.assign({}, draft, { showPrivate: next })),
            })),

          /* 信息密度：同样属于全局设置，和上面的几项一起收在齿轮里。
           * 滑杆无级（85%–125%），右边三个按钮只是常用档的快捷方式。 */
          h(Row, { title: t('densityTitle'), hint: t('densityHint') },
            h('div', { className: 'dsh-push-density-controls' },
              h('input', {
                className: 'dsh-push-density-slider',
                type: 'range',
                min: DENSITY_MIN,
                max: DENSITY_MAX,
                step: 1,
                value: density,
                'aria-label': t('densityTitle'),
                onChange: (event) => setDensity(Number(event.target.value)),
              }),
              h('span', { className: 'dsh-push-density-value' }, density + '%'),
              h('div', { className: 'dsh-push-density-presets' },
                DENSITY_PRESETS.map((preset) => h('button', {
                  key: preset.id,
                  type: 'button',
                  className: 'dsh-push-density-preset' + (density === preset.value ? ' is-on' : ''),
                  onClick: () => setDensity(preset.value),
                }, t('density_' + preset.id)))))),

          /* git availability is a machine-wide fact, so it belongs with the
             other global options rather than on the account overview. */
          h('div', { className: 'dsh-push-row', style: { borderBottom: 'none' } },
            h('div', { className: 'dsh-push-row-label' },
              h('div', { className: 'dsh-push-row-hint' },
                t('gitVersion') + ': '
                + ((state && state.gitVersion) || (state ? t('gitMissing') : t('loading'))))),
            h(Btn, { onClick: load }, t('refresh')))));
    }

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
/* ───────────── npm 模块：账号与包 ───────────── */

/**
 * DevDock 的 npm 模块。
 *
 * 只做只读的事：认账号、列自己维护的包、看某个包的版本与 dist-tags。
 * 刻意不做发布——npm 的发布强制 2FA，非交互场景拿不到 OTP，做一个
 * "点了没反应"的发布按钮比不做更糟。
 *
 * @param {{ctx: object}} props
 */
/**
 * npm 账号选择器（面板头部用）。
 *
 * 和 GitHub 面板头部的行为一致：显示当前账号、可以就地切换、切换后通知
 * 父级重新读取数据。没有账号时不渲染空下拉，而是给一条去设置添加入口。
 *
 * @param {{ctx: object, onChange?: () => void, compact?: boolean}} props
 */
function NpmAccountPicker(props) {
  const ctx = props.ctx;
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await api(ctx, API + '/npm/accounts');
      setData(next || { accounts: [], activeId: null });
      npmAccountCache.length = 0;
      if (next && Array.isArray(next.accounts)) npmAccountCache.push(...next.accounts);
    } catch {
      setData({ accounts: [], activeId: null });
    }
  }, [ctx]);

  useEffect(() => { load(); }, [load]);

  const switchTo = async (id) => {
    if (!id) return;
    setBusy(true);
    try {
      await api(ctx, API + '/npm/account/active', { method: 'POST', body: { id } });
      await load();
      if (typeof props.onChange === 'function') props.onChange();
    } catch (err) {
      // 失败时不做乐观更新：界面停在旧账号，错误交给上层提示。
      if (typeof props.onError === 'function') props.onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const list = (data && data.accounts) || [];
  if (list.length === 0) return null;
  const activeId = data ? data.activeId : null;

  return h('div', { className: 'dsh-push-npm-picker' },
    h(NpmMark, { size: 14 }),
    h('select', {
      className: 'dsh-push-select dsh-push-npm-picker-select',
      value: activeId || '',
      'aria-label': t('npmAccountSwitch'),
      disabled: busy,
      onChange: (e) => switchTo(e.target.value),
    }, list.map((account) => h('option', {
      key: account.id,
      value: account.id,
    }, account.login))));
}

/* ───────────── 统一项目审查（一次覆盖 git + npm） ───────────── */

/**
 * 把审查结果整理成可复制的提示词。
 *
 * 用户原来的做法是手动把问题复制给智能体——这一步应该由界面代劳。
 *
 * @param {object[]} findings 选中的问题
 * @param {string} cwd 项目目录
 * @returns {string}
 */
function buildFixPrompt(findings, cwd) {
  const lines = [
    '请修复以下审查发现的问题。',
    '',
    '项目目录：' + (cwd || '（未指定）'),
    '需要修复 ' + findings.length + ' 处：',
    '',
  ];
  for (const [index, finding] of findings.entries()) {
    lines.push((index + 1) + '. [' + finding.severity + '] ' + finding.title);
    if (finding.file) lines.push('   文件：' + finding.file);
    if (finding.line) lines.push('   行号：' + finding.line);
    if (finding.detail) lines.push('   说明：' + finding.detail);
    lines.push('');
  }
  lines.push('要求：只修改上述问题涉及的地方，不要顺带重构无关代码。');
  lines.push('修改完成后列出每个文件改了什么。');
  return lines.join('\n');
}

/**
 * 项目级审查：一次跑完，覆盖 git 未提交改动与 npm 包内容。
 *
 * 与之前两个独立审查的区别：
 *   - 内容一次收齐，模型只看一遍，同一问题不会报两遍
 *   - 每条结果带 scope（git / npm），界面据此分组
 *   - 结果可多选，能一键复制修复提示词
 *
 * @param {{open: boolean, ctx: object, cwd: string, onClose: () => void,
 *   onReviewed?: (result: object) => void, initialStep?: string}} props
 */
function ProjectReviewDialog(props) {
  const ctx = props.ctx;
  const [step, setStep] = useState('configure');
  const [presets, setPresets] = useState({ builtin: [], custom: [], categories: [] });
  const [models, setModels] = useState({ providers: [], default: null });
  const [picked, setPicked] = useState({});
  const [customPrompt, setCustomPrompt] = useState('');
  const [modelValue, setModelValue] = useState({ provider: '', model: '', reasoningEffort: '' });
  const [includeGit, setIncludeGit] = useState(true);
  const [includePack, setIncludePack] = useState(true);
  const [result, setResult] = useState(props.initialResult || null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  /* 结果页里被勾选的问题（用于一键复制修复提示词）。 */
  const [chosenFindings, setChosenFindings] = useState({});
  const [copied, setCopied] = useState(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  /* 打开时若已带结果（用户点了摘要卡片），直接进结果页。 */
  useEffect(() => {
    if (!props.open) return;
    if (props.initialResult) {
      setResult(props.initialResult);
      setStep('result');
    } else if (!result) {
      setStep(props.initialStep || 'configure');
    }
  }, [props.open, props.initialResult, props.initialStep, result]);

  useEffect(() => {
    if (!props.open) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const data = await api(ctx, API + '/review/presets');
        if (cancelled || !aliveRef.current) return;
        setPresets({
          builtin: (data && data.builtin) || [],
          custom: (data && data.custom) || [],
          categories: (data && data.categories) || [],
        });
      } catch (err) {
        if (!cancelled && aliveRef.current) setError(err.message);
      }
      try {
        const data = await api(ctx, API + '/review/models');
        if (cancelled || !aliveRef.current) return;
        setModels({ providers: (data && data.providers) || [], default: (data && data.default) || null });
        if (data && data.default) {
          setModelValue({
            provider: data.default.provider || '',
            model: data.default.model || '',
            reasoningEffort: data.default.reasoningEffort || '',
          });
        }
      } catch { /* 没有模型也能只跑规则扫描 */ }
    })();
    return () => { cancelled = true; };
  }, [ctx, props.open]);

  useEffect(() => {
    if (!running) return undefined;
    const startedAt = Date.now();
    setElapsedMs(0);
    const timer = setInterval(() => {
      if (aliveRef.current) setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);

  const togglePreset = (id) => setPicked((prev) => ({ ...prev, [id]: !prev[id] }));
  const allPresets = [...presets.builtin, ...presets.custom];
  const selectedIds = Object.keys(picked).filter((id) => picked[id]);
  const providerList = models.providers || [];
  const activeProvider = providerList.find((row) => row.id === modelValue.provider);
  const modelList = (activeProvider && activeProvider.models) || [];

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    setChosenFindings({});
    setStep('running');
    try {
      const data = await api(ctx, API + '/review/project', {
        method: 'POST',
        body: {
          path: props.cwd,
          presetIds: selectedIds,
          customPrompt: customPrompt.trim(),
          provider: modelValue.provider,
          model: modelValue.model,
          reasoningEffort: modelValue.reasoningEffort || undefined,
          includeGit,
          includePack,
        },
      });
      if (!aliveRef.current) return;
      setResult(data);
      setStep('result');
      if (typeof props.onReviewed === 'function') props.onReviewed(data);
    } catch (err) {
      if (!aliveRef.current) return;
      setError(err.message);
      setStep('configure');
    } finally {
      if (aliveRef.current) setRunning(false);
    }
  };

  const close = () => {
    setRunning(false);
    setError('');
    props.onClose();
  };

  if (!props.open) return null;

  /* ---- 配置页 ---- */
  const configureBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('pjReviewTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button', className: 'dsh-push-iconbtn',
        title: t('rvClose'), 'aria-label': t('rvClose'), onClick: close,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-sub', key: 'model' },
      h('span', { className: 'dsh-push-rv-sub-label' }, t('rvModel')),
      h('select', {
        className: 'dsh-push-select',
        value: modelValue.provider,
        onChange: (e) => setModelValue({ provider: e.target.value, model: '', reasoningEffort: '' }),
      },
        h('option', { value: '' }, t('rvNoModel')),
        providerList.map((row) => h('option', { key: row.id, value: row.id }, row.name || row.id))),
      h('select', {
        className: 'dsh-push-select',
        value: modelValue.model,
        disabled: modelList.length === 0,
        onChange: (e) => setModelValue(Object.assign({}, modelValue, { model: e.target.value, reasoningEffort: '' })),
      },
        h('option', { value: '' }, '—'),
        modelList.map((row) => h('option', { key: row.id, value: row.id }, row.name || row.id)))),

    /* 审查范围：这是「统一入口」的核心，一个开关决定覆盖哪些内容。 */
    h('div', { className: 'dsh-push-rv-sub', key: 'scope' },
      h('span', { className: 'dsh-push-rv-sub-label' }, t('pjScope')),
      h('label', { className: 'dsh-push-inline' },
        h('input', {
          type: 'checkbox', checked: includeGit,
          onChange: (e) => setIncludeGit(e.target.checked),
        }),
        h('span', { className: 'dsh-push-row-hint' }, t('pjScopeGit'))),
      h('label', { className: 'dsh-push-inline' },
        h('input', {
          type: 'checkbox', checked: includePack,
          onChange: (e) => setIncludePack(e.target.checked),
        }),
        h('span', { className: 'dsh-push-row-hint' }, t('pjScopeNpm')))),

    h('div', { className: 'dsh-push-rv-divider', key: 'd1' }),

    h('div', { className: 'dsh-push-rv-scroll', key: 'presets' },
      presets.categories.map((category) => {
        const inCategory = allPresets.filter((preset) => preset.category === category.id);
        if (inCategory.length === 0) return null;
        return h('div', { className: 'dsh-push-rv-group', key: category.id },
          h('div', { className: 'dsh-push-rv-group-head' }, category.label || category.title),
          h('div', { className: 'dsh-push-rv-cards' }, inCategory.map((preset) => {
            const on = Boolean(picked[preset.id]);
            return h('button', {
              key: preset.id, type: 'button',
              className: 'dsh-push-rv-card' + (on ? ' is-on' : ''),
              'aria-pressed': on ? 'true' : 'false',
              onClick: () => togglePreset(preset.id),
            },
              h('span', { className: 'dsh-push-rv-card-check' },
                on ? h(Icon, { name: 'check', size: 11 }) : null),
              h('span', { className: 'dsh-push-rv-card-main' },
                h('span', { className: 'dsh-push-rv-card-title' }, preset.title),
                h('span', { className: 'dsh-push-rv-card-desc' }, preset.description || '')));
          })));
      })),

    h('div', { className: 'dsh-push-rv-divider', key: 'd2' }),

    h('div', { className: 'dsh-push-rv-custom', key: 'custom' },
      h('div', { className: 'dsh-push-rv-custom-head' }, h('span', null, t('rvCustomPrompt'))),
      h('textarea', {
        className: 'dsh-push-rv-textarea',
        placeholder: t('rvCustomPlaceholder'),
        value: customPrompt,
        onChange: (e) => setCustomPrompt(e.target.value),
      })),

    props.cwd === ''
      ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'nodir' }, t('pjNeedDir'))
      : null,
    error ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'err' }, error) : null,
  ];

  /* ---- 运行中 ---- */
  const runningBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('pjReviewRunning')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button', className: 'dsh-push-iconbtn',
        title: t('rvClose'), 'aria-label': t('rvClose'), onClick: close,
      }, h(Icon, { name: 'close', size: 13 }))),
    h('div', { className: 'dsh-push-rv-scroll', key: 'body' },
      h('div', { className: 'dsh-push-npm-reviewrunning' },
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot' + (includeGit ? ' is-done' : '') }),
          h('span', null, t('pjStepGit'))),
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot' + (includePack ? ' is-done' : '') }),
          h('span', null, t('pjStepNpm'))),
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot is-active' }),
          h('span', null, modelValue.model
            ? t('pjStepModel', { model: modelValue.model })
            : t('pjStepRules'))),
        h('div', { className: 'dsh-push-npm-elapsed' },
          t('npmReviewElapsed', { s: Math.floor(elapsedMs / 1000) })),
        h('div', { className: 'dsh-push-hint' }, t('pjWaitHint')))),
  ];

  /* ---- 结果页：可多选 + 一键复制修复提示词 ---- */
  const findings = (result && result.findings) || [];
  const chosenList = findings.filter((row, index) => chosenFindings[index]);
  const toggleFinding = (index) => setChosenFindings((prev) => ({ ...prev, [index]: !prev[index] }));
  const allChosen = findings.length > 0 && chosenList.length === findings.length;

  const copyFix = async () => {
    const target = chosenList.length > 0 ? chosenList : findings;
    const ok = await copyText(buildFixPrompt(target, props.cwd));
    if (aliveRef.current) {
      setCopied(ok);
      setTimeout(() => { if (aliveRef.current) setCopied(false); }, 2000);
    }
  };

  const findingCard = (finding, index) => h('label', {
    key: index,
    className: 'dsh-push-rv-finding ' + (SEVERITY_TONE[finding.severity] || '')
      + (chosenFindings[index] ? ' is-picked' : ''),
  },
    h('input', {
      type: 'checkbox',
      className: 'dsh-push-rv-finding-pick',
      checked: Boolean(chosenFindings[index]),
      onChange: () => toggleFinding(index),
    }),
    h('span', { className: 'dsh-push-rv-finding-body' },
      h('span', { className: 'dsh-push-rv-finding-head' },
        h('span', { className: 'dsh-push-rv-sev' },
          h('span', { className: 'dsh-push-rv-dot' }),
          t(SEVERITY_LABEL[finding.severity] || 'rvSeverityInfo')),
        finding.scope
          ? h('span', { className: 'dsh-push-pill dsh-push-pill--idle' }, finding.scope)
          : null,
        h('span', { className: 'dsh-push-rv-finding-title' }, finding.title)),
      finding.detail ? h('span', { className: 'dsh-push-rv-finding-detail' }, finding.detail) : null,
      finding.file ? h('span', { className: 'dsh-push-rv-finding-file' }, finding.file) : null));

  const resultBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('pjReviewResult')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button', className: 'dsh-push-iconbtn',
        title: t('rvClose'), 'aria-label': t('rvClose'), onClick: close,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-summary', key: 'summary' }, (result && result.summary) || ''),

    result && result.degraded
      ? h('div', { className: 'dsh-push-rv-muted', key: 'degraded' }, t('rvDegraded'))
      : null,

    result && (result.skipped || []).length > 0
      ? h('div', { className: 'dsh-push-rv-muted', key: 'skipped' },
        t('pjSkipped') + ' ' + result.skipped.map((row) => row.scope + '：' + row.reason).join('；'))
      : null,

    h('div', { className: 'dsh-push-rv-scroll', key: 'findings' },
      findings.length === 0
        ? h('div', { className: 'dsh-push-ok' }, t('rvNoFindings'))
        : h('div', { className: 'dsh-push-rv-findings' }, findings.map(findingCard))),
  ];

  /* ---- footer ---- */
  const configureFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'count' },
      selectedIds.length > 0 ? t('rvSelected', { n: selectedIds.length }) : t('rvSelectionEmpty')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'cancel', onClick: close }, t('rvCancel')),
    h(Btn, {
      key: 'run', kind: 'primary',
      disabled: running || props.cwd === '',
      onClick: run,
    }, t('pjRun')),
  ];

  const runningFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'busy' }, t('rvRunningFooter')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'cancel', onClick: close }, t('rvCancel')),
  ];

  const resultFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'count' },
      chosenList.length > 0
        ? t('pjChosen', { n: chosenList.length })
        : t('pjChooseHint')),
    /* 全选/取消全选：问题多时不用一个个点。 */
    findings.length > 1
      ? h(Btn, {
        key: 'all',
        mini: true,
        onClick: () => {
          const next = {};
          if (!allChosen) findings.forEach((row, index) => { next[index] = true; });
          setChosenFindings(next);
        },
      }, allChosen ? t('pjChooseNone') : t('pjChooseAll'))
      : null,
    h(Btn, {
      key: 'copy',
      mini: true,
      disabled: findings.length === 0,
      onClick: copyFix,
    }, copied ? t('pjCopied') : t('pjCopyPrompt')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'again', onClick: () => { setResult(null); setStep('configure'); } }, t('rvRunAgain')),
    h(Btn, { key: 'done', kind: 'primary', onClick: close }, t('rvDone')),
  ];

  return h(Modal, {
    open: props.open,
    bare: true,
    wide: true,
    onClose: close,
    footer: step === 'result' ? resultFooter : (step === 'running' ? runningFooter : configureFooter),
  }, step === 'running' ? runningBody : (step === 'result' ? resultBody : configureBody));
}

/* ───────────── npm 发布前审查（复用 GitHub 那套选择方式） ───────────── */

/**
 * 发布前审查对话框。
 *
 * 选择方式与 GitHub 的推送前审查完全一致：勾选审查项、选模型与思考强度、
 * 可加自定义要求。差别只在审查对象——那边看 git diff，这里看「即将发布
 * 的包内容」。
 *
 * 复用同一个 /review/presets 与 /review/models 数据源，所以用户在设置里
 * 保存的自定义预设，两边都能用。
 *
 * @param {{open: boolean, ctx: object, cwd: string, onClose: () => void,
 *   onReviewed?: (result: object) => void}} props
 */
function NpmReviewDialog(props) {
  const ctx = props.ctx;
  const [step, setStep] = useState('configure');
  const [presets, setPresets] = useState({ builtin: [], custom: [], categories: [] });
  const [models, setModels] = useState({ providers: [], default: null });
  const [picked, setPicked] = useState({});
  const [customPrompt, setCustomPrompt] = useState('');
  const [modelValue, setModelValue] = useState({ provider: '', model: '', reasoningEffort: '' });
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  // 已用时间：让「还在跑」和「卡死了」可以区分。
  const [elapsedMs, setElapsedMs] = useState(0);
  /* 运行期间每秒刷新已用时间。清理函数确保关闭后不再计时。
   * 这个计时器是「让人理解在等什么」的关键：
   * 没有它，界面停在同一个画面，用户无法区分「还在跑」与「卡死了」。 */
  useEffect(() => {
    if (!running) return undefined;
    const startedAt = Date.now();
    setElapsedMs(0);
    const timer = setInterval(() => {
      if (aliveRef.current) setElapsedMs(Date.now() - startedAt);
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  /* 每次打开都重新拉目录：设置里刚改的预设应当立即可见。 */
  useEffect(() => {
    if (!props.open) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const data = await api(ctx, API + '/review/presets');
        if (cancelled || !aliveRef.current) return;
        setPresets({
          builtin: (data && data.builtin) || [],
          custom: (data && data.custom) || [],
          categories: (data && data.categories) || [],
        });
      } catch (err) {
        if (!cancelled && aliveRef.current) setError(err.message);
      }
      try {
        const data = await api(ctx, API + '/review/models');
        if (cancelled || !aliveRef.current) return;
        setModels({
          providers: (data && data.providers) || [],
          default: (data && data.default) || null,
        });
        if (data && data.default) {
          setModelValue({
            provider: data.default.provider || '',
            model: data.default.model || '',
            reasoningEffort: data.default.reasoningEffort || '',
          });
        }
      } catch { /* 没有模型也能只跑规则扫描 */ }
    })();
    return () => { cancelled = true; };
  }, [ctx, props.open]);

  const reset = () => {
    setStep('configure');
    setResult(null);
    setError('');
    setRunning(false);
  };

  const togglePreset = (id) => setPicked((prev) => ({ ...prev, [id]: !prev[id] }));

  const allPresets = [...presets.builtin, ...presets.custom];
  const selectedIds = Object.keys(picked).filter((id) => picked[id]);

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    setStep('running');
    try {
      const data = await api(ctx, API + '/npm/review/run', {
        method: 'POST',
        body: {
          path: props.cwd,
          presetIds: selectedIds,
          customPrompt: customPrompt.trim(),
          provider: modelValue.provider,
          model: modelValue.model,
          reasoningEffort: modelValue.reasoningEffort || undefined,
        },
      });
      if (!aliveRef.current) return;
      setResult(data);
      setStep('result');
      if (typeof props.onReviewed === 'function') props.onReviewed(data);
    } catch (err) {
      if (!aliveRef.current) return;
      setError(err.message);
      setStep('configure');
    } finally {
      if (aliveRef.current) setRunning(false);
    }
  };

  if (!props.open) return null;

  const providerList = models.providers || [];
  const activeProvider = providerList.find((row) => row.id === modelValue.provider);
  const modelList = (activeProvider && activeProvider.models) || [];

  /* ---- 配置页：结构与 GitHub 的 ReviewDialog 一致 ---- */
  const configureBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('npmReviewTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-sub', key: 'model' },
      h('span', { className: 'dsh-push-rv-sub-label' }, t('rvModel')),
      h('select', {
        className: 'dsh-push-select',
        value: modelValue.provider,
        onChange: (e) => setModelValue({ provider: e.target.value, model: '', reasoningEffort: '' }),
      },
        h('option', { value: '' }, t('rvNoModel')),
        providerList.map((row) => h('option', { key: row.id, value: row.id }, row.name || row.id))),
      h('select', {
        className: 'dsh-push-select',
        value: modelValue.model,
        disabled: modelList.length === 0,
        onChange: (e) => setModelValue(Object.assign({}, modelValue, { model: e.target.value, reasoningEffort: '' })),
      },
        h('option', { value: '' }, '—'),
        modelList.map((row) => h('option', { key: row.id, value: row.id }, row.name || row.id)))),

    h('div', { className: 'dsh-push-rv-divider', key: 'd1' }),

    /* 唯一可滚动的区域：预设可能很多，其余部分保持不动、页脚始终可达。 */
    h('div', { className: 'dsh-push-rv-scroll', key: 'presets' },
      presets.categories.map((category) => {
        const inCategory = allPresets.filter((preset) => preset.category === category.id);
        if (inCategory.length === 0) return null;
        return h('div', { className: 'dsh-push-rv-group', key: category.id },
          h('div', { className: 'dsh-push-rv-group-head' }, category.label || category.title),
          h('div', { className: 'dsh-push-rv-cards' }, inCategory.map((preset) => {
            const on = Boolean(picked[preset.id]);
            return h('button', {
              key: preset.id,
              type: 'button',
              className: 'dsh-push-rv-card' + (on ? ' is-on' : ''),
              'aria-pressed': on ? 'true' : 'false',
              onClick: () => togglePreset(preset.id),
            },
              h('span', { className: 'dsh-push-rv-card-check' },
                on ? h(Icon, { name: 'check', size: 11 }) : null),
              h('span', { className: 'dsh-push-rv-card-main' },
                h('span', { className: 'dsh-push-rv-card-title' }, preset.title),
                h('span', { className: 'dsh-push-rv-card-desc' }, preset.description || '')));
          })));
      })),

    h('div', { className: 'dsh-push-rv-divider', key: 'd2' }),

    h('div', { className: 'dsh-push-rv-custom', key: 'custom' },
      h('div', { className: 'dsh-push-rv-custom-head' },
        h('span', null, t('rvCustomPrompt'))),
      h('textarea', {
        className: 'dsh-push-rv-textarea',
        placeholder: t('rvCustomPlaceholder'),
        value: customPrompt,
        onChange: (e) => setCustomPrompt(e.target.value),
      })),

    props.cwd === ''
      ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'nodir' }, t('npmReviewNeedDir'))
      : null,
    error ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'err' }, error) : null,
  ];

  const configureFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'count' },
      selectedIds.length > 0
        ? t('rvSelected', { n: selectedIds.length })
        : t('rvSelectionEmpty')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h('span', { className: 'dsh-push-rv-muted', key: 'busyhint' },
      running ? t('rvRunningFooter') : ''),
    h(Btn, { key: 'cancel', onClick: props.onClose }, t('rvCancel')),
    h(Btn, {
      key: 'run',
      kind: 'primary',
      disabled: running || props.cwd === '',
      onClick: run,
    }, running ? t('rvRunning') : t('rvRun')),
  ];

  /* ---- 结果页 ---- */
  const findings = (result && result.findings) || [];
  const blockers = findings.filter((row) => row.severity === 'blocker').length;

  const resultBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('npmReviewResultTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-summary', key: 'summary' },
      (result && result.summary) || ''),

    result && result.degraded
      ? h('div', { className: 'dsh-push-rv-muted', key: 'degraded' }, t('rvDegraded'))
      : null,
    props.cwd === ''
      ? null
      : null,

    h('div', { className: 'dsh-push-rv-scroll', key: 'findings' },
      findings.length === 0
        ? h('div', { className: 'dsh-push-ok' }, t('rvNoFindings'))
        : h('div', { className: 'dsh-push-rv-findings' }, findings.map((finding, index) => h('div', {
          key: (finding.id || finding.file || 'f') + ':' + index,
          className: 'dsh-push-rv-finding ' + (SEVERITY_TONE[finding.severity] || ''),
        },
          h('div', { className: 'dsh-push-rv-finding-head' },
            h('span', { className: 'dsh-push-rv-sev' },
              h('span', { className: 'dsh-push-rv-dot' }),
              t(SEVERITY_LABEL[finding.severity] || 'rvSeverityInfo')),
            h('span', { className: 'dsh-push-rv-finding-title' }, finding.title)),
          finding.detail
            ? h('div', { className: 'dsh-push-rv-finding-detail' }, finding.detail)
            : null,
          finding.file
            ? h('div', { className: 'dsh-push-rv-finding-file' }, finding.file)
            : null)))),

    blockers > 0
      ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'blocked' }, t('npmReviewBlocker'))
      : null,
  ];

  const resultFooter = [
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'again', onClick: reset }, t('rvRunAgain')),
    h(Btn, { key: 'done', kind: 'primary', onClick: () => { reset(); props.onClose(); } }, t('rvDone')),
  ];

  /* ---- 运行中：说明正在做什么，并显示已用时间 ---- */
  const runningBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('npmReviewRunningTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-scroll', key: 'body' },
      h('div', { className: 'dsh-push-npm-reviewrunning' },
        /* 三步说明：用户能对上「现在到哪一步了」。 */
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot is-done' }),
          h('span', null, t('npmReviewStep1'))),
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot is-done' }),
          h('span', null, t('npmReviewStep2'))),
        h('div', { className: 'dsh-push-npm-step' },
          h('span', { className: 'dsh-push-npm-step-dot is-active' }),
          h('span', null,
            modelValue.model
              ? t('npmReviewStep3Model', { model: modelValue.model })
              : t('npmReviewStep3Rules'))),

        h('div', { className: 'dsh-push-npm-elapsed' },
          t('npmReviewElapsed', { s: Math.floor(elapsedMs / 1000) })),

        h('div', { className: 'dsh-push-hint' }, t('npmReviewWaitHint')),

        /* 没有模型时会很快，有模型则可能需要几十秒。 */
        modelValue.model
          ? h('div', { className: 'dsh-push-row-hint' }, t('npmReviewSlowHint'))
          : null)),
  ];

  return h(Modal, {
    open: props.open,
    // bare：对话框自己渲染头部（标题 + 关闭），避免出现两条标题栏。
    bare: true,
    wide: true,
    onClose: () => { reset(); props.onClose(); },
    footer: step === 'result' ? resultFooter : configureFooter,
  }, step === 'running' ? runningBody
    : (step === 'result' ? resultBody : configureBody));
}
/* ───────────── npm 包卡片 + 管理弹窗（对齐 GitHub 的列表/卡片） ───────────── */

/**
 * 一张包卡片。
 *
 * 结构与 RepoCard 一致：固定的最小高度、描述只占两行、指标固定在底部，
 * 这样一排卡片永远对齐。npm 没有 star/fork，对应的位置放版本数、体积
 * 和最近发布时间——同样是「一眼能比的三个数字」。
 *
 * @param {{pkg: object, size: string, onOpen: () => void, onManage: () => void}} props
 */
function NpmPackageCard(props) {
  const pkg = props.pkg || {};
  const large = props.size === 'large';
  const canInstall = typeof pkg.name === 'string' && pkg.name !== '';

  return h('div', {
    className: 'dsh-push-pkgcard' + (large ? ' dsh-push-pkgcard--large' : ''),
  },
    h('div', { className: 'dsh-push-pkgcard-head' },
      h('span', { className: 'dsh-push-pkgcard-name', title: pkg.name }, pkg.name),
      pkg.version
        ? h('span', { className: 'dsh-push-pill dsh-push-pill--idle' }, 'v' + pkg.version)
        : null),

    h('div', { className: 'dsh-push-pkgcard-meta' },
      h(Icon, { name: 'branch', size: 11 }),
      h('span', null, pkg.date ? t('npmUpdated') + ' ' + relativeTime(pkg.date) : t('npmNoDate'))),

    h('div', { className: 'dsh-push-pkgcard-desc' },
      pkg.description || h('span', { className: 'dsh-push-rv-muted' }, t('npmNoDescription'))),

    h('div', { className: 'dsh-push-pkgcard-metrics' },
      h('span', { className: 'dsh-push-pkgcard-metric' },
        h(Icon, { name: 'branch', size: 11 }),
        h('span', null, pkg.versions || '—')),
      pkg.license
        ? h('span', { className: 'dsh-push-pkgcard-metric' }, pkg.license)
        : null,
      pkg.owned === false
        ? h('span', { className: 'dsh-push-pkgcard-metric dsh-push-rv-muted' }, t('npmNotMine'))
        : null),

    h('div', { className: 'dsh-push-pkgcard-actions' },
      h(Btn, { mini: true, onClick: props.onManage }, t('manageOpen')),
      canInstall
        ? h(Btn, {
          mini: true,
          onClick: () => copyText('npm i ' + pkg.name),
        }, t('npmCopyInstall'))
        : null));
}

/**
 * npm 包的列表行。
 *
 * 与 RepoCard 的列表模式对应：名字点开管理弹窗，其余部分展开详情。
 */
function NpmPackageRow(props) {
  const pkg = props.pkg || {};
  const open = Boolean(props.expanded);
  return h('div', { className: 'dsh-push-repo' },
    h('div', { className: 'dsh-push-repo-head', onClick: props.onToggle },
      h(Icon, { name: 'chevron', size: 12 }),
      h('button', {
        type: 'button',
        className: 'dsh-push-repo-name dsh-push-repo-name--link',
        title: pkg.name + ' — ' + t('manageOpen'),
        onClick: (event) => {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          props.onManage();
        },
      }, pkg.name),
      pkg.version ? h('span', { className: 'dsh-push-pill' }, 'v' + pkg.version) : null,
      h('span', { className: 'dsh-push-repo-meta' },
        pkg.date ? relativeTime(pkg.date) : '—')),

    pkg.description
      ? h('div', { className: 'dsh-push-repo-desc', title: pkg.description }, pkg.description)
      : null,

    open
      ? h('div', { className: 'dsh-push-repo-detail' },
        h('div', { className: 'dsh-push-row-hint' },
          t('npmFactVersions') + ': ' + (pkg.versions || '—')
          + (pkg.license ? ' · ' + pkg.license : '')),

        h('div', { className: 'dsh-push-npm-install' },
          h('code', { className: 'dsh-push-mono' }, 'npm i ' + pkg.name),
          h(Btn, { mini: true, onClick: () => copyText('npm i ' + pkg.name) },
            t('npmCopyInstall'))),

        h('div', { className: 'dsh-push-actions' },
          h(Btn, { onClick: props.onManage }, t('manageOpen')),
          pkg.links && pkg.links.npm
            ? h('a', {
              className: 'dsh-push-btn',
              href: pkg.links.npm,
              target: '_blank',
              rel: 'noreferrer',
            }, h(Icon, { name: 'external', size: 12 }), t('repoOpen'))
            : null))
      : null);
}

/**
 * npm 包管理弹窗。
 *
 * 意图与 RepoManageModal 完全对齐：一个居中弹窗，顶部是包名与状态，下面
 * 分「概览 / 版本 / 设置」三页。发布新版本也在这里，因为「发布」本就是
 * 这个包的一个动作，而不是一个独立页面。
 *
 * 与 GitHub 那个弹窗的差别只在字段：npm 没有协作者/分支，换成 dist-tags
 * 与依赖；发布用版本号 + 标签，而不是 tag + release notes。
 *
 * @param {{open: boolean, ctx: object, pkg: object, cwd?: string, onClose: () => void, onChanged?: () => void}} props
 */
function NpmPackageModal(props) {
  const ctx = props.ctx;
  const pkg = props.pkg || {};
  const name = typeof pkg.name === 'string' ? pkg.name : '';
  // 从包列表打开时没有目录，所以这个弹窗自己解析一个：
  // 有 props.cwd 用它，否则用用户在目录条里选的。
  const dirState = useNpmDir(ctx, props.cwd || '');
  const cwd = dirState.dir;
  const open = Boolean(props.open && name !== '');

  const [tab, setTab] = useState('overview');
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  /* 发布表单 */
  const [publishVersion, setPublishVersion] = useState('');
  const [publishTag, setPublishTag] = useState('latest');
  const [otp, setOtp] = useState('');
  const [needOtp, setNeedOtp] = useState(false);
  const [publishArm, setPublishArm] = useState(false);
  /* 发布前审查：与 GitHub 推送一致的两步流程。 */
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDone, setReviewDone] = useState(null);

  const aliveRef = useRef(true);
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
    if (name === '') return;
    setLoading(true);
    setError('');
    try {
      const data = await api(ctx, API + '/npm/package?name=' + encodeURIComponent(name));
      if (!aliveRef.current) return;
      const info = data && data.pkg ? data.pkg : null;
      setDetail(info);
      // 发布版本默认填「下一个补丁版」，省掉一次手算。
      if (info && info.latestVersion) {
        const parts = String(info.latestVersion).split('.');
        const patch = Number(parts[2] || 0);
        if (Number.isFinite(patch)) {
          setPublishVersion(parts[0] + '.' + parts[1] + '.' + (patch + 1));
        }
      }
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, [ctx, name]);

  useEffect(() => {
    if (!open) return;
    setTab('overview');
    setDetail(null);
    setError('');
    setNotice('');
    setPublishArm(false);
    setNeedOtp(false);
    setOtp('');
    load();
  }, [open, load]);

  const publish = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await api(ctx, API + '/npm/publish', {
        method: 'POST',
        body: { path: cwd, otp: otp.trim(), tag: publishTag.trim() },
      });
      if (aliveRef.current) {
        setNotice(t('npmPublished', { name: data.name, version: data.version }));
        setPublishArm(false);
        setNeedOtp(false);
        setOtp('');
      }
      await load();
      if (typeof props.onChanged === 'function') props.onChanged();
    } catch (err) {
      if (err.code === 'UNAUTHORIZED') setNeedOtp(true);
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  };

  if (!open) return null;

  const facts = detail
    ? h('div', { className: 'dsh-push-npm-facts' },
      packageFact(t('npmFactVersions'), String(detail.versionCount)),
      packageFact(t('npmFactSize'), formatBytes(detail.unpackedSize)),
      packageFact(t('npmFactFiles'), detail.fileCount === null ? '—' : String(detail.fileCount)),
      packageFact(t('npmFactLicense'), detail.license || '—'),
      packageFact(t('npmFactDeps'), String(Object.keys(detail.dependencies || {}).length)))
    : null;

  const overview = h('div', { className: 'dsh-push-modal-page' },
    facts,
    detail
      ? h('div', { className: 'dsh-push-npm-install' },
        h('code', { className: 'dsh-push-mono' }, 'npm i ' + detail.name + '@' + detail.latestVersion),
        h(Btn, {
          mini: true,
          onClick: () => copyText('npm i ' + detail.name + '@' + detail.latestVersion),
        }, t('npmCopyInstall')))
      : null,
    detail && Object.keys(detail.distTags || {}).length > 0
      ? h('div', { className: 'dsh-push-field' },
        h('span', { className: 'dsh-push-field-label' }, t('npmDistTags')),
        h('div', { className: 'dsh-push-chips' },
          Object.entries(detail.distTags).map(([tag, version]) =>
            h('span', { key: tag, className: 'dsh-push-pill' }, tag + ' → ' + version))))
      : null,
    detail && Object.keys(detail.dependencies || {}).length > 0
      ? h('div', { className: 'dsh-push-field' },
        h('span', { className: 'dsh-push-field-label' }, t('npmDepsOfLatest')),
        h('div', { className: 'dsh-push-npm-depnames' },
          Object.entries(detail.dependencies).slice(0, 30).map(([dep, range]) =>
            h('span', { key: dep, className: 'dsh-push-pill dsh-push-pill--idle' },
              dep + ' ' + range))))
      : null,
    detail && detail.repository
      ? h('div', { className: 'dsh-push-row-hint' }, detail.repository)
      : null);

  const versions = h('div', { className: 'dsh-push-modal-page' },
    detail
      ? h('div', { className: 'dsh-push-npm-versions' },
        detail.versions.map(renderVersionRow))
      : h('div', { className: 'dsh-push-hint' }, loading ? t('loading') : '—'));

  /* 发布页：这是「发布版本」的入口，也是这个弹窗存在的主要理由之一。 */
  const publishPage = h('div', { className: 'dsh-push-modal-page' },
    /* 目录条放在最上面：没有目录时它就是「选择目录」的入口，
     * 而不是让用户对着一句错误提示束手无策。 */
    h(NpmDirBar, {
      ctx,
      dir: cwd,
      onPick: dirState.pick,
      onClear: dirState.clear,
    }),
    h('div', { className: 'dsh-push-hint' }, t('npmPublishHint')),

    h('div', { className: 'dsh-push-field' },
      h('span', { className: 'dsh-push-field-label' }, t('npmPublishTag')),
      h('input', {
        className: 'dsh-push-input',
        type: 'text',
        value: publishTag,
        spellCheck: false,
        style: { width: '160px' },
        onChange: (e) => setPublishTag(e.target.value),
      })),

    needOtp
      ? h('div', { className: 'dsh-push-field' },
        h('span', { className: 'dsh-push-field-label' }, t('npmOtpPlaceholder')),
        h('input', {
          className: 'dsh-push-input',
          type: 'text',
          value: otp,
          inputMode: 'numeric',
          maxLength: 8,
          style: { width: '120px' },
          onChange: (e) => setOtp(e.target.value),
        }))
      : null,

    h('div', { className: 'dsh-push-row-hint' },
      t('npmPublishVersionNote', { version: publishVersion || '—' })),
    /* 审查入口：和 GitHub 推送面板一样，先看清楚再发。 */
    h('div', { className: 'dsh-push-inline' },
      h(Btn, { mini: true, disabled: busy || !cwd, onClick: () => setReviewOpen(true) },
        t('npmReviewOpen'))),

    /* 摘要可点击：直接看结果，不必重新跑一次审查。 */
    reviewDone
      ? h('button', {
        type: 'button',
        className: 'dsh-push-npm-reviewsummary',
        onClick: () => setReviewOpen(true),
      },
        h('div', { className: 'dsh-push-npm-facts' },
          packageFact(t('npmReviewFindings'), String((reviewDone.findings || []).length)),
          packageFact(t('npmReviewBlockerCount'), String((reviewDone.findings || [])
            .filter((row) => row.severity === 'blocker').length))),
        h('span', { className: 'dsh-push-row-hint' }, t('pjViewResult')))
      : null,

    /* 发布是不可逆写操作：走两步确认，和删除仓库那个模式一致。 */
    publishArm
      ? h('div', { className: 'dsh-push-actions' },
        h(Btn, {
          kind: 'danger',
          disabled: busy,
          onClick: publish,
        }, busy ? t('loading') : t('npmPublishConfirm')),
        h(Btn, { disabled: busy, onClick: () => setPublishArm(false) }, t('cancel')))
      : h('div', { className: 'dsh-push-actions' },
        h(Btn, {
          kind: 'primary',
          disabled: busy || !cwd,
          onClick: () => setPublishArm(true),
        }, t('npmPublishAction'))),

    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    notice ? h('div', { className: 'dsh-push-ok' }, notice) : null);

  const page = tab === 'overview' ? overview : (tab === 'versions' ? versions : publishPage);

  return h(Modal, {
    open,
    onClose: props.onClose,
    title: name,
    wide: true,
    footer: [
      h('div', { className: 'dsh-push-modal-status', key: 'status' },
        loading ? h('span', { className: 'dsh-push-row-hint' }, t('loading')) : null,
        notice ? h('div', { className: 'dsh-push-ok' }, notice) : null),
      h(Btn, { key: 'refresh', mini: true, onClick: load }, t('refresh')),
      h(Btn, { key: 'close', onClick: props.onClose }, t('close')),
    ],
  },
    h('div', { className: 'dsh-push-modal-tabs' },
      h(Segmented, {
        value: tab,
        onChange: setTab,
        options: [
          { value: 'overview', label: t('npmTabOverview') },
          { value: 'versions', label: t('npmTabVersions') },
          { value: 'publish', label: t('npmTabPublish') },
        ],
      })),
    h('div', { className: 'dsh-push-modal-body' },
      error && tab !== 'publish' ? h('div', { className: 'dsh-push-error' }, error) : null,
      page),
    h(ProjectReviewDialog, {
      open: reviewOpen,
      ctx,
      cwd,
      // 已有结果时直接进结果页：摘要是「看结果」，不是「再跑一次」。
      initialResult: reviewDone,
      onClose: () => setReviewOpen(false),
      onReviewed: (data) => setReviewDone(data),
    }));
}

/* ───────────── npm 账号卡片（仅设置页） ───────────── */

/**
 * npm 账号管理。
 *
 * 只出现在设置页：账号是「一处管理、处处使用」的东西，在侧栏和标签页里
 * 再放一份同样的增删界面既重复，也容易让人误以为它们各自独立。
 *
 * 卡片复用 GitHub 账号卡片那套类名，所以两个平台的账号区视觉天然一致。
 *
 * @param {{ctx: object, onChanged?: () => void}} props
 */
function NpmAccountCards(props) {
  const ctx = props.ctx;
  const [data, setData] = useState(null);
  const [adding, setAdding] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await api(ctx, API + '/npm/accounts');
      // 同一份数据也写进同步缓存，侧栏用它决定是否提示「去设置里添加」。
      npmAccountCache.length = 0;
      if (next && Array.isArray(next.accounts)) npmAccountCache.push(...next.accounts);
      if (aliveRef.current) setData(next || { accounts: [], activeId: null });
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    }
  }, [ctx]);

  useEffect(() => { load(); }, [load]);

  const run = async (label, action) => {
    setBusy(label);
    setError('');
    try {
      await action();
      await load();
      if (typeof props.onChanged === 'function') props.onChanged();
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy('');
    }
  };

  const add = () => run('add', async () => {
    const value = String(token || '').trim();
    if (value === '') return;
    await api(ctx, API + '/npm/account', { method: 'POST', body: { token: value } });
    if (aliveRef.current) { setToken(''); setAdding(false); }
  });

  const list = (data && data.accounts) || [];
  const activeId = data ? data.activeId : null;

  const tokenField = h('input', {
    className: 'dsh-push-input dsh-push-acc-token',
    type: 'password',
    value: token,
    placeholder: t('npmTokenPlaceholder'),
    spellCheck: false,
    onChange: (e) => setToken(e.target.value),
  });

  const addPanel = h('div', { className: 'dsh-push-acc-panel' },
    tokenField,
    h('div', { className: 'dsh-push-inline' },
      h(Btn, { kind: 'primary', disabled: busy === 'add' || token.trim() === '', onClick: add },
        t('npmAddSave')),
      h(Btn, { disabled: Boolean(busy), onClick: () => { setAdding(false); setToken(''); } },
        t('cancel'))));

  const addRow = h('button', {
    type: 'button',
    className: 'dsh-push-acc-addrow',
    onClick: () => setAdding(true),
  }, h(Icon, { name: 'plus', size: 12 }), t('npmAddAccount'));

  const emptyCard = h('button', {
    type: 'button',
    className: 'dsh-push-acc-card dsh-push-acc-card--empty',
    onClick: () => setAdding(true),
  },
    h(NpmMark, { size: 20 }),
    h('span', { className: 'dsh-push-acc-card-empty' }, t('npmAdd')),
    h('span', { className: 'dsh-push-acc-card-hint' }, t('npmNoAccountHint')));

  const accountCard = (account) => h('div', {
    key: account.id,
    className: 'dsh-push-acc-card',
  },
    h(NpmMark, { size: 22 }),
    h('div', { className: 'dsh-push-acc-card-main' },
      h('div', { className: 'dsh-push-acc-card-name' }, account.login),
      h('div', { className: 'dsh-push-acc-card-sub' },
        h('span', { className: 'dsh-push-acc-card-login' },
          account.tokenKind === 'classic' ? t('npmTokenClassic') : t('npmTokenGranular')),
        account.id === activeId
          ? h('span', { className: 'dsh-push-pill' }, t('npmCurrent'))
          : null)),
    h('div', { className: 'dsh-push-inline' },
      account.id === activeId
        ? null
        : h(Btn, {
          mini: true,
          disabled: Boolean(busy),
          onClick: () => run('switch', () => api(ctx, API + '/npm/account/active', {
            method: 'POST',
            body: { id: account.id },
          })),
        }, t('npmSwitch')),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('npmRemove'),
        'aria-label': t('npmRemove'),
        disabled: Boolean(busy),
        onClick: () => run('remove', () => api(ctx, API + '/npm/account/remove', {
          method: 'POST',
          body: { id: account.id },
        })),
      }, h(Icon, { name: 'close', size: 12 }))));

  /* 渲染顺序：账号卡片 → 添加表单（adding 时）。
   * 关键点：adding 一旦为 true 就必须出现输入框，与「当前有几个账号」无关。
   * 之前把空卡片和添加表单绑在互斥分支里，导致点了空卡片没反应。 */
  const stackChildren = list.map(accountCard);
  if (adding) {
    stackChildren.push(addPanel);
  } else if (list.length === 0) {
    stackChildren.push(emptyCard);
  } else {
    stackChildren.push(addRow);
  }

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmAccountSection')),
      h('span', { className: 'dsh-push-row-hint' }, t('npmReadOnly'))),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    h('div', { className: 'dsh-push-acc-stack' }, stackChildren));
}

/* ───────────── npm 浏览（仅左侧栏：找包、看包） ───────────── */

/** 版本行：包详情里共用。 */
function renderVersionRow(row) {
  return h('div', { key: row.version, className: 'dsh-push-npm-version' },
    h('span', { className: 'dsh-push-mono' }, row.version),
    row.isLatest ? h('span', { className: 'dsh-push-pill' }, t('npmLatest')) : null,
    row.deprecated ? h('span', { className: 'dsh-push-pill dsh-push-pill--warn' }, t('npmDeprecated')) : null,
    h('span', { className: 'dsh-push-hint' }, relativeTime(row.publishedAt)));
}

/**
 * 包搜索与详情。
 *
 * 左侧栏的职责是「看和找」，不是「管」：没有账号增删，只有一个搜索框和
 * 自己的包。没登录时给一句去设置里添加的提示，而不是再复制一份登录表单。
 *
 * @param {{ctx: object, available: boolean}} props
 */
function NpmSearchPanel(props) {
  const ctx = props.ctx;
  const [query, setQuery] = useState('');
  const [term, setTerm] = useState('');
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openName, setOpenName] = useState('');
  const [detail, setDetail] = useState(null);
  // 列表 / 卡片，与 GitHub 面板同样的两种密度；偏好各自独立保存。
  const [viewMode, setViewMode] = useState(() => readViewPref('npm.panel', 'list'));
  const [cardSize, setCardSize] = useState(() => readViewPref('npm.panel.size', 'small'));
  const [managePkg, setManagePkg] = useState(null);
  // 目录 + 发布前审查：侧栏没有 scope，自己记一个目录。
  const dirState = useNpmDir(ctx, props.cwd || '');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDone, setReviewDone] = useState(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const search = useCallback(async (text) => {
    const value = String(text || '').trim();
    if (value === '') return;
    setBusy(true);
    setError('');
    setOpenName('');
    setDetail(null);
    try {
      const params = new URLSearchParams({ q: value, size: '30' });
      const data = await api(ctx, API + '/npm/search?' + params.toString());
      if (aliveRef.current) setItems((data && data.items) || []);
    } catch (err) {
      if (aliveRef.current) { setError(err.message); setItems(null); }
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }, [ctx]);

  /* 没输关键词时先显示「自己的包」，那是最可能的默认意图。 */
  const loadMine = useCallback(async () => {
    if (!props.available) { setItems(null); return; }
    setBusy(true);
    setError('');
    try {
      const data = await api(ctx, API + '/npm/packages?size=30');
      if (aliveRef.current) setItems((data && data.items) || []);
    } catch (err) {
      if (aliveRef.current && err.code !== 'NO_ACCOUNT') setError(err.message);
      if (aliveRef.current) setItems(null);
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }, [ctx, props.available]);

  useEffect(() => { loadMine(); }, [loadMine]);

  const open = async (name) => {
    if (openName === name) { setOpenName(''); setDetail(null); return; }
    setOpenName(name);
    setDetail(null);
    try {
      const data = await api(ctx, API + '/npm/package?name=' + encodeURIComponent(name));
      if (aliveRef.current) setDetail(data && data.pkg ? data.pkg : null);
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    }
  };

  const detailBlock = (pkg) => h('div', { className: 'dsh-push-npm-detail' },
    h('div', { className: 'dsh-push-npm-facts' },
      packageFact(t('npmFactVersions'), String(detail.versionCount)),
      packageFact(t('npmFactSize'), formatBytes(detail.unpackedSize)),
      packageFact(t('npmFactLicense'), detail.license || '—'),
      packageFact(t('npmFactDeps'), String(Object.keys(detail.dependencies || {}).length))),
    h('div', { className: 'dsh-push-npm-install' },
      h('code', { className: 'dsh-push-mono' }, 'npm i ' + detail.name + '@' + detail.latestVersion),
      h(Btn, {
        mini: true,
        onClick: () => copyText('npm i ' + detail.name + '@' + detail.latestVersion),
      }, t('npmCopyInstall'))),
    detail.versions.slice(0, 8).map(renderVersionRow));

  const row = (pkg) => h('div', { key: pkg.name, className: 'dsh-push-row' },
    h('div', {
      className: 'dsh-push-row-main dsh-push-npm-browse-main',
      onClick: () => open(pkg.name),
    },
      h('span', { className: 'dsh-push-mono' }, pkg.name),
      h('span', { className: 'dsh-push-hint' }, pkg.version ? 'v' + pkg.version : ''),
      pkg.date ? h('span', { className: 'dsh-push-hint' }, relativeTime(pkg.date)) : null),
    pkg.description
      ? h('div', { className: 'dsh-push-row-hint dsh-push-npm-browse-desc' }, pkg.description)
      : null,
    openName === pkg.name && detail ? detailBlock(pkg) : null);

  const searchRow = h('div', { className: 'dsh-push-search dsh-push-search--compact dsh-push-npm-searchrow' },
    h(Icon, { name: 'search', size: 13 }),
    h('input', {
      type: 'text',
      value: query,
      placeholder: t('npmSearchPlaceholder'),
      onChange: (e) => setQuery(e.target.value),
      onKeyDown: (e) => {
        if (e.key !== 'Enter') return;
        setTerm(query.trim());
        search(query);
      },
    }),
    query.trim() === ''
      ? null
      : h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('npmSearchAction'),
        onClick: () => { setTerm(query.trim()); search(query); },
      }, h(Icon, { name: 'search', size: 12 })));

  const viewSwitch = h(ViewSwitch, {
    mode: viewMode,
    size: cardSize,
    onMode: (next) => { setViewMode(next); writeViewPref('npm.panel', next); },
    onSize: (next) => { setCardSize(next); writeViewPref('npm.panel.size', next); },
  });

  const meta = h('div', { className: 'dsh-push-row-hint dsh-push-npm-searchmeta' },
    busy
      ? t('loading')
      : (term === ''
        ? t('npmMineTitle')
        : t('npmSearchResult', { q: term, n: (items || []).length })));

  const rows = items || [];
  const emptyHint = term === '' ? t('npmNoPackages') : t('npmSearchEmpty');
  const body = rows.length === 0
    ? (busy ? null : h('div', { className: 'dsh-push-empty' }, emptyHint))
    : (viewMode === 'card'
      ? h('div', {
        key: 'npm-cards',
        className: 'dsh-push-repocards'
          + (cardSize === 'large' ? ' dsh-push-repocards--large' : ''),
      }, rows.map((pkg) => h(NpmPackageCard, {
        key: pkg.name,
        pkg,
        size: cardSize,
        onOpen: () => setManagePkg(pkg),
        onManage: () => setManagePkg(pkg),
      })))
      : h('div', { className: 'dsh-push-rows' }, rows.map((pkg) => h(NpmPackageRow, {
        key: pkg.name,
        pkg,
        expanded: openName === pkg.name,
        onToggle: () => open(pkg.name),
        onManage: () => setManagePkg(pkg),
      }))));

  const reviewBar = h('div', { className: 'dsh-push-inline dsh-push-npm-reviewbar' },
    h('span', { className: 'dsh-push-row-hint' },
      reviewDone
        ? t('npmReviewSummary', {
          n: (reviewDone.findings || []).length,
          b: (reviewDone.findings || []).filter((row) => row.severity === 'blocker').length,
        })
        : t('npmReviewHintShort')),
    h('span', { className: 'dsh-push-page-spacer' }),
    h(Btn, { mini: true, onClick: () => setReviewOpen(true) }, t('npmReviewOpen')));

  return h('div', { className: 'dsh-push-npm-browse' },
    searchRow,
    // 目录条始终显示：没有目录时它是「选择目录」的入口，
    // 而不是让用户面对一个没有出口的提示。
    h(NpmDirBar, {
      ctx,
      dir: dirState.dir,
      onPick: dirState.pick,
      onClear: dirState.clear,
      compact: true,
    }),
    reviewBar,
    viewSwitch,
    props.available ? null : h('div', { className: 'dsh-push-hint' }, t('npmNeedLogin')),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    meta,
    body,
    h(NpmPackageModal, {
      open: Boolean(managePkg),
      ctx,
      pkg: managePkg,
      cwd: props.cwd || '',
      onClose: () => setManagePkg(null),
      onChanged: () => { if (term === '') loadMine(); else search(term); },
    }),
    h(ProjectReviewDialog, {
      open: reviewOpen,
      ctx,
      cwd: dirState.dir,
      onClose: () => setReviewOpen(false),
      onReviewed: (data) => setReviewDone(data),
    }));
}

/**
 * 目录里还没有 package.json 时显示的一张卡片。
 *
 * 之前这里只写「没有 package.json」，然后就没有下一步——一个空目录等于
 * 走到死路。现在直接给出创建入口：填个名字就能开始。
 *
 * @param {{ctx: object, cwd: string, onCreated: () => void}} props
 */
function NpmInitCard(props) {
  const ctx = props.ctx;
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const create = async () => {
    setBusy(true);
    setError('');
    try {
      await api(ctx, API + '/npm/init', {
        method: 'POST',
        body: { path: props.cwd, name: name.trim() },
      });
      if (typeof props.onCreated === 'function') props.onCreated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmInitTitle'))),
    h('div', { className: 'dsh-push-npm-init' },
      h('div', { className: 'dsh-push-hint' }, t('npmInitHint')),
      h('div', { className: 'dsh-push-inline' },
        h('input', {
          className: 'dsh-push-input',
          type: 'text',
          value: name,
          placeholder: t('npmInitNamePlaceholder'),
          spellCheck: false,
          style: { width: '220px' },
          onChange: (e) => setName(e.target.value),
        }),
        h(Btn, { kind: 'primary', disabled: busy, onClick: create },
          busy ? t('loading') : t('npmInitAction'))),
      error ? h('div', { className: 'dsh-push-error' }, error) : null));
}

/**
 * 打包审查：把 npm 会收进包里的文件列出来，按体积倒序。
 *
 * 打包前能看见「哪些文件进去了」是本插件相对命令行的主要价值——
 * `npm pack --dry-run` 的输出是给人扫一眼的，不是给界面用的。
 *
 * @param {{ctx: object, cwd: string}} props
 */
function NpmPackPanel(props) {
  const ctx = props.ctx;
  const cwd = props.cwd || '';
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const inspect = useCallback(async () => {
    if (cwd === '') return;
    setBusy(true);
    setError('');
    try {
      const data = await api(ctx, API + '/npm/pack?path=' + encodeURIComponent(cwd));
      setReport(data);
    } catch (err) {
      setError(err.message);
      setReport(null);
    } finally {
      setBusy(false);
    }
  }, [ctx, cwd]);

  useEffect(() => { inspect(); }, [inspect]);

  const build = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await api(ctx, API + '/npm/pack', {
        method: 'POST',
        body: { path: cwd },
      });
      setNotice(t('npmPacked', { file: data.filename }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const files = (report && report.files) || [];
  const top = files.slice(0, 12);

  const row = (entry) => h('div', { key: entry.path, className: 'dsh-push-npm-packfile' },
    h('span', { className: 'dsh-push-mono' }, entry.path),
    h('span', { className: 'dsh-push-hint' }, formatBytes(entry.size)));

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmPackTitle')),
      h('div', { className: 'dsh-push-inline' },
        report
          ? h('span', { className: 'dsh-push-row-hint' },
            t('npmPackSummary', { n: report.totalFiles, size: formatBytes(report.size) }))
          : null,
        h(Btn, { mini: true, disabled: busy, onClick: inspect }, t('refresh')))),

    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    notice ? h('div', { className: 'dsh-push-ok' }, notice) : null,

    report
      ? h('div', { className: 'dsh-push-npm-pack' },
        h('div', { className: 'dsh-push-npm-facts' },
          packageFact(t('npmPackFiles'), String(report.totalFiles)),
          packageFact(t('npmPackSize'), formatBytes(report.size)),
          packageFact(t('npmPackUnpacked'), formatBytes(report.unpackedSize))),
        h('div', { className: 'dsh-push-npm-packfiles' }, top.map(row)),
        files.length > top.length
          ? h('div', { className: 'dsh-push-row-hint' },
            t('npmPackMore', { n: files.length - top.length }))
          : null,
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', disabled: busy, onClick: build },
            busy ? t('loading') : t('npmPackAction'))))
      : (busy ? h('div', { className: 'dsh-push-hint' }, t('loading')) : null),
    h(NpmPublishRow, { ctx, cwd }));
}

/**
 * 发布到 npm。
 *
 * 需要 2FA 的账号在第一次发布时会拿到 EOTP；那时把验证码输入框摆出来，
 * 而不是让用户对着一个红字错误自己猜。
 *
 * @param {{ctx: object, cwd: string}} props
 */
function NpmPublishRow(props) {
  const ctx = props.ctx;
  // 发布必须有真实目录。没有时这个组件自己负责让用户选一个，
  // 而不是只显示一句「需要选择工作区」。
  const dirState = useNpmDir(ctx, props.cwd || '');
  const cwd = dirState.dir;
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [needOtp, setNeedOtp] = useState(false);

  const publish = async () => {
    if (cwd === '') return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await api(ctx, API + '/npm/publish', {
        method: 'POST',
        body: { path: cwd, otp: otp.trim() },
      });
      setNotice(t('npmPublished', { name: data.name, version: data.version }));
      setNeedOtp(false);
      setOtp('');
    } catch (err) {
      // 需要验证码时把输入框露出来，其余错误原样显示。
      if (err.code === 'UNAUTHORIZED') setNeedOtp(true);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return h('div', { className: 'dsh-push-npm-publish' },
    h(NpmDirBar, {
      ctx,
      dir: cwd,
      onPick: dirState.pick,
      onClear: dirState.clear,
    }),
    h('div', { className: 'dsh-push-row-hint' }, t('npmPublishHint')),
    needOtp
      ? h('div', { className: 'dsh-push-inline' },
        h('input', {
          className: 'dsh-push-input',
          type: 'text',
          value: otp,
          placeholder: t('npmOtpPlaceholder'),
          inputMode: 'numeric',
          maxLength: 8,
          style: { width: '110px' },
          onChange: (e) => setOtp(e.target.value),
        }))
      : null,
    h('div', { className: 'dsh-push-inline' },
      h(Btn, {
        kind: 'primary',
        disabled: busy || (needOtp && otp.trim() === ''),
        onClick: publish,
      }, busy ? t('loading') : t('npmPublishAction'))),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    notice ? h('div', { className: 'dsh-push-ok' }, notice) : null);
}

/* ───────────── npm 工作区（仅右侧标签页：这个项目自己的事） ───────────── */

/**
 * 项目视角的 npm 面板。
 *
 * 标签页绑定的是一个目录，所以这里只讲「这个项目」：它是谁、能不能发布、
 * 依赖新不新。换一个目录就是另一套信息——这才是这个入口存在的理由。
 *
 * @param {{ctx: object, cwd: string}} props
 */
function NpmProjectPanel(props) {
  const ctx = props.ctx;
  const [manifest, setManifest] = useState(null);
  const [preflight, setPreflight] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // 目录：工作区标签页有 scope 时以它为准，否则用面板里选的。
  const dirState = useNpmDir(ctx, props.cwd || '');
  const cwd = dirState.dir;
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDone, setReviewDone] = useState(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    if (cwd === '') return;
    setBusy(true);
    setError('');
    const params = '?path=' + encodeURIComponent(cwd);
    const [deps, checks] = await Promise.all([
      api(ctx, API + '/npm/deps' + params).catch((err) => ({ __error: err.message })),
      api(ctx, API + '/npm/preflight' + params).catch((err) => ({ __error: err.message })),
    ]);
    if (!aliveRef.current) return;
    setManifest(deps && !deps.__error ? deps : null);
    setPreflight(checks && !checks.__error ? checks : null);
    if ((deps && deps.__error) || (checks && checks.__error)) {
      setError((deps && deps.__error) || (checks && checks.__error));
    }
    if (aliveRef.current) setBusy(false);
  }, [ctx, cwd]);

  useEffect(() => { load(); }, [load]);

  /* 没有目录时也要给出完整控件：目录条用来选，审查入口保留
   * （审查会提示先选目录），只有依赖目录的数据分组隐藏。
   * 之前这里直接 return，导致整个面板只剩一句提示。 */
  if (cwd === '') {
    return h('div', { className: 'dsh-push-npm-project' },
      h(NpmDirBar, { ctx, dir: cwd, onPick: dirState.pick }),
      h('div', { className: 'dsh-push-hint' }, t('npmDepsNoCwd')),
      h('div', { className: 'dsh-push-group' },
        h('div', { className: 'dsh-push-group-head' },
          h('span', null, t('npmReviewTitle')),
          h(Btn, { mini: true, onClick: () => setReviewOpen(true) }, t('npmReviewOpen'))),
        h('div', { className: 'dsh-push-row-hint' }, t('npmReviewHint'))),
      h(ProjectReviewDialog, {
        open: reviewOpen,
        ctx,
        cwd,
        onClose: () => setReviewOpen(false),
        onReviewed: (data) => setReviewDone(data),
      }));
  }

  /* 没有 package.json：给出创建入口，而不是一句死路提示。 */
  if (!busy && !manifest && !preflight && error) {
    return h('div', { className: 'dsh-push-npm-project' },
      h(NpmDirBar, { ctx, dir: cwd, onPick: dirState.pick, onClear: dirState.clear }),
      h(NpmInitCard, { ctx, cwd, onCreated: load }),
      h('div', { className: 'dsh-push-hint' }, error));
  }

  const TONE = {
    fail: 'dsh-push-sev--blocker',
    warn: 'dsh-push-sev--medium',
    info: 'dsh-push-sev--info',
    pass: 'dsh-push-sev--low',
  };

  const checks = (preflight && preflight.checks) || [];
  const checkRow = (rowItem) => h('div', { key: rowItem.id, className: 'dsh-push-npm-check' },
    h('span', { className: 'dsh-push-sev ' + (TONE[rowItem.level] || '') },
      h('span', { className: 'dsh-push-rv-dot' })),
    h('span', { className: 'dsh-push-npm-check-msg' }, rowItem.message),
    rowItem.hint ? h('span', { className: 'dsh-push-row-hint' }, rowItem.hint) : null);

  const facts = manifest
    ? h('div', { className: 'dsh-push-npm-facts' },
      packageFact(t('npmPkgName'), manifest.name || '—'),
      packageFact(t('npmPkgVersion'), manifest.version || '—'),
      packageFact(t('npmFactDeps'), String(manifest.total || 0)))
    : null;

  const verdict = preflight
    ? h('div', { className: 'dsh-push-npm-checkhead' },
      h('span', { className: 'dsh-push-row-hint' }, t('npmPreflightTitle')),
      h('span', {
        className: 'dsh-push-pill' + (preflight.publishable ? '' : ' dsh-push-pill--warn'),
      }, preflight.publishable ? t('npmPreflightOk') : t('npmPreflightBlocked')))
    : null;

  const checkList = checks.length > 0
    ? h('div', { className: 'dsh-push-npm-checks' }, checks.map(checkRow))
    : null;

  const group = h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmProjectTitle')),
      h(Btn, { mini: true, disabled: busy, onClick: load },
        busy ? t('loading') : t('refresh'))),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    facts,
    verdict,
    checkList);

  return h('div', { className: 'dsh-push-npm-project' },
    h(NpmDirBar, { ctx, dir: cwd, onPick: dirState.pick, onClear: dirState.clear }),
    group,

    /* 发布前审查：三处 npm 面板都有这个入口，行为一致。 */
    h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, t('npmReviewTitle')),
        h(Btn, { mini: true, onClick: () => setReviewOpen(true) }, t('npmReviewOpen'))),
      reviewDone
        ? h('div', { className: 'dsh-push-npm-facts' },
          packageFact(t('npmReviewFindings'), String((reviewDone.findings || []).length)),
          packageFact(t('npmReviewBlockerCount'), String((reviewDone.findings || [])
            .filter((row) => row.severity === 'blocker').length)))
        : h('div', { className: 'dsh-push-row-hint' }, t('npmReviewHint'))),

    h(NpmPackPanel, { ctx, cwd }),
    h(NpmDepsSection, { ctx, cwd }),
    h(ProjectReviewDialog, {
      open: reviewOpen,
      ctx,
      cwd,
      // 已有结果时直接进结果页：摘要是「看结果」，不是「再跑一次」。
      initialResult: reviewDone,
      onClose: () => setReviewOpen(false),
      onReviewed: (data) => setReviewDone(data),
    }));
}

/* ───────────── Cloudflare 模块：账号卡片 + 概览 ───────────── */

/** 大数字缩写：1234 -> 1.2k，1234567 -> 1.2M。 */
function formatCount(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v < 0) return '—';
  if (v < 1000) return String(v);
  if (v < 1e6) return (v / 1000).toFixed(v < 1e4 ? 1 : 0) + 'k';
  if (v < 1e9) return (v / 1e6).toFixed(1) + 'M';
  return (v / 1e9).toFixed(1) + 'B';
}

/** 由 CloudflareAccountCards 等刷新。 */
const cloudflareAccountCache = [];

/**
 * Cloudflare 账号卡片（设置页用）。
 *
 * 两种登录方式：Global API Key（邮箱 + Key，全权限免勾选）与 API Token
 * （可细粒度，需勾权限）。默认 Global Key —— 用户不必逐个勾权限组。
 *
 * @param {{ctx: object, onChanged?: () => void}} props
 */
function CloudflareAccountCards(props) {
  const ctx = props.ctx;
  const [data, setData] = useState(null);
  const [adding, setAdding] = useState(false);
  const [authKind, setAuthKind] = useState(() => readViewPref('cf.authKind', 'global'));
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    try {
      const next = await api(ctx, API + '/cf/accounts');
      cloudflareAccountCache.length = 0;
      if (next && Array.isArray(next.accounts)) cloudflareAccountCache.push(...next.accounts);
      if (aliveRef.current) setData(next || { accounts: [], activeId: null });
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    }
  }, [ctx]);

  useEffect(() => { load(); }, [load]);

  const run = async (label, action) => {
    setBusy(label);
    setError('');
    try {
      await action();
      await load();
      if (typeof props.onChanged === 'function') props.onChanged();
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy('');
    }
  };

  const add = () => run('add', async () => {
    const value = String(token || '').trim();
    const mail = String(email || '').trim();
    if (value === '') return;
    if (authKind === 'global' && mail === '') return;
    const body = authKind === 'global'
      ? { authKind: 'global', email: mail, key: value }
      : { authKind: 'token', token: value };
    await api(ctx, API + '/cf/account', { method: 'POST', body });
    if (aliveRef.current) { setToken(''); setEmail(''); setAdding(false); }
  });

  const list = (data && data.accounts) || [];
  const activeId = data ? data.activeId : null;

  const tokenField = h('input', {
    className: 'dsh-push-input dsh-push-acc-token',
    type: 'password',
    value: token,
    placeholder: authKind === 'global' ? t('cfKeyPlaceholder') : t('cfTokenPlaceholder'),
    spellCheck: false,
    onChange: (e) => setToken(e.target.value),
  });

  const kindSwitch = h('div', { className: 'dsh-push-inline' },
    h(Btn, {
      mini: true,
      active: authKind === 'global',
      onClick: () => { setAuthKind('global'); writeViewPref('cf.authKind', 'global'); },
    }, t('cfAuthGlobal')),
    h(Btn, {
      mini: true,
      active: authKind === 'token',
      onClick: () => { setAuthKind('token'); writeViewPref('cf.authKind', 'token'); },
    }, t('cfAuthToken')));

  const emailField = h('input', {
    className: 'dsh-push-input',
    type: 'email',
    value: email,
    placeholder: t('cfEmailPlaceholder'),
    spellCheck: false,
    onChange: (e) => setEmail(e.target.value),
  });

  const addPanel = h('div', { className: 'dsh-push-acc-panel' },
    kindSwitch,
    authKind === 'global' ? emailField : null,
    tokenField,
    h('div', { className: 'dsh-push-hint' }, authKind === 'global' ? t('cfGlobalHint') : t('cfTokenHint')),
    h('div', { className: 'dsh-push-inline' },
      h(Btn, {
        kind: 'primary',
        disabled: busy === 'add' || token.trim() === '' || (authKind === 'global' && email.trim() === ''),
        onClick: add,
      }, t('cfAdd')),
      h(Btn, { disabled: Boolean(busy), onClick: () => { setAdding(false); setToken(''); setEmail(''); } }, t('cancel')),
      h('button', {
        type: 'button',
        className: 'dsh-push-linklike',
        onClick: () => { try { window.open('https://dash.cloudflare.com/profile/api-tokens', '_blank'); } catch { /* ignore */ } },
      }, t('cfTokenPage'))));

  const addRow = h('button', {
    type: 'button',
    className: 'dsh-push-acc-addrow',
    onClick: () => setAdding(true),
  }, h(Icon, { name: 'plus', size: 12 }), t('cfAdd'));

  const emptyCard = h('button', {
    type: 'button',
    className: 'dsh-push-acc-card dsh-push-acc-card--empty',
    onClick: () => setAdding(true),
  },
    h(CloudflareMark, { size: 20 }),
    h('span', { className: 'dsh-push-acc-card-empty' }, t('cfAdd')),
    h('span', { className: 'dsh-push-acc-card-hint' }, t('cfNoAccountHint')));

  const accountCard = (account) => h('div', {
    key: account.id,
    className: 'dsh-push-acc-card',
  },
    h(CloudflareMark, { size: 22 }),
    h('div', { className: 'dsh-push-acc-card-main' },
      h('div', { className: 'dsh-push-acc-card-name' }, account.login),
      h('div', { className: 'dsh-push-acc-card-sub' },
        h('span', { className: 'dsh-push-acc-card-login' },
          account.authKind === 'global' ? t('cfAuthGlobalShort') : t('cfAuthTokenShort')),
        account.accountName
          ? h('span', { className: 'dsh-push-acc-card-login' }, account.accountName)
          : null,
        account.id === activeId
          ? h('span', { className: 'dsh-push-pill' }, t('cfCurrent'))
          : null)),
    h('div', { className: 'dsh-push-inline' },
      account.id === activeId
        ? null
        : h(Btn, {
          mini: true,
          disabled: Boolean(busy),
          onClick: () => run('switch', () => api(ctx, API + '/cf/account/active', {
            method: 'POST',
            body: { id: account.id },
          })),
        }, t('cfSwitch')),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('cfRemove'),
        'aria-label': t('cfRemove'),
        disabled: Boolean(busy),
        onClick: () => run('remove', () => api(ctx, API + '/cf/account/remove', {
          method: 'POST',
          body: { id: account.id },
        })),
      }, h(Icon, { name: 'close', size: 12 }))));

  return h('div', { className: 'dsh-push-cf-accounts' },
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    list.length === 0
      ? (adding ? addPanel : emptyCard)
      : h('div', { className: 'dsh-push-acc-cards' },
        list.map(accountCard),
        adding ? addPanel : addRow));
}

/**
 * 设置页的 Cloudflare 信息面板。
 *
 * 不是一个孤零零的计数条：把「有多少资源 / 域名状态 / 最近部署 / 用量」
 * 全部平铺出来，用户不用切到左栏就能判断账号是否健康、最近有没有上线。
 *
 * 数据来自 `GET /cf/dashboard`（聚合）+ `GET /cf/usage`（用量，可降级）。
 *
 * @param {{ctx: object, reloadKey?: number}} props
 */
function CloudflareOverviewCard(props) {
  const ctx = props.ctx;
  const [data, setData] = useState(null);
  const [usage, setUsage] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    setError('');
    try {
      const next = await api(ctx, API + '/cf/dashboard');
      if (aliveRef.current) setData(next);
    } catch (err) {
      if (aliveRef.current) setData(null);
      if (err.code !== 'NO_ACCOUNT' && aliveRef.current) setError(err.message);
      return;
    }
    // 用量与仪表盘分开取：用量失败不该让整张卡空掉。
    try {
      const u = await api(ctx, API + '/cf/usage');
      if (aliveRef.current) setUsage(u);
    } catch {
      if (aliveRef.current) setUsage({ unavailable: true, message: '用量数据暂不可用' });
    }
  }, [ctx]);

  useEffect(() => { load(); }, [load, props.reloadKey]);

  const refresh = async () => {
    setBusy(true);
    await load();
    if (aliveRef.current) setBusy(false);
  };

  const dash = (path) => 'https://dash.cloudflare.com/'
    + encodeURIComponent(data ? data.accountId : '') + '/' + path;

  const openDash = (path) => {
    try { window.open(dash(path), '_blank', 'noopener'); } catch { /* ignore */ }
  };

  const counts = data ? data.counts : null;
  const cells = [
    { key: 'pages', label: t('cfOverviewPages'), value: counts ? counts.pages : null, path: 'workers-and-pages' },
    { key: 'workers', label: t('cfOverviewWorkers'), value: counts ? counts.workers : null, path: 'workers-and-pages' },
    { key: 'zones', label: t('cfOverviewZones'), value: counts ? counts.zones : null, path: 'domains' },
    { key: 'routes', label: t('cfOverviewRoutes'), value: counts ? counts.routes : null, path: 'workers-and-pages' },
  ];

  const countGrid = h('div', { className: 'dsh-push-cf-stat-grid' },
    cells.map((cell) => h('button', {
      key: cell.key,
      type: 'button',
      className: 'dsh-push-cf-stat',
      title: t('cfOpenDash'),
      onClick: () => openDash(cell.path),
    },
      h('span', { className: 'dsh-push-cf-stat-value' }, cell.value === null ? '—' : String(cell.value)),
      h('span', { className: 'dsh-push-cf-stat-label' }, cell.label))));

  /* 域名状态：active / pending 一眼看出有没有解析没生效的域名。 */
  const zoneBlock = data && data.zones
    ? h('div', { className: 'dsh-push-cf-mini' },
      h('div', { className: 'dsh-push-cf-mini-head' },
        h('span', null, t('cfZoneStatus')),
        data.zones.pending > 0
          ? h('span', { className: 'dsh-push-pill dsh-push-pill--warn' },
            t('cfZonePendingCount', { n: data.zones.pending }))
          : null),
      data.zones.items.length === 0
        ? h('div', { className: 'dsh-push-hint' }, t('cfEmpty'))
        : h('div', { className: 'dsh-push-cf-zone-list' },
          data.zones.items.map((z) => h('div', { key: z.id, className: 'dsh-push-cf-zone-row' },
            h('span', { className: 'dsh-push-mono' }, z.name),
            h('span', {
              className: 'dsh-push-pill ' + (z.status === 'active'
                ? 'dsh-push-pill--ok' : 'dsh-push-pill--warn'),
            }, z.status)))))
    : null;

  /* 最近部署：哪次上线、什么时候、成功没有。 */
  const deployBlock = data && data.recentDeployments && data.recentDeployments.length > 0
    ? h('div', { className: 'dsh-push-cf-mini' },
      h('div', { className: 'dsh-push-cf-mini-head' }, h('span', null, t('cfRecentDeployments'))),
      h('div', { className: 'dsh-push-cf-deploy-list' },
        data.recentDeployments.map((d) => h('div', { key: d.project + d.id, className: 'dsh-push-cf-deploy-row' },
          h('span', { className: 'dsh-push-mono' }, d.project),
          h('span', { className: 'dsh-push-hint' }, relativeTime(d.createdOn)),
          h('span', {
            className: 'dsh-push-pill ' + (d.isSkipped ? 'dsh-push-pill--warn' : 'dsh-push-pill--ok'),
          }, d.isSkipped ? t('cfDeploySkipped') : t('cfDeployOk'))))))
    : null;

  /* 用量：GraphQL 可能因权限失败，失败就整块隐藏而不是显示错误。 */
  const usageBlock = usage && usage.unavailable !== true
    ? h('div', { className: 'dsh-push-cf-mini' },
      h('div', { className: 'dsh-push-cf-mini-head' },
        h('span', null, t('cfUsageTitle')),
        h('span', { className: 'dsh-push-hint' }, t('cfUsageHint'))),
      h('div', { className: 'dsh-push-cf-usage-grid' },
        h('div', { className: 'dsh-push-cf-usage-cell' },
          h('span', { className: 'dsh-push-cf-usage-value' }, formatCount(usage.workers.requests)),
          h('span', { className: 'dsh-push-cf-usage-label' }, t('cfUsageWorkerRequests'))),
        h('div', { className: 'dsh-push-cf-usage-cell' },
          h('span', { className: 'dsh-push-cf-usage-value' }, formatCount(usage.workers.errors)),
          h('span', { className: 'dsh-push-cf-usage-label' }, t('cfUsageWorkerErrors'))),
        h('div', { className: 'dsh-push-cf-usage-cell' },
          h('span', { className: 'dsh-push-cf-usage-value' }, formatCount(usage.pagesFunctions.requests)),
          h('span', { className: 'dsh-push-cf-usage-label' }, t('cfUsagePagesRequests')))))
    : null;

  const warnings = data && data.warnings && data.warnings.length > 0
    ? h('div', { className: 'dsh-push-hint dsh-push-cf-warn' },
      t('cfPartialWarn') + '：' + data.warnings.join('；'))
    : null;

  const body = data === null && error === ''
    ? h('div', { className: 'dsh-push-hint' }, t('cfOverviewLoading'))
    : h('div', { className: 'dsh-push-cf-dashboard' },
      countGrid,
      zoneBlock,
      deployBlock,
      usageBlock,
      warnings);

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, data && data.accountName ? data.accountName : t('cfOverviewTitle')),
      h('div', { className: 'dsh-push-inline' },
        h(Btn, { mini: true, onClick: () => openDash(''), title: t('cfOpenDash') },
          h(Icon, { name: 'external', size: 11 })),
        h(Btn, { mini: true, disabled: busy, onClick: refresh }, busy ? t('loading') : t('refresh')))),
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    body);
}

/**
 * 设置页的 Cloudflare 一页：账号卡片 + 项目概览。
 * @param {{ctx: object, reloadKey?: number}} props
 */
function CloudflareSection(props) {
  const ctx = props.ctx;
  const [reloadKey, setReloadKey] = useState(0);
  return h('div', { className: 'dsh-push-npm-settings' },
    h(CloudflareAccountCards, { ctx, onChanged: () => setReloadKey((n) => n + 1) }),
    h(CloudflareOverviewCard, { ctx, reloadKey }));
}

/**
 * Cloudflare 账户下拉（一个凭据可能属于多个账户）。
 * @param {{ctx: object, onChange?: () => void, onError?: (m: string) => void}} props
 */
function CloudflareAccountPicker(props) {
  const ctx = props.ctx;
  const [accounts, setAccounts] = useState([]);
  const [activeAccountId, setActiveAccountId] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAccountList = useCallback(async () => {
    try {
      const next = await api(ctx, API + '/cf/accounts/list');
      if (next && Array.isArray(next.items)) setAccounts(next.items);
      if (next && next.activeAccountId) setActiveAccountId(next.activeAccountId);
    } catch { /* 保留旧值 */ }
  }, [ctx]);

  useEffect(() => { loadAccountList(); }, [loadAccountList]);

  const switchTo = async (accountId, accountName) => {
    if (!accountId) return;
    setBusy(true);
    try {
      await api(ctx, API + '/cf/account/select', { method: 'POST', body: { accountId, accountName } });
      setActiveAccountId(accountId);
      if (typeof props.onChange === 'function') props.onChange();
    } catch (err) {
      if (typeof props.onError === 'function') props.onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (accounts.length === 0) return null;
  return h('div', { className: 'dsh-push-cf-picker', title: t('cfSelectAccountHint') },
    h(CloudflareMark, { size: 14 }),
    h('span', { className: 'dsh-push-hint' }, t('cfSelectAccount')),
    h('select', {
      className: 'dsh-push-select',
      value: activeAccountId,
      disabled: busy,
      onChange: (e) => {
        const row = accounts.find((a) => a.id === e.target.value);
        switchTo(e.target.value, row ? row.name : '');
      },
    }, accounts.map((account) => h('option', {
      key: account.id,
      value: account.id,
    }, account.name || account.id))));
}

/* ───────────── Cloudflare 左栏仪表盘 ───────────── */

/**
 * Cloudflare 面板（左栏 main 页）：四块内嵌管理界面。
 *
 *   Pages  —— 项目列表、部署历史、回滚、删除
 *   Workers—— 列表、详情、删除
 *   域名   —— 列表、DNS 记录增删改查、清缓存、开发模式
 *   路由   —— Worker 路由列表、新增、删除
 *
 * 所有操作都走 Host API，因此不必打开浏览器；控制台链接只作为补充入口
 * 保留在每行末尾。
 *
 * @param {{ctx: object, reloadKey?: number}} props
 */
function CloudflarePanel(props) {
  const ctx = props.ctx;
  const [tab, setTab] = useState('pages');
  const [loading, setLoading] = useState(true);
  const [needAccount, setNeedAccount] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [accountId, setAccountId] = useState('');
  const [notice, setNotice] = useState('');

  const [projects, setProjects] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [zones, setZones] = useState([]);
  const [routes, setRoutes] = useState([]);

  // 展开的详情（同一时刻只展开一个）
  const [openProject, setOpenProject] = useState('');
  const [deployments, setDeployments] = useState(null);
  const [envs, setEnvs] = useState(null);
  const [envForm, setEnvForm] = useState({ open: false, key: '', value: '', secret: false });
  const [openZone, setOpenZone] = useState('');
  const [dns, setDns] = useState(null);
  const [zoneDetail, setZoneDetail] = useState(null);

  // 表单
  const [newProject, setNewProject] = useState({ open: false, name: '' });
  const [dnsForm, setDnsForm] = useState({ open: false, type: 'A', name: '', content: '', proxied: false, editingId: '' });
  const [routeForm, setRouteForm] = useState({ open: false, script: '', pattern: '' });
  const [deleteArm, setDeleteArm] = useState('');

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => { if (aliveRef.current) setNotice(''); }, TOAST_MS);
    return () => clearTimeout(id);
  }, [notice]);

  const run = useCallback(async (fn, label) => {
    if (label) setBusy(label);
    setError('');
    try {
      const result = await fn();
      return result;
    } catch (err) {
      if (aliveRef.current) setError(err.message);
      return null;
    } finally {
      if (aliveRef.current && label) setBusy('');
    }
  }, []);

  const loadAll = useCallback(async () => {
    setError('');
    const [p, w, z] = await Promise.all([
      run(() => api(ctx, API + '/cf/projects')),
      run(() => api(ctx, API + '/cf/workers')),
      run(() => api(ctx, API + '/cf/zones')),
    ]);
    if (!aliveRef.current) return;
    if (p === null && w === null && z === null) {
      setNeedAccount(true);
      setLoading(false);
      return;
    }
    setNeedAccount(false);
    if (p) { setProjects(p.items || []); setAccountId(p.accountId || ''); }
    if (w) setWorkers(w.items || []);
    if (z) setZones(z.items || []);
    // 路由单独取：权限不足时不影响前三块
    const r = await run(() => api(ctx, API + '/cf/routes'));
    if (aliveRef.current && r) setRoutes(r.items || []);
    if (aliveRef.current) setLoading(false);
  }, [ctx, run]);

  useEffect(() => { setLoading(true); loadAll(); }, [loadAll, props.reloadKey]);

  const openDash = (path) => {
    try {
      window.open('https://dash.cloudflare.com/' + encodeURIComponent(accountId) + '/' + path, '_blank', 'noopener');
    } catch { /* ignore */ }
  };

  /* ---------- Pages ---------- */
  const toggleProject = async (name) => {
    if (openProject === name) { setOpenProject(''); setDeployments(null); return; }
    setOpenProject(name);
    setDeployments(null);
    setEnvs(null);
    const [data, env] = await Promise.all([
      run(() => api(ctx, API + '/cf/projects/deployments?name=' + encodeURIComponent(name)), 'deployments'),
      run(() => api(ctx, API + '/cf/projects/env?name=' + encodeURIComponent(name))),
    ]);
    if (!aliveRef.current) return;
    if (data) setDeployments(data.items || []);
    if (env) setEnvs(env.production || []);
  };

  const createProject = async () => {
    const name = newProject.name.trim();
    if (!name) return;
    const ok = await run(() => api(ctx, API + '/cf/projects/create', { method: 'POST', body: { name } }), 'create');
    if (ok) {
      if (aliveRef.current) { setNewProject({ open: false, name: '' }); setNotice(t('cfCreated')); }
      await loadAll();
    }
  };

  /** 保存一条环境变量（同名覆盖）。 */
  const saveEnv = async (project) => {
    const key = envForm.key.trim();
    const value = envForm.value;
    if (!key) return;
    const vars = {};
    vars[key] = { value, type: envForm.secret ? 'secret_text' : 'plain_text' };
    const ok = await run(() => api(ctx, API + '/cf/projects/env', {
      method: 'POST',
      body: { name: project, vars },
    }), 'env');
    if (ok) {
      if (aliveRef.current) { setEnvForm({ open: false, key: '', value: '', secret: false }); setNotice(t('cfEnvSaved')); }
      const env = await run(() => api(ctx, API + '/cf/projects/env?name=' + encodeURIComponent(project)));
      if (aliveRef.current && env) setEnvs(env.production || []);
    }
  };

  const rollback = async (project, deploymentId) => {
    const ok = await run(() => api(ctx, API + '/cf/projects/rollback', {
      method: 'POST',
      body: { name: project, deploymentId },
    }), 'rollback');
    if (ok) {
      if (aliveRef.current) setNotice(t('cfRolledBack'));
      const data = await run(() => api(ctx, API + '/cf/projects/deployments?name=' + encodeURIComponent(project)));
      if (aliveRef.current && data) setDeployments(data.items || []);
    }
  };

  const deleteDeployment = async (project, deploymentId) => {
    const ok = await run(() => api(ctx, API + '/cf/projects/deployments/delete', {
      method: 'POST',
      body: { name: project, deploymentId, confirm: true },
    }), 'delete');
    if (ok) {
      const data = await run(() => api(ctx, API + '/cf/projects/deployments?name=' + encodeURIComponent(project)));
      if (aliveRef.current && data) setDeployments(data.items || []);
    }
  };

  const deleteProject = async (name) => {
    const ok = await run(() => api(ctx, API + '/cf/projects/delete', {
      method: 'POST', body: { name, confirm: true },
    }), 'delete');
    if (ok) { if (aliveRef.current) setNotice(t('cfDeleted')); await loadAll(); }
  };

  /* ---------- Workers ---------- */
  const deleteWorkerByName = async (name) => {
    const ok = await run(() => api(ctx, API + '/cf/workers/delete', {
      method: 'POST', body: { name, confirm: true },
    }), 'delete');
    if (ok) { if (aliveRef.current) setNotice(t('cfDeleted')); await loadAll(); }
  };

  /* ---------- 域名 / DNS ---------- */
  const toggleZone = async (zone) => {
    if (openZone === zone.id) { setOpenZone(''); setDns(null); setZoneDetail(null); return; }
    setOpenZone(zone.id);
    setDns(null);
    setZoneDetail(null);
    const [records, detail] = await Promise.all([
      run(() => api(ctx, API + '/cf/dns?zoneId=' + encodeURIComponent(zone.id))),
      run(() => api(ctx, API + '/cf/zones/detail?zoneId=' + encodeURIComponent(zone.id))),
    ]);
    if (!aliveRef.current) return;
    if (records) setDns(records.items || []);
    if (detail) setZoneDetail(detail.zone || null);
  };

  const reloadDns = async (zoneId) => {
    const data = await run(() => api(ctx, API + '/cf/dns?zoneId=' + encodeURIComponent(zoneId)));
    if (aliveRef.current && data) setDns(data.items || []);
  };

  const addDns = async () => {
    const zoneId = openZone;
    if (!zoneId) return;
    const name = dnsForm.name.trim();
    const content = dnsForm.content.trim();
    if (!name || !content) return;

    if (dnsForm.editingId !== '') {
      // 编辑已有记录：只提交变化的字段（整条重写会让 Cloudflare 重置 TTL）。
      const body = {
        zoneId,
        recordId: dnsForm.editingId,
        type: dnsForm.type,
        name,
        content,
        proxied: dnsForm.proxied,
      };
      const ok = await run(() => api(ctx, API + '/cf/dns/update', { method: 'POST', body }), 'dns');
      if (ok) {
        if (aliveRef.current) {
          setDnsForm({ open: false, type: 'A', name: '', content: '', proxied: false, editingId: '' });
          setNotice(t('cfDnsUpdated'));
        }
        await reloadDns(zoneId);
      }
      return;
    }

    const body = { zoneId, type: dnsForm.type, name, content, proxied: dnsForm.proxied };
    const ok = await run(() => api(ctx, API + '/cf/dns/create', { method: 'POST', body }), 'dns');
    if (ok) {
      if (aliveRef.current) {
        setDnsForm({ open: false, type: 'A', name: '', content: '', proxied: false, editingId: '' });
        setNotice(t('cfDnsAdded'));
      }
      await reloadDns(zoneId);
    }
  };

  /** 把一条记录填进表单，切换成编辑模式。 */
  const editDns = (record) => {
    setDnsForm({
      open: true,
      type: record.type,
      name: record.name,
      content: record.content,
      proxied: record.proxied,
      editingId: record.id,
    });
  };

  const removeDns = async (recordId) => {
    const zoneId = openZone;
    if (!zoneId) return;
    const ok = await run(() => api(ctx, API + '/cf/dns/delete', {
      method: 'POST', body: { zoneId, recordId, confirm: true },
    }), 'dns');
    if (ok) { if (aliveRef.current) setNotice(t('cfDnsDeleted')); await reloadDns(zoneId); }
  };

  const purge = async () => {
    const zoneId = openZone;
    if (!zoneId) return;
    const ok = await run(() => api(ctx, API + '/cf/zones/purge', { method: 'POST', body: { zoneId } }), 'purge');
    if (ok && aliveRef.current) setNotice(t('cfCachePurged'));
  };

  const toggleDevMode = async () => {
    const zoneId = openZone;
    if (!zoneId || !zoneDetail) return;
    const next = !zoneDetail.developmentMode;
    const ok = await run(() => api(ctx, API + '/cf/zones/development', {
      method: 'POST', body: { zoneId, enabled: next },
    }), 'devmode');
    if (ok && aliveRef.current) {
      setZoneDetail(Object.assign({}, zoneDetail, { developmentMode: next }));
      setNotice(next ? t('cfDevModeOn') : t('cfDevModeOff'));
    }
  };

  /* ---------- 路由 ---------- */
  const addRoute = async () => {
    const script = routeForm.script.trim();
    const pattern = routeForm.pattern.trim();
    if (!script || !pattern) return;
    const ok = await run(() => api(ctx, API + '/cf/routes/create', {
      method: 'POST', body: { script, pattern },
    }), 'route');
    if (ok) {
      if (aliveRef.current) { setRouteForm({ open: false, script: '', pattern: '' }); setNotice(t('cfRouteAdded')); }
      const r = await run(() => api(ctx, API + '/cf/routes'));
      if (aliveRef.current && r) setRoutes(r.items || []);
    }
  };

  const removeRoute = async (routeId) => {
    const ok = await run(() => api(ctx, API + '/cf/routes/delete', {
      method: 'POST', body: { routeId, confirm: true },
    }), 'route');
    if (ok) {
      const r = await run(() => api(ctx, API + '/cf/routes'));
      if (aliveRef.current && r) setRoutes(r.items || []);
    }
  };

  /* ---------- 渲染 ---------- */
  if (needAccount) {
    return h('div', { className: 'dsh-push-pickguide' },
      h(CloudflareMark, { size: 28 }),
      h('div', { className: 'dsh-push-pickguide-title' }, t('cfNeedAccount')),
      h('div', { className: 'dsh-push-pickguide-text' }, t('cfNoAccountLong')));
  }

  if (loading) {
    return h('div', { className: 'dsh-push-skel', 'aria-hidden': 'true' },
      CONTRIB_SKELETON.map((row) => h('div', { key: row, className: 'dsh-push-skel-row' })));
  }

  const armBtn = (key, onConfirm, title) => h('button', {
    type: 'button',
    className: 'dsh-push-iconbtn',
    title: deleteArm === key ? t('cfDeleteConfirm') : (title || t('cfDelete')),
    'aria-label': t('cfDelete'),
    disabled: Boolean(busy),
    onClick: () => {
      if (deleteArm !== key) { setDeleteArm(key); return; }
      setDeleteArm('');
      onConfirm();
    },
  }, h(Icon, { name: 'close', size: 12 }));

  /* Pages */
  const pagesBody = projects.length === 0
    ? h('div', { className: 'dsh-push-hint' }, t('cfEmpty'))
    : h('div', { className: 'dsh-push-rows' }, projects.map((p) => {
      const open = openProject === p.name;
      return h('div', { key: p.name, className: 'dsh-push-cf-item' },
        h('div', { className: 'dsh-push-row' },
          h('button', {
            type: 'button',
            className: 'dsh-push-cf-expand',
            title: open ? t('cfCollapse') : t('cfExpand'),
            onClick: () => toggleProject(p.name),
          }, h(Icon, { name: open ? 'chevronDown' : 'chevron', size: 11 })),
          h('div', { className: 'dsh-push-row-label' },
            h('div', { className: 'dsh-push-row-title dsh-push-mono' }, p.name),
            h('div', { className: 'dsh-push-row-hint' },
              [p.latestUrl, p.repoName ? p.repoOwner + '/' + p.repoName : null]
                .filter(Boolean).join(' · ') || t('cfNoDeployment'))),
          h('div', { className: 'dsh-push-row-control' },
            h(Btn, { mini: true, title: t('cfOpenDash'), onClick: () => openDash('workers-and-pages/view/pages/' + p.name) },
              h(Icon, { name: 'external', size: 11 })),
            armBtn('p:' + p.name, () => deleteProject(p.name)))),
        open
          ? h('div', { className: 'dsh-push-cf-sub' },
            h('div', { className: 'dsh-push-cf-sub-head' },
              h('span', null, t('cfDeployments')),
              h(Btn, {
                mini: true,
                disabled: Boolean(busy),
                onClick: () => toggleProject(p.name),
              }, t('refresh'))),
            deployments === null
              ? h('div', { className: 'dsh-push-hint' }, t('loading'))
              : deployments.length === 0
                ? h('div', { className: 'dsh-push-hint' }, t('cfNoDeployments'))
                : h('div', { className: 'dsh-push-cf-deploy-list' },
                  deployments.map((d) => h('div', { key: d.id, className: 'dsh-push-cf-deploy-row' },
                    h('span', { className: 'dsh-push-mono' }, d.shortId),
                    h('span', { className: 'dsh-push-hint' },
                      d.environment + ' · ' + relativeTime(d.createdOn)
                      + (d.branch ? ' · ' + d.branch : '')),
                    h('span', { className: 'dsh-push-page-spacer' }),
                    h(Btn, {
                      mini: true,
                      disabled: Boolean(busy),
                      title: t('cfRollback'),
                      onClick: () => rollback(p.name, d.id),
                    }, t('cfRollback')),
                    armBtn('d:' + d.id, () => deleteDeployment(p.name, d.id))))),
            h('div', { className: 'dsh-push-cf-sub-head dsh-push-cf-envhead' },
              h('span', null, t('cfEnvTitle')),
              h(Btn, {
                mini: true,
                disabled: Boolean(busy),
                onClick: () => setEnvForm({ open: !envForm.open, key: '', value: '', secret: false }),
              }, t('cfEnvAdd'))),
            envForm.open
              ? h('div', { className: 'dsh-push-form dsh-push-cf-envform' },
                h('input', {
                  className: 'dsh-push-input',
                  value: envForm.key,
                  placeholder: t('cfEnvKey'),
                  spellCheck: false,
                  onChange: (e) => setEnvForm(Object.assign({}, envForm, { key: e.target.value })),
                }),
                h('input', {
                  className: 'dsh-push-input',
                  value: envForm.value,
                  placeholder: t('cfEnvValue'),
                  spellCheck: false,
                  onChange: (e) => setEnvForm(Object.assign({}, envForm, { value: e.target.value })),
                }),
                h('div', { className: 'dsh-push-inline' },
                  h('label', { className: 'dsh-push-cf-check' },
                    h('input', {
                      type: 'checkbox',
                      checked: envForm.secret,
                      onChange: (e) => setEnvForm(Object.assign({}, envForm, { secret: e.target.checked })),
                    }),
                    t('cfEnvSecret')),
                  h('span', { className: 'dsh-push-page-spacer' }),
                  h(Btn, { kind: 'primary', mini: true, disabled: Boolean(busy), onClick: () => saveEnv(p.name) }, t('cfSave')),
                  h(Btn, { mini: true, onClick: () => setEnvForm({ open: false, key: '', value: '', secret: false }) }, t('cancel'))))
              : null,
            envs === null
              ? null
              : envs.length === 0
                ? h('div', { className: 'dsh-push-hint' }, t('cfEnvEmpty'))
                : h('div', { className: 'dsh-push-cf-envlist' },
                  envs.map((e) => h('div', { key: e.key, className: 'dsh-push-cf-envrow' },
                    h('span', { className: 'dsh-push-mono' }, e.key),
                    h('span', { className: 'dsh-push-pill dsh-push-pill--muted' },
                      e.type === 'secret_text' ? t('cfEnvSecret') : t('cfEnvPlain'))))))
          : null);
    }));

  /* Workers */
  const workersBody = workers.length === 0
    ? h('div', { className: 'dsh-push-hint' }, t('cfEmpty'))
    : h('div', { className: 'dsh-push-rows' }, workers.map((w) => h('div', { key: w.name, className: 'dsh-push-row' },
      h('div', { className: 'dsh-push-row-label' },
        h('div', { className: 'dsh-push-row-title dsh-push-mono' }, w.name),
        h('div', { className: 'dsh-push-row-hint' }, relativeTime(w.modifiedOn))),
      h('div', { className: 'dsh-push-row-control' },
        h(Btn, { mini: true, title: t('cfOpenDash'), onClick: () => openDash('workers/view/' + w.name) },
          h(Icon, { name: 'external', size: 11 })),
        armBtn('w:' + w.name, () => deleteWorkerByName(w.name))))));

  /* 域名 */
  const zonesBody = zones.length === 0
    ? h('div', { className: 'dsh-push-hint' }, t('cfEmpty'))
    : h('div', { className: 'dsh-push-rows' }, zones.map((z) => {
      const open = openZone === z.id;
      return h('div', { key: z.id, className: 'dsh-push-cf-item' },
        h('div', { className: 'dsh-push-row' },
          h('button', {
            type: 'button',
            className: 'dsh-push-cf-expand',
            title: open ? t('cfCollapse') : t('cfExpandDns'),
            onClick: () => toggleZone(z),
          }, h(Icon, { name: open ? 'chevronDown' : 'chevron', size: 11 })),
          h('div', { className: 'dsh-push-row-label' },
            h('div', { className: 'dsh-push-row-title dsh-push-mono' }, z.name),
            h('div', { className: 'dsh-push-row-hint' },
              z.status + (zoneDetail && open && zoneDetail.plan ? ' · ' + zoneDetail.plan : ''))),
          h('div', { className: 'dsh-push-row-control' },
            h(Btn, { mini: true, title: t('cfOpenDash'), onClick: () => openDash('zones/' + z.id) },
              h(Icon, { name: 'external', size: 11 })))),
        open
          ? h('div', { className: 'dsh-push-cf-sub' },
            h('div', { className: 'dsh-push-cf-sub-head' },
              h('span', null, t('cfZoneActions')),
              h('div', { className: 'dsh-push-inline' },
                h(Btn, { mini: true, disabled: Boolean(busy), onClick: purge }, t('cfPurgeCache')),
                zoneDetail
                  ? h(Btn, {
                    mini: true,
                    active: zoneDetail.developmentMode,
                    disabled: Boolean(busy),
                    onClick: toggleDevMode,
                  }, zoneDetail.developmentMode ? t('cfDevModeOnShort') : t('cfDevModeOffShort'))
                  : null,
                h(Btn, {
                  mini: true,
                  disabled: Boolean(busy),
                  onClick: () => setDnsForm({ open: true, type: 'A', name: '', content: '', proxied: false, editingId: '' }),
                }, t('cfAddDns')))),
            dnsForm.open
              ? h('div', { className: 'dsh-push-form dsh-push-cf-dnsform' },
                h('div', { className: 'dsh-push-cf-sub-head' },
                  h('span', null, dnsForm.editingId !== '' ? t('cfDnsEdit') : t('cfDnsNew'))),
                h('div', { className: 'dsh-push-inline' },
                  h('select', {
                    className: 'dsh-push-select',
                    value: dnsForm.type,
                    onChange: (e) => setDnsForm(Object.assign({}, dnsForm, { type: e.target.value })),
                  }, (dns && dns.types ? dns.types : [{ id: 'A', label: 'A' }]).map((ty) => h('option', { key: ty.id, value: ty.id }, ty.label))),
                  h('input', {
                    className: 'dsh-push-input',
                    value: dnsForm.name,
                    placeholder: t('cfDnsName'),
                    spellCheck: false,
                    onChange: (e) => setDnsForm(Object.assign({}, dnsForm, { name: e.target.value })),
                  })),
                h('input', {
                  className: 'dsh-push-input',
                  value: dnsForm.content,
                  placeholder: t('cfDnsContent'),
                  spellCheck: false,
                  onChange: (e) => setDnsForm(Object.assign({}, dnsForm, { content: e.target.value })),
                }),
                h('div', { className: 'dsh-push-inline' },
                  ['A', 'AAAA', 'CNAME'].includes(dnsForm.type)
                    ? h('label', { className: 'dsh-push-cf-check' },
                      h('input', {
                        type: 'checkbox',
                        checked: dnsForm.proxied,
                        onChange: (e) => setDnsForm(Object.assign({}, dnsForm, { proxied: e.target.checked })),
                      }),
                      t('cfDnsProxied'))
                    : null,
                  h('span', { className: 'dsh-push-page-spacer' }),
                  h(Btn, { kind: 'primary', mini: true, disabled: Boolean(busy), onClick: addDns }, t('cfCreate')),
                  h(Btn, { mini: true, onClick: () => setDnsForm({ open: false, type: 'A', name: '', content: '', proxied: false, editingId: '' }) }, t('cancel'))))
              : null,
            dns === null
              ? h('div', { className: 'dsh-push-hint' }, t('loading'))
              : dns.length === 0
                ? h('div', { className: 'dsh-push-hint' }, t('cfNoDns'))
                : h('div', { className: 'dsh-push-cf-dnslist' },
                  dns.map((r) => h('div', { key: r.id, className: 'dsh-push-cf-dnsrow' },
                    h('span', { className: 'dsh-push-pill dsh-push-pill--muted' }, r.type),
                    h('span', { className: 'dsh-push-mono' }, r.name),
                    h('span', { className: 'dsh-push-hint' }, r.content),
                    r.proxied ? h('span', { className: 'dsh-push-pill dsh-push-pill--ok' }, t('cfProxied')) : null,
                    h('span', { className: 'dsh-push-page-spacer' }),
                    h(Btn, { mini: true, title: t('cfEdit'), onClick: () => editDns(r) },
                      h(Icon, { name: 'gear', size: 10 })),
                    armBtn('r:' + r.id, () => removeDns(r.id))))))
          : null);
    }));

  /* 路由 */
  const routesBody = h('div', null,
    routeForm.open
      ? h('div', { className: 'dsh-push-form' },
        h('input', {
          className: 'dsh-push-input',
          value: routeForm.script,
          placeholder: t('cfRouteScript'),
          spellCheck: false,
          onChange: (e) => setRouteForm(Object.assign({}, routeForm, { script: e.target.value })),
        }),
        h('input', {
          className: 'dsh-push-input',
          value: routeForm.pattern,
          placeholder: t('cfRoutePattern'),
          spellCheck: false,
          onChange: (e) => setRouteForm(Object.assign({}, routeForm, { pattern: e.target.value })),
        }),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', mini: true, disabled: Boolean(busy), onClick: addRoute }, t('cfCreate')),
          h(Btn, { mini: true, onClick: () => setRouteForm({ open: false, script: '', pattern: '' }) }, t('cancel'))))
      : null,
    routes.length === 0
      ? h('div', { className: 'dsh-push-hint' }, t('cfNoRoutes'))
      : h('div', { className: 'dsh-push-rows' }, routes.map((r) => h('div', { key: r.id, className: 'dsh-push-row' },
        h('div', { className: 'dsh-push-row-label' },
          h('div', { className: 'dsh-push-row-title dsh-push-mono' }, r.pattern),
          h('div', { className: 'dsh-push-row-hint' }, '→ ' + r.script)),
        h('div', { className: 'dsh-push-row-control' },
          armBtn('rt:' + r.id, () => removeRoute(r.id)))))));

  const tabOptions = [
    { value: 'pages', label: t('cfProjectsTitle') + ' ' + projects.length },
    { value: 'workers', label: t('cfWorkersTitle') + ' ' + workers.length },
    { value: 'zones', label: t('cfZonesTitle') + ' ' + zones.length },
    { value: 'routes', label: t('cfRoutesTitle') + ' ' + routes.length },
  ];

  const actionRow = h('div', { className: 'dsh-push-inline dsh-push-cf-actions' },
    tab === 'pages'
      ? h(Btn, { mini: true, disabled: Boolean(busy), onClick: () => setNewProject({ open: !newProject.open, name: '' }) }, t('cfNewProject'))
      : null,
    tab === 'routes'
      ? h(Btn, { mini: true, disabled: Boolean(busy), onClick: () => setRouteForm({ open: !routeForm.open, script: '', pattern: '' }) }, t('cfAddRoute'))
      : null,
    h('span', { className: 'dsh-push-page-spacer' }),
    h(Btn, { mini: true, disabled: Boolean(busy), onClick: loadAll }, busy ? t('loading') : t('refresh')));

  return h('div', null,
    h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, t('cfPanelTitle')),
        h(CloudflareAccountPicker, { ctx, onError: setError, onChange: loadAll })),
      error ? h('div', { className: 'dsh-push-error' }, error) : null,
      notice ? h('div', { className: 'dsh-push-hint dsh-push-cf-notice' }, notice) : null,
      h('div', { className: 'dsh-push-modal-tabs' }, h(TabRow, { options: tabOptions, value: tab, onChange: setTab })),
      actionRow,
      newProject.open
        ? h('div', { className: 'dsh-push-form' },
          h('input', {
            className: 'dsh-push-input',
            value: newProject.name,
            placeholder: t('cfProjectName'),
            spellCheck: false,
            onChange: (e) => setNewProject({ open: true, name: e.target.value }),
          }),
          h('div', { className: 'dsh-push-hint' }, t('cfNewProjectHint')),
          h('div', { className: 'dsh-push-inline' },
            h(Btn, { kind: 'primary', mini: true, disabled: busy === 'create' || newProject.name.trim() === '', onClick: createProject }, t('cfCreate')),
            h(Btn, { mini: true, onClick: () => setNewProject({ open: false, name: '' }) }, t('cancel'))))
        : null,
      tab === 'pages' ? pagesBody
        : tab === 'workers' ? workersBody
          : tab === 'zones' ? zonesBody : routesBody));
}

/* ───────────── Cloudflare 工作区标签页（部署） ───────────── */

/**
 * 工作区标签页的 Cloudflare 一页：项目级部署。
 * @param {{ctx: object, scope?: {cwd: string, repoRoot?: string}}} props
 */
function CloudflareWorkspaceTab(props) {
  const ctx = props.ctx;
  const cwd = (props.scope && (props.scope.repoRoot || props.scope.cwd)) || '';
  const [kind, setKind] = useState(null);
  const [detecting, setDetecting] = useState(false);
  const [projects, setProjects] = useState(null);
  const [project, setProject] = useState('');
  const [workerName, setWorkerName] = useState('');
  const [branch, setBranch] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const [initOpen, setInitOpen] = useState(false);
  const [initName, setInitName] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => { if (aliveRef.current) setNotice(''); }, TOAST_MS);
    return () => clearTimeout(id);
  }, [notice]);

  const detect = useCallback(async () => {
    if (!cwd) return;
    setDetecting(true);
    setError('');
    try {
      const data = await api(ctx, API + '/cf/detect?path=' + encodeURIComponent(cwd));
      if (aliveRef.current) setKind(data && data.kind ? data.kind.type : null);
    } catch (err) {
      if (aliveRef.current) { setError(err.message); setKind(null); }
    } finally {
      if (aliveRef.current) setDetecting(false);
    }
  }, [ctx, cwd]);

  const loadProjects = useCallback(async () => {
    try {
      const data = await api(ctx, API + '/cf/projects');
      if (!aliveRef.current) return;
      const items = data.items || [];
      setProjects(items);
      if (items.length === 1) setProject(items[0].name);
    } catch (err) {
      if (aliveRef.current && err.code !== 'NO_ACCOUNT') setError(err.message);
      if (aliveRef.current) setProjects([]);
    }
  }, [ctx]);

  useEffect(() => { detect(); loadProjects(); }, [detect, loadProjects]);

  const deploy = async () => {
    setBusy('deploy');
    setError('');
    setResult(null);
    try {
      const body = {
        path: cwd,
        kind,
        project: kind === 'pages' ? project.trim() : undefined,
        name: kind === 'worker' ? workerName.trim() : undefined,
        branch: kind === 'pages' && branch.trim() !== '' ? branch.trim() : undefined,
      };
      const data = await api(ctx, API + '/cf/deploy', { method: 'POST', body });
      if (aliveRef.current) setResult(data);
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy('');
    }
  };

  const initWorker = async () => {
    setBusy('init');
    setError('');
    try {
      const data = await api(ctx, API + '/cf/worker/init', {
        method: 'POST',
        body: { path: cwd, name: initName.trim() || undefined },
      });
      if (aliveRef.current) {
        setInitOpen(false);
        setInitName('');
        setNotice(data.created.length > 0 ? t('cfWorkerInited') : t('cfNothingToDo'));
      }
      await detect();
      if (aliveRef.current) setWorkerName(data.name);
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setBusy('');
    }
  };

  const copyUrl = async (url) => {
    const ok = await copyText(url);
    if (aliveRef.current) setNotice(ok ? t('copied') : t('copyFailed'));
  };

  if (!cwd) {
    return h('div', { className: 'dsh-push-pickguide' },
      h(CloudflareMark, { size: 28 }),
      h('div', { className: 'dsh-push-pickguide-title' }, t('cfNeedDir')),
      h('div', { className: 'dsh-push-pickguide-text' }, t('cfNeedDirHint')));
  }

  const kindHint = detecting
    ? h('div', { className: 'dsh-push-hint' }, t('cfDetecting'))
    : kind === 'pages'
      ? h('div', { className: 'dsh-push-cf-kind' }, t('cfDetectPages'))
      : kind === 'worker'
        ? h('div', { className: 'dsh-push-cf-kind' }, t('cfDetectWorker'))
        : h('div', { className: 'dsh-push-cf-empty-state' },
          h('div', { className: 'dsh-push-hint' }, t('cfNotAProject')),
          h('div', { className: 'dsh-push-hint' }, t('cfNotAProjectHint')));

  /* 不是可部署项目时，直接给一条「新建 Worker 项目」的路。 */
  const initBlock = kind === null && !detecting
    ? (initOpen
      ? h('div', { className: 'dsh-push-form' },
        h('input', {
          className: 'dsh-push-input',
          value: initName,
          placeholder: t('cfWorkerNameLabel'),
          spellCheck: false,
          onChange: (e) => setInitName(e.target.value),
        }),
        h('div', { className: 'dsh-push-hint' }, t('cfCreateWorkerHint')),
        h('div', { className: 'dsh-push-inline' },
          h(Btn, { kind: 'primary', mini: true, disabled: busy === 'init', onClick: initWorker }, t('cfWorkerInit')),
          h(Btn, { mini: true, onClick: () => { setInitOpen(false); setInitName(''); } }, t('cancel'))))
      : h('div', { className: 'dsh-push-inline' },
        h(Btn, { mini: true, onClick: () => setInitOpen(true) }, t('cfCreateWorker'))))
    : null;

  const projectSelect = kind === 'pages' && projects && projects.length > 0
    ? h('select', {
      className: 'dsh-push-select',
      value: project,
      onChange: (e) => setProject(e.target.value),
    },
      h('option', { value: '' }, t('cfPickProject')),
      projects.map((p) => h('option', { key: p.name, value: p.name }, p.name)))
    : null;

  const deployForm = kind === null
    ? null
    : h('div', { className: 'dsh-push-group' },
      kind === 'pages'
        ? (projectSelect || h('input', {
          className: 'dsh-push-input',
          value: project,
          placeholder: t('cfProjectName'),
          spellCheck: false,
          onChange: (e) => setProject(e.target.value),
        }))
        : h('input', {
          className: 'dsh-push-input',
          value: workerName,
          placeholder: t('cfNeedWorker'),
          spellCheck: false,
          onChange: (e) => setWorkerName(e.target.value),
        }),
      kind === 'pages'
        ? h('input', {
          className: 'dsh-push-input',
          value: branch,
          placeholder: t('cfBranchOptional'),
          spellCheck: false,
          onChange: (e) => setBranch(e.target.value),
        })
        : null,
      h('div', { className: 'dsh-push-inline' },
        h(Btn, {
          kind: 'primary',
          disabled: Boolean(busy) || (kind === 'pages' && project.trim() === '') || (kind === 'worker' && workerName.trim() === ''),
          onClick: deploy,
        }, busy === 'deploy' ? t('cfDeploying') : t('cfDeployAction')),
        h(Btn, { disabled: Boolean(busy), onClick: () => setReviewOpen(true) }, t('cfReviewOpen'))));

  const deployUrl = result
    ? (result.kind === 'pages' ? (result.deployment && result.deployment.url) : result.url)
    : '';

  const resultBlock = result
    ? h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, result.kind === 'pages' ? t('cfDeployedPages') : t('cfDeployedWorker'))),
      deployUrl
        ? h('div', { className: 'dsh-push-cf-deploy-url' },
          h('a', {
            href: deployUrl,
            target: '_blank',
            rel: 'noopener',
            className: 'dsh-push-mono',
            title: deployUrl,
          }, deployUrl),
          h(Btn, { mini: true, onClick: () => copyUrl(deployUrl) }, t('copy')))
        : null,
      result.dashUrl
        ? h('div', { className: 'dsh-push-inline' },
          h(Btn, { mini: true, onClick: () => { try { window.open(result.dashUrl, '_blank', 'noopener'); } catch { /* ignore */ } } }, t('cfDeployOpenDash')))
        : null)
    : null;

  return h('div', null,
    h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, t('cfDeployTitle')),
        h(Btn, { mini: true, disabled: detecting, onClick: () => { detect(); loadProjects(); } },
          detecting ? t('cfDetecting') : t('refresh'))),
      kindHint,
      initBlock,
      h('div', { className: 'dsh-push-hint dsh-push-cf-path', title: cwd }, cwd)),
    deployForm,
    resultBlock,
    notice ? h('div', { className: 'dsh-push-hint' }, notice) : null,
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    h(CloudflareReviewDialog, {
      open: reviewOpen,
      ctx,
      cwd,
      kind,
      onClose: () => setReviewOpen(false),
      onReviewed: () => {},
    }));
}

/**
 * 部署前审查弹窗（Cloudflare 版）。
 * @param {{ctx: object, open: boolean, cwd: string, kind: string|null,
 *   onClose: () => void, onReviewed?: (data: object) => void}} props
 */
function CloudflareReviewDialog(props) {
  const ctx = props.ctx;
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  useEffect(() => {
    if (props.open) { setResult(null); setError(''); }
  }, [props.open]);

  if (!props.open) return null;

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    try {
      const data = await api(ctx, API + '/cf/review', {
        method: 'POST',
        body: { path: props.cwd, kind: props.kind || undefined },
      });
      if (aliveRef.current) {
        setResult(data);
        if (typeof props.onReviewed === 'function') props.onReviewed(data);
      }
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    } finally {
      if (aliveRef.current) setRunning(false);
    }
  };

  const findings = result ? result.findings || [] : [];
  const blockers = findings.filter((f) => f.severity === 'blocker').length;

  const body = running
    ? h('div', { className: 'dsh-push-hint' }, t('rvRunning'))
    : result
      ? h('div', { className: 'dsh-push-cf-review' },
        blockers > 0 ? h('div', { className: 'dsh-push-error' }, t('cfReviewBlocker')) : null,
        findings.length === 0
          ? h('div', { className: 'dsh-push-hint' }, t('cfReviewNone'))
          : h('div', { className: 'dsh-push-rv-findings' },
            findings.map((f, i) => h('div', { key: i, className: 'dsh-push-rv-finding' },
              h('span', { className: 'dsh-push-rv-sev dsh-push-rv-sev--' + f.severity },
                h('span', { className: 'dsh-push-rv-dot' }),
                t(SEVERITY_LABEL[f.severity] || 'rvSeverityInfo')),
              h('span', { className: 'dsh-push-rv-finding-body' },
                h('span', { className: 'dsh-push-rv-finding-head' },
                  h('span', { className: 'dsh-push-rv-finding-title' }, f.title)),
                f.detail ? h('span', { className: 'dsh-push-rv-finding-detail' }, f.detail) : null,
                f.file ? h('span', { className: 'dsh-push-rv-finding-file' }, f.file) : null)))),
        h('div', { className: 'dsh-push-hint' }, result.summary))
      : h('div', { className: 'dsh-push-hint' }, t('cfReviewHint'));

  return h(Modal, {
    open: true,
    onClose: props.onClose,
    title: t('cfReviewOpen'),
    footer: [
      h(Btn, { key: 'run', kind: 'primary', disabled: running, onClick: run }, running ? t('rvRunning') : t('pjRun')),
      h(Btn, { key: 'close', onClick: props.onClose }, t('close')),
    ],
  },
    error ? h('div', { className: 'dsh-push-error' }, error) : null,
    body);
}

/* ───────────── Git 目录选择（工作区标签页） ───────────── */

/**
 * 目录条：显示当前 Git 面板指向哪个目录，并提供「选择目录 / 跟随会话」。
 *
 * 会话目录经常是「装了几个仓库的容器」，根目录没有 .git，Git 面板只会显示
 * 「不是仓库」。这条目录条把「换一个目录看」变成一次点击。
 *
 * @param {{dir: string, source: string, onPick: () => void, onClear: () => void,
 *   compact?: boolean}} props
 */
function DirPickerBar(props) {
  const dir = props.dir || '';
  const picked = props.source === 'picked';
  return h('div', { className: 'dsh-push-npm-dirbar' + (props.compact ? ' dsh-push-npm-dirbar--compact' : '') },
    h(Icon, { name: 'branch', size: 12 }),
    dir === ''
      ? h('span', { className: 'dsh-push-npm-dirbar-empty' }, t('gitDirNone'))
      : h('span', { className: 'dsh-push-npm-dirbar-path', title: dir }, dir),
    picked
      ? h('span', { className: 'dsh-push-pill dsh-push-pill--muted' }, t('gitDirPicked'))
      : null,
    h('span', { className: 'dsh-push-page-spacer' }),
    h(Btn, { mini: true, onClick: props.onPick },
      picked || dir === '' ? t('gitDirPick') : t('gitDirChange')),
    picked ? h(Btn, { mini: true, onClick: props.onClear }, t('gitDirReset')) : null);
}

/**
 * Git 标签页使用的目录：默认跟随会话，选过之后以选中的为准。
 * @param {object} ctx
 * @param {string} scopeDir
 * @returns {{dir: string, override: string, pick: () => Promise<string>,
 *   clear: () => void, source: 'scope'|'picked'|'none'}}
 */
function useTabDir(ctx, scopeDir) {
  const [own, setOwn] = useState(() => readViewPref('gitDir', ''));
  const dir = own !== '' ? own : (scopeDir || '');
  const source = own !== '' ? 'picked' : (scopeDir ? 'scope' : 'none');

  const pick = async () => {
    let chosen = null;
    try {
      const workspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : null;
      if (workspace && typeof workspace.pickDirectory === 'function') {
        chosen = await workspace.pickDirectory();
      }
    } catch { /* 用户取消或服务不可用 */ }
    if (typeof chosen === 'string' && chosen !== '') {
      setOwn(chosen);
      writeViewPref('gitDir', chosen);
      return chosen;
    }
    return '';
  };

  const clear = () => {
    setOwn('');
    writeViewPref('gitDir', '');
  };

  return { dir, override: own, pick, clear, source };
}

/* ───────────── npm 设置页：账号卡片 + 我的包 ───────────── */

/**
 * 设置页的 npm 一页。
 *
 * 这里是唯一能增删账号的地方；包列表是这个账号名下的包。侧栏负责找包，
 * 工作区标签页负责当前项目，三者内容不重复。
 *
 * @param {{ctx: object, reloadKey?: number}} props
 */
function NpmSection(props) {
  const ctx = props.ctx;
  const [packages, setPackages] = useState(null);
  // 与左侧栏各自记住视图偏好：设置页更宽，默认用卡片。
  const [viewMode, setViewMode] = useState(() => readViewPref('npm.section', 'card'));
  const [cardSize, setCardSize] = useState(() => readViewPref('npm.section.size', 'small'));
  const [managePkg, setManagePkg] = useState(null);
  // 设置页同样自己记一个目录；三处共用同一个偏好键。
  const dirState = useNpmDir(ctx, '');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDone, setReviewDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const loadPackages = useCallback(async () => {
    try {
      const data = await api(ctx, API + '/npm/packages?size=30');
      if (aliveRef.current) setPackages(data ? data.items : []);
    } catch (err) {
      if (aliveRef.current && err.code !== 'NO_ACCOUNT') setError(err.message);
      if (aliveRef.current) setPackages(null);
    }
  }, [ctx]);

  useEffect(() => { loadPackages(); }, [loadPackages, props.reloadKey]);

  const refresh = async () => {
    setBusy(true);
    await loadPackages();
    if (aliveRef.current) setBusy(false);
  };

  const pkgRow = (pkg) => h('div', { key: pkg.name, className: 'dsh-push-row dsh-push-npm-pkgrow' },
    h('div', { className: 'dsh-push-row-main' },
      h('span', { className: 'dsh-push-mono' }, pkg.name),
      h('span', { className: 'dsh-push-hint' }, pkg.version ? 'v' + pkg.version : ''),
      h('span', { className: 'dsh-push-hint' }, relativeTime(pkg.date))),
    h('div', { className: 'dsh-push-inline' },
      h(Btn, { mini: true, onClick: () => copyText('npm i ' + pkg.name) },
        t('npmCopyInstall'))));

  const rows = packages || [];
  const list = rows.length === 0
    ? h('div', { className: 'dsh-push-hint' }, t('npmNoPackages'))
    : (viewMode === 'card'
      ? h('div', {
        key: 'npm-section-cards',
        className: 'dsh-push-repocards'
          + (cardSize === 'large' ? ' dsh-push-repocards--large' : ''),
      }, rows.map((pkg) => h(NpmPackageCard, {
        key: pkg.name,
        pkg,
        size: cardSize,
        onOpen: () => setManagePkg(pkg),
        onManage: () => setManagePkg(pkg),
      })))
      : h('div', { className: 'dsh-push-rows' }, rows.map((pkg) => h(NpmPackageRow, {
        key: pkg.name,
        pkg,
        expanded: false,
        onToggle: () => setManagePkg(pkg),
        onManage: () => setManagePkg(pkg),
      }))));

  const viewSwitch = h(ViewSwitch, {
    mode: viewMode,
    size: cardSize,
    onMode: (next) => { setViewMode(next); writeViewPref('npm.section', next); },
    onSize: (next) => { setCardSize(next); writeViewPref('npm.section.size', next); },
  });

  return h('div', { className: 'dsh-push-npm-settings' },
    h(NpmAccountCards, { ctx, onChanged: loadPackages }),
    h('div', { className: 'dsh-push-group' },
      h('div', { className: 'dsh-push-group-head' },
        h('span', null, t('npmPackagesSection')),
        h(Btn, { mini: true, disabled: busy, onClick: refresh },
          busy ? t('loading') : t('refresh')),
        h(Btn, { mini: true, onClick: () => setReviewOpen(true) }, t('npmReviewOpen'))),
      viewSwitch,
      error ? h('div', { className: 'dsh-push-error' }, error) : null,
      list),
    h(NpmDirBar, { ctx, dir: dirState.dir, onPick: dirState.pick, onClear: dirState.clear }),
    h(NpmPackageModal, {
      open: Boolean(managePkg),
      ctx,
      pkg: managePkg,
      cwd: '',
      onClose: () => setManagePkg(null),
      onChanged: loadPackages,
    }),
    h(ProjectReviewDialog, {
      open: reviewOpen,
      ctx,
      cwd: dirState.dir,
      onClose: () => setReviewOpen(false),
      onReviewed: (data) => setReviewDone(data),
    }));
}

/**
 * npm 是否已登录（同步判断，仅用于渲染一个提示条）。
 *
 * 这里的同步缓存是刻意的：侧栏在渲染时需要立刻知道「该不该提示去设置里
 * 添加账号」，而那次请求不是渲染的关键路径。真的操作仍由各面板自己请求。
 *
 * @returns {boolean}
 */
function npmLoggedIn() {
  return npmAccountCache.length > 0;
}

/** 由 NpmAccountCards / NpmSearchPanel 刷新。 */
const npmAccountCache = [];

/**
 * 读取账号列表并更新缓存。
 * @param {object} ctx
 * @returns {Promise<object[]>}
 */
async function npmRefreshAccounts(ctx) {
  try {
    const data = await api(ctx, API + '/npm/accounts');
    npmAccountCache.length = 0;
    if (data && Array.isArray(data.accounts)) npmAccountCache.push(...data.accounts);
    return npmAccountCache;
  } catch {
    return npmAccountCache;
  }
}

/* ───────────── npm 目录选择（三处面板共用） ───────────── */

/**
 * 目录条：显示当前目录，或提示选一个。
 *
 * 发布与打包都依赖一个真实目录，但三处 npm 面板拿不到它的方式不同
 * （侧栏没有 scope、设置页没有 scope、工作区标签页有 scope）。
 * 这里统一成一个控件：有 dir 时显示路径，没有时给「选择目录」。
 *
 * @param {{ctx: object, dir: string, onPick: () => void, onClear?: () => void,
 *   compact?: boolean}} props
 */
function NpmDirBar(props) {
  const dir = props.dir || '';
  return h('div', { className: 'dsh-push-npm-dirbar' + (props.compact ? ' dsh-push-npm-dirbar--compact' : '') },
    h(Icon, { name: 'branch', size: 12 }),
    dir === ''
      ? h('span', { className: 'dsh-push-npm-dirbar-empty' }, t('npmNoDirYet'))
      : h('span', { className: 'dsh-push-npm-dirbar-path', title: dir }, dir),
    h('span', { className: 'dsh-push-page-spacer' }),
    h(Btn, { mini: true, onClick: props.onPick },
      dir === '' ? t('headerPickDirBig') : t('npmChangeDir')),
    dir !== '' && typeof props.onClear === 'function'
      ? h(Btn, { mini: true, onClick: props.onClear }, t('headerClearDir'))
      : null);
}

/**
 * 读取并持久化 npm 面板使用的目录。
 *
 * 工作区标签页有 scope 时以 scope 为准（它跟随当前会话），否则用用户
 * 在本面板里选过的值。这样三处行为一致，又不会互相打架。
 *
 * @param {object} ctx
 * @param {string} scopeDir 来自 props.scope 的目录，可能为空
 * @returns {{dir: string, pick: () => Promise<void>, clear: () => void}}
 */
function useNpmDir(ctx, scopeDir) {
  const [own, setOwn] = useState(() => readViewPref('npmDir', ''));
  const dir = scopeDir && scopeDir !== '' ? scopeDir : own;

  const pick = async () => {
    let chosen = null;
    try {
      const workspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : null;
      if (workspace && typeof workspace.pickDirectory === 'function') {
        chosen = await workspace.pickDirectory();
      }
    } catch { /* 用户取消或服务不可用 */ }
    if (typeof chosen === 'string' && chosen !== '') {
      setOwn(chosen);
      writeViewPref('npmDir', chosen);
    }
  };

  const clear = () => {
    setOwn('');
    writeViewPref('npmDir', '');
  };

  return { dir, pick, clear };
}

/** 一条「标签 : 值」的事实，用于包详情顶部。 *//** 一条「标签 : 值」的事实，用于包详情顶部。 */
function packageFact(label, value) {
  return h('span', { className: 'dsh-push-npm-fact', key: label },
    h('span', { className: 'dsh-push-npm-fact-label' }, label),
    h('span', { className: 'dsh-push-npm-fact-value' }, value));
}

/** 字节数 → 人类可读；未知时给破折号而不是 0B。 */
function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

/** 复制到剪贴板：统一走 25-utils.js 的 copyText，这里不再重复定义。 */

    /* ───────────── npm：工作区依赖检查（本地读 package.json） ───────────── */    /* ───────────── npm：工作区依赖检查（本地读 package.json） ───────────── */

/**
 * 工作区依赖检查。
 *
 * 这是 npm 模块里唯一「不需要跳去别处」的重头功能：读本目录的
 * package.json，把每个依赖的版本号拿去问 registry，然后按「已最新 /
 * 有更新 / 读取失败」分组显示。
 *
 * @param {{ctx: object, cwd: string}} props
 */
function NpmDepsSection(props) {
  const ctx = props.ctx;
  const cwd = props.cwd || '';
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  const load = useCallback(async () => {
    if (cwd === '') return;
    setBusy(true);
    setError('');
    try {
      const data = await api(ctx, API + '/npm/deps?path=' + encodeURIComponent(cwd));
      if (aliveRef.current) setResult(data);
    } catch (err) {
      if (aliveRef.current) { setError(err.message); setResult(null); }
    } finally {
      if (aliveRef.current) setBusy(false);
    }
  }, [ctx, cwd]);

  useEffect(() => { load(); }, [load]);

  const items = (result && result.items) || [];
  const outdated = items.filter((row) => row.outdated);
  const current = items.filter((row) => !row.outdated && row.latest);
  const failed = items.filter((row) => row.error);

  const renderRow = (row) => h('div', { key: row.group + ':' + row.name, className: 'dsh-push-npm-dep' },
    h('span', { className: 'dsh-push-npm-dep-name' }, row.name),
    h('span', { className: 'dsh-push-npm-dep-range' }, row.range),
    h('span', { className: 'dsh-push-npm-dep-latest' },
      row.error ? '—' : 'v' + row.latest),
    row.outdated
      ? h('span', { className: 'dsh-push-pill dsh-push-pill--warn' }, t('npmDepOutdated'))
      : (row.error
        ? h('span', { className: 'dsh-push-pill' }, t('npmDepUnknown'))
        : h('span', { className: 'dsh-push-pill' }, t('npmDepCurrent'))));

  return h('div', { className: 'dsh-push-group' },
    h('div', { className: 'dsh-push-group-head' },
      h('span', null, t('npmDepsTitle')),
      h('div', { className: 'dsh-push-inline' },
        result
          ? h('span', { className: 'dsh-push-row-hint' },
            t('npmDepsSummary', { total: result.total, outdated: result.outdated }))
          : null,
        h(Btn, { mini: true, disabled: busy, onClick: load },
          busy ? t('loading') : t('refresh')))),

    cwd === ''
      ? h('div', { className: 'dsh-push-hint' }, t('npmDepsNoCwd'))
      : (error
        ? h('div', { className: 'dsh-push-error' }, error)
        : (busy && result === null
          ? h('div', { className: 'dsh-push-hint' }, t('npmDepsReading'))
          : (result === null
            ? null
            : (result.total === 0
              ? h('div', { className: 'dsh-push-hint' }, t('npmDepsEmpty'))
              : h('div', { className: 'dsh-push-npm-deps' },
                outdated.length > 0
                  ? h('div', { className: 'dsh-push-npm-depgroup' },
                    h('div', { className: 'dsh-push-npm-depgroup-head' },
                      t('npmDepGroupOutdated') + ' · ' + outdated.length),
                    outdated.map(renderRow))
                  : null,
                current.length > 0
                  ? h('div', { className: 'dsh-push-npm-depgroup' },
                    h('div', { className: 'dsh-push-npm-depgroup-head' },
                      t('npmDepGroupCurrent') + ' · ' + current.length),
                    current.map(renderRow))
                  : null,
                failed.length > 0
                  ? h('div', { className: 'dsh-push-npm-depgroup' },
                    h('div', { className: 'dsh-push-npm-depgroup-head' },
                      t('npmDepGroupFailed') + ' · ' + failed.length),
                    failed.map(renderRow))
                  : null))))));
}

    /* ───────────── B2. main page: remote repositories ───────────────────── */

    function ReposPage(props) {
            const ctx = props.ctx;
      const [density] = useDensity();
      // 本入口自己的平台记忆；切走再回来保持原选择。
      const [platform, setPlatform] = useState(() => readPlatform('panel'));
      const [npmReload, setNpmReload] = useState(0);
      const switchPlatform = (id) => {
        setPlatform(id);
        writePlatform('panel', id);
      }; const [state, setState] = useState(null);
      const [repos, setRepos] = useState([]);
      const [query, setQuery] = useState('');
      const [search, setSearch] = useState('');
      const [onlyPrivate, setOnlyPrivate] = useState(false);
      const [page, setPage] = useState(1);
      const [hasMore, setHasMore] = useState(false);
      const [loading, setLoading] = useState(true);
      const [error, setError] = useState('');
      const [expanded, setExpanded] = useState('');
      const [detail, setDetail] = useState(null);
      const [detailError, setDetailError] = useState('');
      const [deleteArm, setDeleteArm] = useState('');
      const [form, setForm] = useState({ name: '', description: '', isPrivate: true });
      const [notice, setNotice] = useState('');
      // Same contract as the settings-side list: the NAME opens the dialog,
      // the rest of the row expands the inline detail.
      const [manageRepo, setManageRepo] = useState(null);
      // List vs. cards on this page, remembered independently of the settings
      // page because the two surfaces have different widths.
      const [viewMode, setViewMode] = useState(() => readViewPref('page', 'card'));
      const [cardSize, setCardSize] = useState(() => readViewPref('page.size', 'small'));

      const aliveRef = useRef(true);
      useEffect(() => {
        aliveRef.current = true;
        return () => { aliveRef.current = false; };
      }, []);

      useEffect(() => {
        if (!notice) return undefined;
        const id = setTimeout(() => { if (aliveRef.current) setNotice(''); }, TOAST_MS);
        return () => clearTimeout(id);
      }, [notice]);

      const loadState = useCallback(async () => {
        try {
          const next = await api(ctx, API + '/state');
          if (aliveRef.current) setState(next);
        } catch (err) {
          if (aliveRef.current) setError(err.message);
        }
      }, [ctx]);

      const loadRepos = useCallback(async (nextPage, term) => {
        setLoading(true);
        setError('');
        try {
          const params = new URLSearchParams();
          params.set('page', String(nextPage));
          if (term) params.set('q', term);
          params.set('affiliation', 'owner,collaborator,organization_member');
          params.set('sort', 'updated');
          const data = await api(ctx, API + '/repos?' + params.toString());
          if (!aliveRef.current) return;
          const items = (data && data.items) || [];
          setRepos((prev) => (nextPage === 1 ? items : prev.concat(items)));
          setPage(nextPage);
          setHasMore(Boolean(data && data.hasMore));
        } catch (err) {
          if (aliveRef.current) {
            setError(err.message);
            if (nextPage === 1) setRepos([]);
          }
        } finally {
          if (aliveRef.current) setLoading(false);
        }
      }, [ctx]);

      useEffect(() => { loadState(); loadRepos(1, ''); }, [loadState, loadRepos]);

      // Cards on this page need the language mix as well.
      // The language cache lives outside React, so filling it does not
      // repaint anything by itself. Bump a counter when the fetch settles;
      // the re-render then picks the data up through languageOf().
      const [, bumpLang] = useState(0);
      useEffect(() => {
        if (repos.length === 0) return undefined;
        let live = true;
        prefetchLanguages(ctx, repos).then(() => {
          if (live) bumpLang((n) => n + 1);
        });
        return () => { live = false; };
      }, [ctx, repos]);

      const runSearch = () => {
        setSearch(query.trim());
        setExpanded('');
        setDetail(null);
        loadRepos(1, query.trim());
      };

      const accounts = (state && state.accounts) || [];
      const activeId = state ? state.activeAccountId : null;
      const active = accounts.find((a) => a.id === activeId) || null;
      const loggedIn = accounts.length > 0;

      const activate = async (accountId) => {
        if (!accountId) return;
        try {
          await api(ctx, API + '/accounts/activate', { method: 'POST', body: { accountId } });
          await loadState();
          await loadRepos(1, search);
          setExpanded('');
          setDetail(null);
        } catch (err) {
          setError(err.message);
        }
      };

      const toggleDetail = async (repo) => {
        if (expanded === repo.fullName) {
          setExpanded('');
          setDetail(null);
          return;
        }
        setExpanded(repo.fullName);
        setDetail(null);
        setDetailError('');
        try {
          const params = new URLSearchParams();
          params.set('owner', repo.owner);
          params.set('name', repo.name);
          const data = await api(ctx, API + '/repos/detail?' + params.toString());
          if (aliveRef.current) setDetail(data);
        } catch (err) {
          if (aliveRef.current) setDetailError(err.message);
        }
      };

      const createRepo = async () => {
        const name = form.name.trim();
        if (!name) {
          setNotice(t('tabInitNameRequired'));
          return;
        }
        try {
          await api(ctx, API + '/repos/create', {
            method: 'POST',
            body: { name, private: form.isPrivate, description: form.description, autoInit: false },
          });
          setForm({ name: '', description: '', isPrivate: true });
          setNotice(t('tabDone', { label: t('repoCreate') }));
          await loadRepos(1, search);
        } catch (err) {
          setError(err.message);
        }
      };

      const deleteRepo = async (repo) => {
        setDeleteArm('');
        try {
          await api(ctx, API + '/repos/delete', {
            method: 'POST',
            // §3c requires an explicit confirmation for destructive repo
            // actions; these surfaces already arm a two-step confirm in the
            // UI, so the flag records the user's intent rather than bypassing
            body: { owner: repo.owner, name: repo.name, confirm: true },
          });
          setNotice(t('tabDone', { label: t('repoDelete') }));
          setExpanded('');
          setDetail(null);
          await loadRepos(1, search);
        } catch (err) {
          setError(err.message);
        }
      };

      const copyClone = async (repo) => {
        const ok = await copyText(repo.cloneUrl || '');
        if (aliveRef.current) setNotice(ok ? t('copied') : t('copyFailed'));
      };

      const visibleRepos = onlyPrivate ? repos.filter((r) => r.private) : repos;

      const renderRepo = (repo) => {
        const open = expanded === repo.fullName;
        const armed = deleteArm === repo.fullName;
        return h('div', { className: 'dsh-push-repo', key: repo.fullName },
          h('div', { className: 'dsh-push-repo-head', onClick: () => toggleDetail(repo) },
            h(Icon, { name: 'chevron', size: 12 }),
            // Same split as the settings list: name → management dialog,
            // rest of the row → inline detail.
            h('button', {
              type: 'button',
              className: 'dsh-push-repo-name dsh-push-repo-name--link',
              title: repo.fullName + ' — ' + t('manageOpen'),
              onClick: (event) => {
                if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
                setManageRepo(repo);
              },
            }, repo.fullName),
            repo.private ? h('span', { className: 'dsh-push-pill' }, t('repoPrivateBadge')) : null,
            h('span', { className: 'dsh-push-repo-meta' }, repo.defaultBranch),
            h('span', { className: 'dsh-push-repo-meta', title: repo.updatedAt || '' },
              t('repoUpdated') + ' ' + relativeTime(repo.updatedAt))),

          repo.description
            ? h('div', { className: 'dsh-push-repo-desc', title: repo.description }, repo.description)
            : null,

          open
            ? h('div', { className: 'dsh-push-repo-detail' },
              h('div', { className: 'dsh-push-row-hint' },
                t('repoDefaultBranch') + ': ' + repo.defaultBranch
                + (repo.language ? ' · ' + repo.language : '')
                + (typeof repo.stars === 'number' ? ' · ' + repo.stars : '')),

              h('div', { className: 'dsh-push-section-sub', style: { padding: 0 } }, t('repoBranches')),
              detail && Array.isArray(detail.branches) && detail.branches.length > 0
                ? h('div', { className: 'dsh-push-chips' }, detail.branches.map((branch) => h('span', {
                  className: 'dsh-push-pill',
                  key: branch.name,
                  title: branch.sha || '',
                }, branch.name)))
                : h('div', { className: 'dsh-push-row-hint' }, detailError || t('repoNoDetail')),

              h('div', { className: 'dsh-push-actions' },
                h(Btn, { onClick: () => setManageRepo(repo) }, t('manageOpen')),
                h('a', {
                  className: 'dsh-push-btn',
                  href: repo.htmlUrl,
                  target: '_blank',
                  rel: 'noreferrer',
                }, h(Icon, { name: 'external', size: 12 }), t('repoOpen')),
                h(Btn, { onClick: () => copyClone(repo) }, t('repoClone')),
                armed
                  ? h(Btn, { kind: 'danger', onClick: () => deleteRepo(repo) }, t('repoDeleteConfirm'))
                  : h(Btn, { kind: 'danger', onClick: () => setDeleteArm(repo.fullName) }, t('repoDelete')),
                armed ? h(Btn, { onClick: () => setDeleteArm('') }, t('cancel')) : null),

              armed
                ? h('div', { className: 'dsh-push-dangerbox' },
                  h('div', { className: 'dsh-push-error' }, t('repoDeleteWarn')))
                : null)
            : null);
      };

      /* npm 视图：面板头部保留同一个切换器，正文换成 npm 的账号与包列表。
       * 两个平台共用同一个入口，入口数量不随平台增加。 */
      /* 左侧栏的 npm 只负责「找包 / 看包」：这里没有账号管理，那是设置页的
       * 职责。三个入口各做一件事，才不会变成三份一样的界面。 */
      if (platform === 'npm') {
        return h('div', { className: 'dsh-push-root dsh-push-page dsh-push-page--panel', style: densityStyle(density) },
          h('div', { className: 'dsh-push-page-head' },
            h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
            h('span', { className: 'dsh-push-page-spacer' }),
            // 和 GitHub 面板一样，头部显示并能切换当前账号。
            h(NpmAccountPicker, {
              ctx,
              onChange: () => setNpmReload((n) => n + 1),
            }),
            h(Btn, { mini: true, onClick: () => setNpmReload((n) => n + 1), title: t('refresh') },
              h(Icon, { name: 'refresh', size: 12 }))),
          h('div', { className: 'dsh-push-page-body' },
            h(NpmSearchPanel, {
              ctx,
              available: Boolean(npmLoggedIn()),
              reloadKey: npmReload,
            })));
      }

      if (platform === 'cloudflare') {
        return h('div', { className: 'dsh-push-root dsh-push-page dsh-push-page--panel', style: densityStyle(density) },
          h('div', { className: 'dsh-push-page-head' },
            h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
            h('span', { className: 'dsh-push-page-spacer' }),
            h(Btn, { mini: true, onClick: () => setNpmReload((n) => n + 1), title: t('refresh') },
              h(Icon, { name: 'refresh', size: 12 }))),
          h('div', { className: 'dsh-push-page-body' },
            h(CloudflarePanel, { ctx, reloadKey: npmReload })));
      }

      return h('div', { className: 'dsh-push-root dsh-push-page dsh-push-page--panel', style: densityStyle(density) },
        h('div', { className: 'dsh-push-page-head' },
          // 标题位置放平台切换器：它同时说明「现在看的是哪个平台」和
          // 「可以切到哪」，比一个静态标题信息量更大。
          h(PlatformSwitcher, { value: platform, onChange: switchPlatform }),
          h('span', { className: 'dsh-push-page-spacer' }),
          loggedIn && active
            ? h('span', { className: 'dsh-push-inline' },
              h(Avatar, { url: active.avatarUrl, login: active.login, size: 20 }),
              h('span', { className: 'dsh-push-repo-meta' }, active.login))
            : h('span', { className: 'dsh-push-pill dsh-push-pill--idle' }, t('repoNoLogin')),
          loggedIn
            ? h('select', {
              className: 'dsh-push-select',
              value: activeId || '',
              'aria-label': t('repoSwitchLabel'),
              onChange: (e) => activate(e.target.value),
            }, accounts.map((account) => h('option', { key: account.id, value: account.id }, account.login)))
            : null),

        h('div', { className: 'dsh-push-page-toolbar' },
          h('div', { className: 'dsh-push-search' },
            h(Icon, { name: 'search', size: 13 }),
            h('input', {
              type: 'text',
              value: query,
              placeholder: t('pageSearchPlaceholder'),
              onChange: (e) => setQuery(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') runSearch(); },
            })),
          h('div', { className: 'dsh-push-seg' },
            h('button', {
              type: 'button',
              className: onlyPrivate ? '' : 'dsh-push-seg-on',
              onClick: () => setOnlyPrivate(false),
            }, t('filterAll')),
            h('button', {
              type: 'button',
              className: onlyPrivate ? 'dsh-push-seg-on' : '',
              onClick: () => setOnlyPrivate(true),
            }, t('filterPrivate'))),
          h(Btn, { onClick: () => { loadState(); loadRepos(1, search); } }, t('refresh'))),

        h('div', { className: 'dsh-push-inline', style: { padding: '0 0 8px' } },
          h(ViewSwitch, {
            mode: viewMode,
            size: cardSize,
            onMode: (next) => { setViewMode(next); writeViewPref('page', next); },
            onSize: (next) => { setCardSize(next); writeViewPref('page.size', next); },
          })),

        h('div', { className: 'dsh-push-page-body' },
          !loggedIn
            ? h('div', { className: 'dsh-push-empty' },
              h(GithubMark, { size: 28 }),
              h('div', { style: { marginTop: '8px' } }, t('repoNoAccount')))
            : loading && repos.length === 0
              ? h('div', { className: 'dsh-push-empty' }, t('loading'))
              : error
                ? h('div', { className: 'dsh-push-empty' }, h('div', { className: 'dsh-push-error' }, error))
                : visibleRepos.length === 0
                  ? h('div', { className: 'dsh-push-empty' }, search ? t('repoEmpty') : t('repoNoRepos'))
                  : (viewMode === 'card'
                    ? h('div', {
                      key: 'page-cards',
                      className: 'dsh-push-repocards'
                        + (cardSize === 'large' ? ' dsh-push-repocards--large' : ''),
                    }, visibleRepos.map((repo) => h(RepoCard, {
                      key: repo.fullName,
                      repo,
                      size: cardSize,
                      languages: languageOf(repo),
                      onOpen: () => setManageRepo(repo),
                      onManage: () => setManageRepo(repo),
                    })))
                    : visibleRepos.map(renderRepo)),

          hasMore
            ? h('div', { style: { padding: '10px 0' } },
              h(Btn, { disabled: loading, onClick: () => loadRepos(page + 1, search) }, t('repoLoadMore')))
            : null),

        /* bottom action row: create / notices */
        h('div', { className: 'dsh-push-page-foot' },
          h('span', { className: 'dsh-push-page-title' }, t('repoNew')),
          h('input', {
            className: 'dsh-push-input',
            type: 'text',
            placeholder: t('repoName'),
            value: form.name,
            style: { width: '150px' },
            disabled: !loggedIn,
            onChange: (e) => setForm(Object.assign({}, form, { name: e.target.value })),
          }),
          h('label', { className: 'dsh-push-inline' },
            h(Switch, {
              checked: form.isPrivate,
              label: t('repoPrivate'),
              onChange: (next) => setForm(Object.assign({}, form, { isPrivate: next })),
            }),
            h('span', { className: 'dsh-push-row-hint' }, t('repoPrivate'))),
          h('input', {
            className: 'dsh-push-input',
            type: 'text',
            placeholder: t('repoDesc'),
            value: form.description,
            style: { width: '200px' },
            disabled: !loggedIn,
            onChange: (e) => setForm(Object.assign({}, form, { description: e.target.value })),
          }),
          h(Btn, { kind: 'primary', disabled: !loggedIn, onClick: createRepo }, t('repoCreate')),
          h('span', { className: 'dsh-push-page-spacer' }),
          notice ? h('span', { className: 'dsh-push-ok' }, notice) : null,
          error ? h('span', { className: 'dsh-push-error', title: error }, error) : null),

        /* management dialog — same component the settings page uses */
        h(RepoManageModal, {
          open: Boolean(manageRepo),
          repo: manageRepo,
          ctx,
          onClose: () => setManageRepo(null),
          onChanged: () => { loadRepos(1, search); },
          onDeleted: () => {
            setManageRepo(null);
            setNotice(t('manageClosed'));
            setExpanded('');
            setDetail(null);
            loadRepos(1, search);
          },
        }));
    }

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

/** The composite provider+model value used by the model select. */
function providerAndModel(value) {
  if (!value || !value.provider || !value.model) return '';
  return value.provider + '\u0000' + value.model;
}

/** The index of the selected effort, falling back to the model default. */
function effortIndex(efforts, current, model) {
  const wanted = current || (model && model.defaultEffort);
  const found = efforts.findIndex((effort) => effort.id === wanted);
  return found >= 0 ? found : 0;
}

/** The display name of the selected effort. */
function effortName(efforts, current, model) {
  const index = effortIndex(efforts, current, model);
  const effort = efforts[index];
  return effort ? (effort.name || effort.id) : '';
}

/** The effort display name for the confirmation row. */
function effortLabelFor(models, value) {
  const providers = (models && models.providers) || [];
  const provider = providers.find((p) => p.id === value.provider);
  const model = provider && (provider.models || []).find((m) => m.id === value.model);
  const efforts = (model && model.efforts) || [];
  if (efforts.length === 0) return '';
  return effortName(efforts, value.reasoningEffort, model);
}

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


function ReviewField(props) {
  return h('div', { className: 'dsh-push-rv-field' },
    h('span', { className: 'dsh-push-rv-field-label' }, props.label),
    h('div', { className: 'dsh-push-rv-field-body' }, props.children));
}

/**
 * Model + reasoning-effort picker.
 *
 * Data comes from GET /review/models, which the Host enumerates through the
 * llm service, so this control always offers exactly what this host can run.
 * When the host has no model configuration the control says so and the review
 * falls back to its rule pass.
 */
function ModelPicker(props) {
  const models = props.models || { providers: [], default: null };
  const value = props.value || {};
  const providers = models.providers || [];

  const currentProvider = providers.find((p) => p.id === value.provider);
  const currentModel = currentProvider
    ? (currentProvider.models || []).find((m) => m.id === value.model)
    : null;
  const efforts = (currentModel && currentModel.efforts) || [];
  const showEffort = efforts.length > 0;

  if (providers.length === 0) {
    return h('span', { className: 'dsh-push-rv-muted' }, t('rvNoModels'));
  }

  return h('div', { className: 'dsh-push-rv-model' },
    h('select', {
      className: 'dsh-push-select dsh-push-rv-select',
      value: providerAndModel(value),
      onChange: (event) => {
        const parts = String(event.target.value).split('\u0000');
        const provider = providers.find((p) => p.id === parts[0]);
        const model = provider && (provider.models || []).find((m) => m.id === parts[1]);
        props.onChange({
          provider: parts[0],
          model: parts[1],
          reasoningEffort: (model && model.defaultEffort) || '',
        });
      },
    }, providers.flatMap((provider) => (provider.models || []).map((model) => h('option', {
      key: provider.id + '\u0000' + model.id,
      value: provider.id + '\u0000' + model.id,
    }, (provider.name || provider.id) + ' / ' + (model.name || model.id))))),
    showEffort
      ? (efforts.length >= 3
        // A slider reads better than a short ordered list of efforts, which is
        // exactly what a reasoning scale is.
        ? h('div', { className: 'dsh-push-rv-effort' },
          h('input', {
            className: 'dsh-push-rv-slider',
            type: 'range',
            min: 0,
            max: efforts.length - 1,
            step: 1,
            value: String(effortIndex(efforts, value.reasoningEffort, currentModel)),
            onChange: (event) => {
              const effort = efforts[Number(event.target.value)];
              if (effort) props.onChange({ ...value, reasoningEffort: effort.id });
            },
          }),
          h('span', { className: 'dsh-push-rv-effort-label' },
            effortName(efforts, value.reasoningEffort, currentModel)))
        : h('select', {
          className: 'dsh-push-select dsh-push-rv-select',
          value: value.reasoningEffort || '',
          onChange: (event) => props.onChange({ ...value, reasoningEffort: event.target.value }),
        }, efforts.map((effort) => h('option', {
          key: effort.id,
          value: effort.id,
        }, effort.name || effort.id))))
      : null);
}

/**
 * The two-step review flow.
 *
 * Step 1 configures (presets, model, custom prompt); step 2 confirms and runs.
 * They are separate screens rather than one long form because the confirmation
 * is the user's last chance to see WHICH model will read their code and WHICH
 * files it will see.
 */
function ReviewDialog(props) {
  const ctx = props.ctx;
  const [step, setStep] = useState('configure');
  const [presets, setPresets] = useState({ builtin: [], custom: [], categories: [] });
  const [models, setModels] = useState({ providers: [], default: null });
  const [picked, setPicked] = useState({});
  const [customPrompt, setCustomPrompt] = useState('');
  const [modelValue, setModelValue] = useState({ provider: '', model: '', reasoningEffort: '' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [stagedOnly, setStagedOnly] = useState(false);
  const [maxFiles, setMaxFiles] = useState(60);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveTitle, setSaveTitle] = useState('');
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [filesOpen, setFilesOpen] = useState(false);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; };
  }, []);

  // Load the catalog once per open. A failure here is not fatal: the custom
  // prompt alone is still a valid review.
  useEffect(() => {
    if (!props.open) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const data = await api(ctx, API + '/review/presets');
        if (cancelled || !aliveRef.current) return;
        setPresets({
          builtin: (data && data.builtin) || [],
          custom: (data && data.custom) || [],
          categories: (data && data.categories) || [],
        });
      } catch (err) {
        if (!cancelled && aliveRef.current) setError(err.message);
      }
      try {
        const data = await api(ctx, API + '/review/models');
        if (cancelled || !aliveRef.current) return;
        const list = data || { providers: [], default: null };
        setModels(list);
        const def = list.default;
        const provider = def ? def.provider : '';
        const model = def ? def.model : '';
        let effort = '';
        const group = (list.providers || []).find((p) => p.id === provider);
        const entry = group && (group.models || []).find((m) => m.id === model);
        if (entry && entry.defaultEffort) effort = entry.defaultEffort;
        setModelValue({ provider, model, reasoningEffort: effort });
      } catch {
        // The picker renders its own "no model" state.
      }
    })();
    return () => { cancelled = true; };
  }, [props.open, ctx]);

  // An agent-initiated request arrives with a path and proposed items; seed
  // the form from it so confirming is a single click. Declared BEFORE the
  // catalog load so `picked` is ready by the time the cards render.
  useEffect(() => {
    if (!props.open) return;
    const pending = props.pending;
    if (!pending) return;
    const next = {};
    for (const id of (pending.presetIds || [])) next[id] = true;
    setPicked(next);
    if (typeof pending.customPrompt === 'string') setCustomPrompt(pending.customPrompt);
    // A request always starts at the configuration step: the user must see
    // and confirm the choices.
    setStep('configure');
    setResult(null);
  }, [props.open, props.pending]);

  useEffect(() => {
    if (!notice) return undefined;
    const id = setTimeout(() => { if (aliveRef.current) setNotice(''); }, 3000);
    return () => clearTimeout(id);
  }, [notice]);

  const allPresets = [...presets.builtin, ...presets.custom];
  const selectedIds = allPresets.filter((preset) => picked[preset.id]).map((preset) => preset.id);
  const hasSelection = selectedIds.length > 0 || customPrompt.trim() !== '';

  const togglePreset = (id) => {
    setPicked((previous) => ({ ...previous, [id]: !previous[id] }));
  };

  const savePreset = async () => {
    const title = saveTitle.trim();
    const prompt = customPrompt.trim();
    if (title === '' || prompt === '') return;
    try {
      const data = await api(ctx, API + '/review/presets', {
        method: 'POST',
        body: { title, prompt, category: 'custom' },
      });
      if (!aliveRef.current) return;
      setSaveOpen(false);
      setSaveTitle('');
      setNotice(t('rvPresetSaved'));
      const preset = data && data.preset;
      if (preset) {
        setPresets((previous) => ({ ...previous, custom: [...previous.custom, preset] }));
        setPicked((previous) => ({ ...previous, [preset.id]: true }));
      }
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    }
  };

  const deletePreset = async (id) => {
    try {
      await api(ctx, API + '/review/presets/delete', { method: 'POST', body: { id } });
      if (!aliveRef.current) return;
      setPresets((previous) => ({
        ...previous,
        custom: previous.custom.filter((preset) => preset.id !== id),
      }));
    } catch (err) {
      if (aliveRef.current) setError(err.message);
    }
  };

  const run = async () => {
    setRunning(true);
    setError('');
    setResult(null);
    setStep('running');
    try {
      /* 与 npm 的发布前审查共用同一套后端：/review/project 一次覆盖
     * git 改动与包内容，避免两份审查逻辑各自演化。GitHub 面板只要
     * git 那部分，所以关掉 includePack。 */
    const data = await api(ctx, API + '/review/project', {
        method: 'POST',
        body: {
          path: props.path,
          presetIds: selectedIds,
          customPrompt: customPrompt.trim(),
          provider: modelValue.provider,
          model: modelValue.model,
          reasoningEffort: modelValue.reasoningEffort || undefined,
          includeGit: true,
          // GitHub 面板只关心即将提交的改动，不重复审 npm 包内容。
          includePack: false,
          maxFiles,
        },
      });
      if (!aliveRef.current) return;
      setResult(data);
      setStep('result');
      if (props.onReviewed) props.onReviewed(data);
    } catch (err) {
      if (!aliveRef.current) return;
      setError(err.message);
      setStep('confirm');
    } finally {
      if (aliveRef.current) setRunning(false);
    }
  };

  /**
   * The files the confirmation screen advertises.
   *
   * The authoritative list only exists after the Host collects the diff, so
   * this is the caller's best estimate from the status it already has; the
   * wording says so for exactly that reason.
   */
  const estimatedFiles = (props.status && Array.isArray(props.status.files)
    ? props.status.files.filter((file) => (stagedOnly ? file.staged : true))
    : []);

  /* ---------------- screen 1: configure ---------------- */
  const configureBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('rvTitle')),
      // A dialog that opened by itself must say why. Computed inline on
      // purpose: a component-local flag was once declared in ANOTHER
      // component by mistake, and the resulting ReferenceError stopped the
      // whole sidebar from opening.
      (props.pending && props.pending.source === 'agent')
        ? h('span', { className: 'dsh-push-rv-agenttag', title: t('rvAgentAskedHint') },
          t('rvAgentAsked'))
        : null,
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn' + (settingsOpen ? ' is-on' : ''),
        title: t('rvSettings'),
        'aria-label': t('rvSettings'),
        onClick: () => setSettingsOpen((v) => !v),
      }, h(Icon, { name: 'gear', size: 14 })),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-sub', key: 'model' },
      h('span', { className: 'dsh-push-rv-sub-label' }, t('rvModel')),
      h(ModelPicker, { models, value: modelValue, onChange: setModelValue })),

    settingsOpen
      ? h('div', { className: 'dsh-push-rv-settings', key: 'settings' },
        h(ReviewField, { label: t('rvStagedOnly') },
          h(Switch, { checked: stagedOnly, label: t('rvStagedOnly'), onChange: setStagedOnly })),
        h(ReviewField, { label: t('rvMaxFiles') },
          h('input', {
            className: 'dsh-push-input dsh-push-rv-number',
            type: 'number',
            min: 1,
            max: 500,
            value: String(maxFiles),
            onChange: (event) => {
              const next = Number(event.target.value);
              setMaxFiles(Number.isFinite(next) && next > 0 ? Math.trunc(next) : 60);
            },
          })))
      : null,

    h('div', { className: 'dsh-push-rv-divider', key: 'd1' }),

    // The ONLY scrolling region: presets can be numerous, so everything else
    // stays put and the footer is always reachable.
    h('div', { className: 'dsh-push-rv-scroll', key: 'presets' },
      presets.categories.map((category) => {
        const inCategory = allPresets.filter((preset) => preset.category === category.id);
        if (inCategory.length === 0) return null;
        return h('div', { className: 'dsh-push-rv-group', key: category.id },
          h('div', { className: 'dsh-push-rv-group-head' }, category.label),
          h('div', { className: 'dsh-push-rv-cards' }, inCategory.map((preset) => {
            const on = Boolean(picked[preset.id]);
            return h('button', {
              key: preset.id,
              type: 'button',
              className: 'dsh-push-rv-card' + (on ? ' is-on' : ''),
              'aria-pressed': on ? 'true' : 'false',
              onClick: () => togglePreset(preset.id),
            },
              h('span', { className: 'dsh-push-rv-card-check' },
                on ? h(Icon, { name: 'check', size: 11 }) : null),
              h('span', { className: 'dsh-push-rv-card-main' },
                h('span', { className: 'dsh-push-rv-card-title' }, preset.title),
                h('span', { className: 'dsh-push-rv-card-desc' }, preset.description)),
              preset.builtin
                ? null
                : h('span', {
                  className: 'dsh-push-rv-card-del',
                  role: 'button',
                  tabIndex: 0,
                  title: t('rvDeletePreset'),
                  onClick: (event) => {
                    event.stopPropagation();
                    deletePreset(preset.id);
                  },
                }, h(Icon, { name: 'close', size: 10 })));
          })));
      })),

    h('div', { className: 'dsh-push-rv-divider', key: 'd2' }),

    h('div', { className: 'dsh-push-rv-custom', key: 'custom' },
      h('div', { className: 'dsh-push-rv-custom-head' },
        h('span', null, t('rvCustomPrompt')),
        saveOpen
          ? h('div', { className: 'dsh-push-rv-inline' },
            h('input', {
              className: 'dsh-push-input dsh-push-rv-number',
              type: 'text',
              placeholder: t('rvSavePresetTitle'),
              value: saveTitle,
              onChange: (event) => setSaveTitle(event.target.value),
              onKeyDown: (event) => { if (event.key === 'Enter') savePreset(); },
            }),
            h(Btn, { kind: 'primary', mini: true, onClick: savePreset }, t('rvSave')),
            h(Btn, { mini: true, onClick: () => setSaveOpen(false) }, t('rvCancel')))
          : h(Btn, {
            mini: true,
            disabled: customPrompt.trim() === '',
            onClick: () => setSaveOpen(true),
          }, t('rvSavePreset'))),
      h('textarea', {
        className: 'dsh-push-rv-textarea',
        placeholder: t('rvCustomPlaceholder'),
        value: customPrompt,
        onChange: (event) => setCustomPrompt(event.target.value),
      })),

    error ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'err' }, error) : null,
    notice ? h('div', { className: 'dsh-push-ok dsh-push-rv-error', key: 'notice' }, notice) : null,
  ];

  const configureFooter = [
    h('span', { className: 'dsh-push-rv-muted', key: 'count' },
      selectedIds.length > 0
        ? t('rvSelected', { n: selectedIds.length })
        : t('rvSelectionEmpty')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    h(Btn, { key: 'cancel', onClick: props.onClose }, t('rvCancel')),
    h(Btn, {
      key: 'next',
      kind: 'primary',
      disabled: !hasSelection,
      onClick: () => { setStep('confirm'); setResult(null); },
    }, t('rvNext')),
  ];

  /* ---------------- screen 2: confirm ---------------- */
  const confirmBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('rvConfirmTitle')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-confirm', key: 'body' },
      h(ReviewField, { label: t('rvConfirmModel') },
        h(ModelPicker, { models, value: modelValue, onChange: setModelValue })),

      h(ReviewField, { label: t('rvConfirmEffort') },
        h('span', { className: 'dsh-push-rv-muted' },
          effortLabelFor(models, modelValue) || t('rvEffortDefault'))),

      h('div', { className: 'dsh-push-rv-files' },
        h('button', {
          type: 'button',
          className: 'dsh-push-rv-files-head',
          onClick: () => setFilesOpen((v) => !v),
        },
          h(Icon, { name: 'chevron', size: 11 }),
          h('span', null, t('rvConfirmFiles', { n: estimatedFiles.length })),
          h('span', { className: 'dsh-push-rv-muted' }, ' (' + t('rvConfirmFilesHint') + ')')),
        filesOpen
          ? h('div', { className: 'dsh-push-rv-filelist' },
            estimatedFiles.length === 0
              ? h('div', { className: 'dsh-push-rv-muted' }, t('rvNoFindings'))
              : estimatedFiles.map((file) => h('div', {
                key: file.path,
                className: 'dsh-push-rv-filerow',
              },
                h('span', { className: 'dsh-push-rv-filename' }, file.path),
                h('span', { className: 'dsh-push-rv-muted' },
                  ' +' + (file.additions || 0) + ' -' + (file.deletions || 0)))))
          : null),

      h(ReviewField, { label: t('rvConfirmFeatures') },
        h('div', { className: 'dsh-push-rv-chips' },
          selectedIds.length === 0 && customPrompt.trim() === ''
            ? h('span', { className: 'dsh-push-rv-muted' }, t('rvSelectionEmpty'))
            : [
              ...allPresets
                .filter((preset) => picked[preset.id])
                .map((preset) => h('span', {
                  key: preset.id,
                  className: 'dsh-push-pill',
                }, preset.title)),
              customPrompt.trim() === ''
                ? null
                : h('span', { key: 'custom', className: 'dsh-push-pill dsh-push-pill--active' },
                  t('rvConfirmCustomChip')),
            ]))),

    error ? h('div', { className: 'dsh-push-error dsh-push-rv-error', key: 'err' }, error) : null,
  ];

  const confirmFooter = [
    h(Btn, { key: 'back', onClick: () => setStep('configure') }, t('rvBack')),
    h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
    running
      ? h('span', { className: 'dsh-push-rv-muted', key: 'running' },
        t('rvRunningWith', { model: modelValue.model || t('rvNoModels') }))
      : h(Btn, { key: 'start', kind: 'primary', onClick: run }, t('rvStart')),
  ];

  /* ---------------- screen 3: result ---------------- */
  const findings = (result && result.findings) || [];
  const resultBody = [
    h('div', { className: 'dsh-push-rv-head', key: 'head' },
      h('span', { className: 'dsh-push-rv-title' }, t('rvResult')),
      h('span', { className: 'dsh-push-rv-spacer' }),
      h('button', {
        type: 'button',
        className: 'dsh-push-iconbtn',
        title: t('rvClose'),
        'aria-label': t('rvClose'),
        onClick: props.onClose,
      }, h(Icon, { name: 'close', size: 13 }))),

    h('div', { className: 'dsh-push-rv-result', key: 'body' },
      h('p', { className: 'dsh-push-rv-summary' }, (result && result.summary) || ''),
      result && result.degraded
        ? h('div', { className: 'dsh-push-rv-muted' }, t('rvDegraded'))
        : null,
      result && result.truncated
        ? h('div', { className: 'dsh-push-rv-muted' }, t('rvTruncated'))
        : null,
      findings.length === 0
        ? h('div', { className: 'dsh-push-rv-empty' }, t('rvNoFindings'))
        : h('div', { className: 'dsh-push-rv-findings' }, findings.map((finding, index) => h('div', {
          key: index,
          className: 'dsh-push-rv-finding ' + (SEVERITY_TONE[finding.severity] || ''),
        },
          h('div', { className: 'dsh-push-rv-finding-head' },
            h('span', { className: 'dsh-push-rv-sev' },
              t(SEVERITY_LABEL[finding.severity] || 'rvSeverityInfo')),
            h('span', { className: 'dsh-push-rv-finding-title' }, finding.title),
            finding.file
              ? h('span', { className: 'dsh-push-rv-muted dsh-push-rv-loc' },
                finding.file + (finding.line ? ':' + finding.line : ''))
              : null),
          finding.detail ? h('div', { className: 'dsh-push-rv-finding-detail' }, finding.detail) : null,
          finding.suggestion
            ? h('div', { className: 'dsh-push-rv-finding-sug' }, finding.suggestion)
            : null)))),
  ];

  return h(Modal, {
    open: props.open,
    onClose: props.onClose,
    // The dialogs render their own header (title + gear + close), so the shell's
    // title bar is suppressed.
    bare: true,
    wide: true,
    footer: step === 'configure'
      ? configureFooter
      : step === 'result'
        ? [
          h(Btn, { key: 'again', onClick: () => { setStep('confirm'); setResult(null); } }, t('rvRerun')),
          h('span', { className: 'dsh-push-rv-spacer', key: 'spacer' }),
          h(Btn, { key: 'done', kind: 'primary', onClick: props.onClose }, t('rvDone')),
        ]
        : confirmFooter,
  }, step === 'configure' ? configureBody : (step === 'result' ? resultBody : confirmBody));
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
           the user is about to leave the machine. */
        h('div', { className: 'dsh-push-inline' },
          h(Btn, {
            disabled: props.busy,
            title: props.reviewBlocked ? t('rvBlockedBadge') : undefined,
            onClick: () => { if (props.onReview) props.onReview(); },
          }, h(Icon, { name: 'check', size: 12 }), t('rvAgentReview')),
          props.reviewBlocked
            ? h('span', { className: 'dsh-push-rv-badge' }, t('rvBlockedBadge'))
            : null),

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
         path and the button path end in the same place. */
      useEffect(() => {
        if (!cwd) return undefined;
        let live = true;
        const check = async () => {
          try {
            const data = await api(ctx, API + '/review/pending?path=' + encodeURIComponent(cwd));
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

      /* The review dialog is rendered ONCE, before any early return, so it is
         available whether or not the directory is a repository. It portals
         itself over the page, so it must not live inside a scroll child. */
      const reviewDialog = h(ReviewDialog, {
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
            api(ctx, API + '/review/pending/clear', { method: 'POST', body: { id: pending.id } })
              .catch(() => {});
          }
        },
        onReviewed: (result) => setReviewResult(result),
      });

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
            // The review button lives inside PushForm (next to 推送); this
            // handler is what makes clicking it open the dialog.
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
