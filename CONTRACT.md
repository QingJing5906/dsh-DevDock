# dsh-push 内部契约（Host ⇄ Client）

本文件是 Host 与 Client 两半共享的唯一契约。任何一方改动都必须先改这里。

## 0. 通用约定

- HTTP 前缀：`/api/push`
- 所有响应为 JSON，统一信封：
  - 成功：`{ "ok": true, "data": <payload> }`
  - 失败：`{ "ok": false, "error": { "code": "<CODE>", "message": "<人类可读中文>" , "status"?: <github http status> } }`
- 非 GET 请求必须带请求头 `x-dsh-plugin: push`（CSRF 约定），缺失返回 403 `FORBIDDEN`。
- 客户端只通过 `fetch` 调这些路由，`credentials: 'same-origin'`，不要另起 RPC。
- 所有时间戳为 ISO 8601 字符串；所有 id 为字符串。
- 错误码常量（Host 与 Client 都要用）：`FORBIDDEN`、`BAD_REQUEST`、`NOT_FOUND`、`NO_ACCOUNT`、`UNAUTHORIZED`(token 失效)、`RATE_LIMITED`、`NETWORK`、`GIT_MISSING`、`GIT_FAILED`、`NOT_A_REPO`、`CONFLICT`、`INTERNAL`。

## 1. 账号（多账号登录/切换）

账号对象 `Account`：
```ts
{
  id: string,            // 本地稳定 id（login 的小写）
  login: string,
  name: string | null,
  avatarUrl: string | null,
  htmlUrl: string | null,
  tokenKind: 'pat' | 'oauth',   // 录入方式
  scopes: string[],             // 来自 x-oauth-scopes 响应头（无则 []）
  addedAt: string,
  lastUsedAt: string | null
}
```

`GET /state` →
```ts
{
  accounts: Account[],
  activeAccountId: string | null,
  settings: {
    oauthClientId: string,     // 空串表示未配置设备码登录
    defaultRemote: string,     // 默认 'origin'
    showPrivate: boolean,
    gitPath: string            // 空串表示用 PATH 里的 git
  },
  gitAvailable: boolean,
  gitVersion: string | null
}
```

- `POST /accounts/token` body `{ token: string, label?: string }` → `{ accounts, activeAccountId }`
  - Host 用该 token 调 `GET /user` 校验；失败返回 `UNAUTHORIZED`。
  - 同一 login 再次提交 = 覆盖 token（不新建）。
- `POST /accounts/device/start` body `{}` →
  `{ verificationUri: string, userCode: string, deviceCode: string, expiresIn: number, interval: number }`
  - 未配置 `oauthClientId` 时返回 `BAD_REQUEST`。
- `POST /accounts/device/poll` body `{ deviceCode: string }` →
  `{ status: 'pending' | 'slow_down' | 'done', accounts?, activeAccountId? }`
- `POST /accounts/activate` body `{ accountId: string }` → `{ activeAccountId }`
- `POST /accounts/remove` body `{ accountId: string }` → `{ accounts, activeAccountId }`
- `POST /settings` body `Partial<settings>` → `{ settings }`

## 2. 仓库（远端）

远端仓库对象 `RemoteRepo`：
```ts
{
  id: string, owner: string, name: string, fullName: string,
  private: boolean, fork: boolean, archived: boolean,
  defaultBranch: string, description: string | null,
  updatedAt: string, pushedAt: string | null,
  htmlUrl: string, cloneUrl: string, sshUrl: string,
  permissions: { admin: boolean, push: boolean, pull: boolean } | null,
  language: string | null, stars: number, openIssues: number,
  ownerAvatar: string | null
}
```

- `GET /repos?page=1&q=&affiliation=owner,collaborator,organization_member&sort=updated` →
  `{ items: RemoteRepo[], page: number, hasMore: boolean, total?: number }`
  - `q` 非空时走 `GET /search/repositories?q=<q>`（`user:<login>` 前缀 + 关键词），结果同样映射为 `RemoteRepo`。
- `GET /repos/detail?owner=&name=` → `{ repo: RemoteRepo, branches: Branch[] }`
  其中 `Branch = { name: string, sha: string, protected: boolean }`
- `POST /repos/create` body `{ name, private=true, description='', autoInit=false }` → `{ repo: RemoteRepo }`
- `POST /repos/delete` body `{ owner, name }` → `{ deleted: true }`（需 `delete_repo` scope，否则 `UNAUTHORIZED` 并给中文提示）
- `GET /releases?owner=&repo=` → `{ items: Release[] }`
- `POST /releases` body `{ owner, repo, tagName, name?, body?, target?, draft=false, prerelease=false }` → `{ release: Release }`

`Release = { id: string, tagName: string, name: string | null, draft: boolean, prerelease: boolean, createdAt: string, htmlUrl: string }`

只读的账号活动（`login` 省略时用当前账号）：

- `GET /contributions?login=&days=365` → 贡献日历（走 GraphQL `contributionsCollection`）
```ts
{
  total: number, days: { date: 'YYYY-MM-DD', count: number, weekday: 0-6 }[],  // 按 date 升序，Client 直接画格子
  weeks: number, restricted: number, login: string, from: string, to: string
}
```
  - 令牌缺 `read:user` 时**不报错**，返回 `{ unavailable: true, reason: 'SCOPE', message: '贡献图需要令牌具备 read:user 权限；当前令牌没有该权限。' }` 且 `ok:true`，面板渲染行内提示即可。真正的网络失败仍是 `NETWORK`。
- `GET /notifications?all=false&limit=30` → `{ items: Notification[], unreadCount: number }`（`unreadCount` 为当前页未读数）
```ts
Notification = {
  id: string, title: string, type: string,   // 'Issue' | 'PullRequest' | 'Release' | 'Discussion' | 'Commit' | ...
  repo: string,                              // 'owner/name'
  reason: string,                            // 'review_requested' | 'mention' | 'subscribed' | ...
  unread: boolean, updatedAt: string,
  url: string                                // 网页地址，由 subject.url 的 API 地址换算
}
```
  - `url` 换算：`pulls/{n}`→`/pull/{n}`、`issues/{n}`→`/issues/{n}`、`commits/{sha}`→`/commit/{sha}`、`discussions/{n}`→`/discussions/{n}`、`releases/{n}`→`/releases`，其它一律 `https://github.com/{repo}`。
- `POST /notifications/read` body `{ id }` → `{ read: true }`（`PATCH /notifications/threads/{id}`；205 无响应体也算成功）

## 3. 本地仓库（Git）

- `GET /local/status?path=<绝对路径>` →
```ts
{
  isRepo: boolean,
  root: string | null,             // rev-parse --show-toplevel
  gitDir: string | null,
  branch: string | null,           // 分离 HEAD 时为 null
  detachedHead: boolean,
  upstream: string | null,         // 如 'origin/main'
  ahead: number, behind: number,
  remotes: { name: string, url: string }[],
  githubRemote: { name: string, owner: string, repo: string, url: string } | null,
  head: { sha: string, shortSha: string, subject: string, author: string, date: string } | null,
  dirty: { changed: number, staged: number, untracked: number, conflicted: number },
  files: { path: string, index: string, worktree: string, staged: boolean, untracked: boolean, conflicted: boolean }[],
  tags: string[],
  branches: string[],
  stashes: { index: number, message: string }[]
}
```
- `GET /local/log?path=&limit=60&ref=` →
  `{ commits: Commit[], hasMore: boolean }`
```ts
Commit = {
  sha: string, shortSha: string, parents: string[], author: string, authorEmail: string,
  date: string, subject: string, refs: string[],   // 装饰引用，如 ['HEAD -> main','origin/main','tag: v1']
  lane: number                                     // Host 计算好的图列（0..N），Client 直接画
}
```
- `GET /local/diff?path=&file=&staged=true|false` → `{ file: string, patch: string }`（`git diff` 原文，可能很长；Host 截断到 200_000 字符并给 `truncated: true`）
- `GET /local/commit?path=&sha=` → `{ sha, subject, body, author, date, files: { path, additions, deletions }[] , patch: string }`
- `GET /local/remotes?path=` → `{ remotes }`

写操作（全部 POST，body 都带 `path`）：

| 路由 | body | 说明 |
|---|---|---|
| `/local/init` | `{ path, name?, owner?, private?, remoteName='origin', createRemote=false }` | `git init` + 可选在 GitHub 建仓 + `remote add` + 首次 `git add -A`（不自动提交） |
| `/local/remote` | `{ path, name='origin', url }` | 增改远端；url 为 GitHub 时顺便解析 owner/repo |
| `/local/fetch` | `{ path, remote='origin', prune=false }` | |
| `/local/pull` | `{ path, remote='origin', branch?, rebase=false }` | |
| `/local/push` | `{ path, remote='origin', branch?, force=false, setUpstream=true, tags=false }` | 一键推送 |
| `/local/commit` | `{ path, message, all=true, files?: string[] }` | `all` 时 `git add -A` 后提交 |
| `/local/checkout` | `{ path, ref, create=false }` | ref 可为分支/sha/tag |
| `/local/branch` | `{ path, name, from?, checkout=true }` | 新建分支 |
| `/local/branch/delete` | `{ path, name, force=false }` | |
| `/local/merge` | `{ path, ref }` | |
| `/local/reset` | `{ path, ref='HEAD', mode='mixed' }` | 撤回：soft/mixed/hard |
| `/local/revert` | `{ path, sha }` | |
| `/local/revert-commit` | `{ path, sha }` | `git revert --no-edit <sha>` |
| `/local/tag` | `{ path, name, ref='HEAD', push=false, remote='origin' }` | |
| `/local/stash` | `{ path, message?, includeUntracked=true }` | |
| `/local/stash/pop` | `{ path, index=0 }` | |
| `/local/restore` | `{ path, files: string[], staged=false }` | 丢弃工作区改动 |
| `/local/discard-all` | `{ path }` | 危险操作，`git reset --hard` + 清 untracked |

所有写操作返回 `{ ok:true, data: { output: string } }`，`output` 为 git 的 stdout+stderr 合并（截断 20_000 字符）。失败返回 `GIT_FAILED` 并带原始输出。

## 3b. 推送目标（远端仓库选择 + 按分支记忆）

推送目标不再依赖全局 `defaultRemote`。分三层：

1. **远端（git remote）**：本地已有的 remote name，例如 `origin`、`fork`。
2. **目标 GitHub 仓库**：一个远端可以指向任意仓库；用户想推到「另一个 GitHub 仓库」时，本地可能还没有对应 remote。
3. **记忆**：`(仓库根, 分支)` → 上次成功推送的目标，下次默认选中。

- `GET /push/targets?path=` → 选择器用的候选集合
```ts
{
  remotes: { name: string, url: string, owner: string | null, repo: string | null }[],
  memory: { remote: string, owner: string, repo: string, ref: string, at: string } | null,  // 当前分支的记忆
  branch: string | null,
  repoRoot: string | null
}
```
  - `memory` 是**当前分支**上次成功推送的目标；没有则 `null`。

- `GET /push/remotes?q=&page=1` → 在已登录账号的 GitHub 仓库中检索（供「下拉选择」与「键入搜索」两种 UI）
```ts
{
  items: { fullName: string, owner: string, name: string, private: boolean,
           defaultBranch: string, cloneUrl: string, sshUrl: string, htmlUrl: string }[],
  page: number, hasMore: boolean
}
```
  - `q` 为空时按最近更新列出；非空时匹配 `owner/name` 与描述。

- `POST /local/push` **新增可选字段**：
```ts
{
  path, branch?, force?, setUpstream?, tags?,
  remote?: string,                            // 已有 remote 名（二选一）
  target?: { owner: string, repo: string },   // 直接指定 GitHub 仓库（二选一）
  remember?: boolean                          // 默认 true；成功后写入记忆
}
```
  - 传 `target` 且本地没有对应 remote 时，**不得污染用户 .git/config**：若已有 remote 指向同一仓库则复用；否则以远端 URL 形式推送（`git push <url> <ref>`），令牌沿用现有 `http.extraheader` 机制，绝不落盘。
  - 成功后按 `(repoRoot, branch)` 记录 `{ remote, owner, repo, ref, at }`；`branch` 省略时取当前分支。

- `GET /push/memory?path=` → `{ entries: { branch, remote, owner, repo, ref, at }[] }`（全部分支，调试用）

记忆持久化：状态文档新增 `pushMemory` 表，键 `<repoRoot>|<branch>`。路径需规范化（统一分隔符、盘符小写），避免同一仓库因写法不同丢记忆。

### `/local/push` 的版本来源

`POST /local/push` 的 body 除 `branch` / `force` / `remote` / `target` 外，还接受：

```ts
{
  source?: string   // 要推送的 ref：分支名、标签名或 40 位 sha
}
```

- 省略时等于 `branch`（推当前分支）
- 指定 sha 或标签时，Host 构造 `<source>:refs/heads/<branch>` 形式的 refspec，
  因此「推送某个指定版本」不会悄悄退化成推送当前分支
- 目标分支缺失时先返回 `BAD_REQUEST`，不会发起任何网络请求


## 3c. 仓库管理（弹窗所需的聚合能力）

`GET /repos/manage?owner=&name=` →
```ts
{
  repo: RemoteRepo,
  branches: { name: string, sha: string, protected: boolean }[],
  topics: string[],
  stats: { stars: number, forks: number, watchers: number, openIssues: number, openPRs: number,
           sizeKb: number, language: string | null, license: string | null,
           createdAt: string, updatedAt: string, pushedAt: string | null },
  releases: Release[],
  collaborators: { login: string, avatarUrl: string | null, role: string }[] | null,
  webhooks: { id: string, url: string, events: string[], active: boolean }[] | null,
  warnings: string[],
  can: { admin: boolean, push: boolean, delete: boolean }
}
```
  - 任一子项失败**不得**让整体失败：该字段返回 `null`，并在 `warnings` 写中文原因（如缺 `admin:repo_hook` 读不到 webhook）。

写操作（全部 POST，失败给中文原因）：

| 路由 | body | 说明 |
|---|---|---|
| `/repos/update` | `{ owner, name, description?, homepage?, private?, archived?, topics?, defaultBranch? }` | 改元信息 |
| `/repos/branch/rename` | `{ owner, name, from, to }` | 重命名分支 |
| `/repos/branch/delete` | `{ owner, name, branch }` | 删除远端分支 |
| `/repos/branch/protect` | `{ owner, name, branch, protected }` | 保护/取消保护（需 admin） |
| `/repos/release/delete` | `{ owner, name, id }` | 删除发布 |
| `/repos/release/update` | `{ owner, name, id, name?, body?, draft?, prerelease? }` | 编辑发布 |
| `/repos/collaborator/add` | `{ owner, name, user, permission }` | 添加协作者（需 admin） |
| `/repos/collaborator/remove` | `{ owner, name, user }` | 移除协作者 |
| `/repos/rename` | `{ owner, name, newName }` | 重命名仓库（危险，需 `confirm: true`） |
| `/repos/transfer` | `{ owner, name, newOwner }` | 转移仓库（危险，需 `confirm: true`） |

`/repos/rename`、`/repos/transfer` 与既有 `/repos/delete` 一律要求 `confirm: true`，否则返回 `CONFLICT` 并附中文说明。

## 3d. 审查（已迁到 dsh-devdock-review）

> **本节描述的审查功能已整体迁到独立插件 `dsh-devdock-review`。**
>
> 迁移的原因：同一套预设、模型选择与结果结构原本在 GitHub 与 npm 两个平台
> 里各写一遍，必然分叉；而 npm 那份更完善（它连 `npm pack` 会打进去哪些
> 文件都算了），GitHub 却用不上。
>
> **元包 `dsh-devdock` 现在不注册任何 `/review/*` 路由。**
>
> 唯一还留在元包里的审查相关能力是服务方法 `reviewModels()`——它是宿主
> `llm` 服务的投影，Cloudflare 的部署前审查在服务端直接调用它选模型，
> 不需要经过 HTTP。

**已迁走的路由**：

| 旧路径 | 新路径（在 `dsh-devdock-review` 里） |
|---|---|
| `/review/presets` | `/api/push/review/presets` |
| `/review/presets/delete` | `/api/push/review/presets/delete` |
| `/review/pending` | `/api/push/review/pending` |
| `/review/pending/clear` | `/api/push/review/pending/clear` |
| `/review/run`（git 改动） | `/api/push/review/run` |
| `/review/project`（整个项目） | `/api/push/review/project` |
| `/npm/review/run`（npm 包） | `/api/push/review/package` |

> 这些路径由审查插件自己注册，不在本包的 Host 上。要读它们的完整契约
> （请求体、响应字段、错误码），见 `dsh-devdock-review/README.md` 与
> `dsh-devdock-review/src/host/platform.js`。

**Agent 侧的变化**：`github_link` 工具不再有 review 动作。审查由
`devdock` 工具的 `review.review` 提供，那条路径同样**只登记待确认请求**，
不会自行执行——这是安全策略，不是 UI 便利。

**客户端侧的变化**：GitHub 与 npm 的审查入口不再自带对话框，而是通过内核
的能力总线（`window.__DEVDOCK_CAPABILITIES_v1__`）探测审查插件：

```js
const review = useCapability('review');        // 没装就是 null
review ? h(review.Dialog, { … })
       : h(FeatureMissing, { label, hint, packageName: 'dsh-devdock-review' });
```

没装时入口是**灰色且可读**的（说明缺什么、怎么装），不是隐藏也不是白屏。


## 3e. 仓库信息与发布附件

客户端用到的、与仓库展示和发布相关的能力。

### 语言构成

- `GET /repos/languages?owner=&name=`
  → `{ items: { name: string, bytes: number, percent: number }[], warning?: string }`
  - 按字节降序；`percent` 保留一位小数，由 Host 计算，客户端只渲染
  - 仓库不可见或无语言数据时返回 `{ items: [] }`，**不报错**（卡片只是不画条形图）

### 发布附件

- `POST /releases/asset` body：
```ts
{
  owner: string, name: string, releaseId: string,
  fileName: string,
  contentType?: string,
  base64: string        // 文件内容；上限 200 MB，超出返回 BAD_REQUEST
}
```
  → `{ asset: { id, name, size, downloadUrl } }`
  - 附件上传走 `uploads.github.com`（不是 `api.github.com`），URL 由 `API_BASE` 推导

- `POST /releases/asset/delete` body：`{ owner, name, assetId }` → `{ deleted: true }`
  - 404 也视为已删除（幂等）

### 修改发布

- `POST /repos/release/update` body：
```ts
{
  owner: string,
  name: string,         // 仓库名
  id: string,           // 发布 id
  releaseName?: string, // 发布标题（不要用 name，那是仓库名）
  body?: string,
  draft?: boolean,
  prerelease?: boolean
}
```

> `name` 专指仓库名。发布标题必须用 `releaseName`——早期两者共用 `name`，
> 对象字面量里重复的键让仓库名被标题覆盖，保存已有发布必然 404。


### 发布对象

`Release` 额外携带附件列表，供界面展示与删除：
```ts
assets: { id: string, name: string, size: number, downloadUrl: string }[]
```

### 仓库字段补充

`RemoteRepo` 除 `fork: boolean` 外还带计数 `forks: number`（列表与卡片展示用）。

### 推送记忆

- `POST /local/push/target/forget` body：`{ path, branch? }` → `{ forgotten: true }`
  - 清除该分支（或全部）的推送目标记忆

### 诊断

- `GET /diagnostics` → `{ toolsService, tool: { name, attempted, registered, visible, inSchemas, error } }`
  - 回答「智能体为什么看不到 `github_link`」。注册失败会被记录下来而不是只写日志。


## 4. Agent 工具（可选但要对齐）

Host 另注册一个工具 `github_link`，`action` 参数取值与上表一致（`status`、`log`、`push`、`pull`、`commit`、`repos`、`accounts`）。它调用同一份 Host 服务方法，不另写逻辑。

## 5. 客户端职责

- `settings.section`：`{ name:'settings.section', id:'push', order:22, label:()=>'GitHub' }`
  页面内容：
  1. 账号列表（头像、login、当前标记、切换、移除）+ 添加账号（PAT 输入 / 设备码流程）
  2. 连接设置（oauthClientId、gitPath、defaultRemote、showPrivate）
  3. 仓库列表（搜索、私有过滤、分页"加载更多"、点进详情看分支）
- `sidebar.panellist`：`{ name:'sidebar.panellist', id:'push', order:2, label:()=>'GitHub' }` + `main` key `push` 的整页：仓库浏览 + 新建仓库 + 删除。
- `ctx.betterSidebar?.registerTab(...)`：id `push`，标题「GitHub 链接」，单实例，组件按当前会话 `scope.cwd` 显示该工作区的本地版本状态、分支、ahead/behind、文件改动、Git 图（最近 60 条，带 lane 连线）、以及提交/推送/拉取/撤回/切分支/打标签/暂存等操作。**这是"工作区侧边栏入口"。**
- 所有可见文案中文；颜色只用 `--dsw-alias-*` 主题 token；不要渐变、不要 emoji 图标，用内联 SVG。

## 6. 文件归属（避免写冲突）

- `dsh-push/index.js`、`dsh-push/src/host/**` → host-dev
- `dsh-push/client.js`、`dsh-push/client.css` → client-dev
- `dsh-push/package.json`、`cordis.patch.yml`、`locale/**`、`icon.svg`、`README.md` → lead

### 动作清单

```text
status · log · push · pull · commit · repos · accounts
create_repo · release
```

- `push` / `release` 都接受 `owner` + `repo` 指定目标仓库，因此智能体无需预先配置远端
- **没有 `review` action 了**：审查迁到 `dsh-devdock-review` 的 `devdock` 工具（`review.review`），
- 工具结果必须是**无损 JSON**：findings 的缺失字段一律投影为 `null`，不能留 `undefined`
- schema 只能用宿主支持的子集（`type` / `oneOf` / `properties` / `required` /
  `additionalProperties` / `items` / `enum` / `const`）；`type: [...]` 与 `anyOf`
  会让整个注册失败，工具从此对模型不可见

## 6. Cloudflare（DevDock 套件第三平台）

复用 §0 的统一信封与 CSRF 约定，路由前缀仍是 `/api/push`。Cloudflare 侧
使用 API v4（`https://api.cloudflare.com/client/v4`），凭据只进请求头，
绝不进 URL / argv / 日志 / 响应。错误码复用 §0 词汇（`NO_ACCOUNT` /
`UNAUTHORIZED` / `NOT_FOUND` / `RATE_LIMITED` / `BAD_REQUEST` / `NETWORK` /
`INTERNAL`）；Cloudflare 的 `{success:false, errors:[{code,message}]}` 被翻译成
同一套错误，权限不足（9109 等）时给出缺哪个 Permission Group 的中文提示。

### 凭据形态

Cloudflare 有两代凭据格式，都必须支持：

| 类型 | 新格式（2026 起） | 旧格式 | 请求头 |
|---|---|---|---|
| Global API Key | `cfk_` + 40 字符 + checksum | 37–45 位小写十六进制 | `X-Auth-Email` + `X-Auth-Key` |
| 用户 API Token | `cfut_` + 40 + checksum | 40 位字母数字 | `Authorization: Bearer` |
| 账户 API Token | `cfat_` + 40 + checksum | 40 位字母数字 | `Authorization: Bearer` |

`globalKeyShape()` 做形态判定；把 API Token 填进 Global Key 位置、或反过来，
在发请求前就被拦下并提示切换登录方式。

### 账号

账号对象 `CloudflareAccount`：
```ts
{
  id: string,            // 本地稳定 id
  authKind: 'token' | 'global',
  login: string,         // 标签（Global Key 用邮箱）
  email: string,         // Global Key 的账户邮箱；Token 模式为空
  accountId: string,     // 选中的 Cloudflare account id（可空）
  accountName: string,
  addedAt: string,
  lastUsedAt: string | null
}
```

- `GET /cf/accounts` → `{ accounts: CloudflareAccount[], activeId: string | null }`
- `POST /cf/account` body `{ token, label? }` **或** `{ email, key, label? }` → 校验后存储（同一 login 覆盖）。
  - API Token 走 `GET /user/tokens/verify`；
  - Global Key 走 `GET /user`（同时取回账户邮箱）。
- `POST /cf/account/remove` body `{ id }` → `{ removed: true }`
- `POST /cf/account/active` body `{ id }` → `{ activeId }`
- `POST /cf/account/select` body `{ accountId, accountName? }` → 选 account
- `GET /cf/accounts/list` → `{ items: {id,name,createdOn}[], activeAccountId }`

### 概览


### Pages

`PagesProject = { name, subdomain, domains[], sourceType, repoOwner, repoName,
productionBranch, latestUrl, createdOn }`

- `GET /cf/projects` → `{ items: PagesProject[], accountId }`
- `POST /cf/projects/create` body `{ name, productionBranch? }` → `{ project }`
- `POST /cf/projects/delete` body `{ name, confirm }` — 危险操作，需 `confirm:true`（否则 `CONFLICT`）。

### Workers

`Worker = { id, name, modifiedOn, createdOn, usageModel }`

- `GET /cf/workers` → `{ items: Worker[], accountId }`
- `POST /cf/workers/delete` body `{ name, confirm }` — 危险操作，需 `confirm:true`
- `GET /cf/workers/subdomain?name=` → `{ name, url }`（workers.dev 子域）

### Zones

`Zone = { id, name, status }`

- `GET /cf/zones` → `{ items: Zone[], accountId }`

### 部署与审查

- `GET /cf/detect?path=` → `{ kind: { dir, type: 'pages'|'worker' } | null }`
  探测规则：有 `wrangler.toml/jsonc/json` → worker；有 `dist/build/out/
  .vercel/output/static/public` 下的 `index.html`（或根 `index.html`）→ pages。

- `POST /cf/deploy` body `{ path, kind?, project?, name?, branch?, environment? }`
  - `kind` 省略时自动探测。
  - Pages：`project` 必填；Direct Upload 上传产物目录，返回
    `{ kind:'pages', project, deployment:{id,url,environment}, dashUrl }`。
  - Worker：`name` 必填；module 上传，返回 `{ kind:'worker', name, url, dashUrl }`。
  - 文件由 Host 读入内存上传，不 shell、不 wrangler、不落盘凭据。

- `POST /cf/review` body `{ path, kind?, presetIds?, customPrompt?, provider?,
  model?, reasoningEffort? }` → 复用 review 引擎，审查「即将上传的文件」。
  规则扫描始终执行，额外把产物里的 `.env*` 判为 blocker；模型审查可选、
  降级到规则结果。返回 `scope:'cloudflare'` 的 findings。

### 文件筛选

固定跳过 `node_modules` / `.git` / `.cache` / `.wrangler` 目录，以及
`.env*`、`.DS_Store`、`Thumbs.db`、`*.map`、`*.log`。单文件上限 25 MiB，
单次部署上限 2000 文件 / 200 MiB 总量，超出给中文提示。

### 域名与 DNS

- `GET /cf/zones/detail?zoneId=` → `{ zone: ZoneDetail, accountId }`
  `ZoneDetail = { id, name, status, paused, type, plan, nameServers[], createdOn, modifiedOn, developmentMode, ssl }`
- `GET /cf/dns?zoneId=&type=&name=` → `{ items: DnsRecord[], total, types }`
  `DnsRecord = { id, type, name, content, proxied, ttl, priority, locked, createdOn, modifiedOn }`
- `POST /cf/dns/create` body `{ zoneId, type, name, content, ttl?, proxied?, priority? }` → `{ record }`
- `POST /cf/dns/update` body `{ zoneId, recordId, ...patch }` → `{ record }`
- `POST /cf/dns/delete` body `{ zoneId, recordId, confirm }` — 需 `confirm:true`（否则 `CONFLICT`）
- `POST /cf/zones/purge` body `{ zoneId }` → `{ purged: true }`
- `POST /cf/zones/development` body `{ zoneId, enabled }` → `{ developmentMode }`

### 部署历史与回滚

- `GET /cf/projects/deployments?name=` → `{ items: DeploymentDetail[], project }`
  `DeploymentDetail = { id, shortId, environment, url, isSkipped, createdOn, modifiedOn,
  branch, commitHash, commitMessage, stages: {name, status, startedOn, endedOn}[] }`
- `POST /cf/projects/rollback` body `{ name, deploymentId }` → `{ deployment }`
- `POST /cf/projects/deployments/delete` body `{ name, deploymentId, confirm }` — 需 `confirm:true`

### 环境变量

- `GET /cf/projects/env?name=` → `{ production: {key, type}[], preview: {key, type}[] }`
  值被 Cloudflare 隐藏，只回键名与类型。
- `POST /cf/projects/env` body `{ name, vars: Record<string, {value, type?}> }` → `{ saved }`

### Worker 路由与详情

- `GET /cf/routes` → `{ items: {id, pattern, script}[], accountId }`
- `POST /cf/routes/create` body `{ script, pattern, zoneId? }` → `{ route }`
- `POST /cf/routes/delete` body `{ routeId, confirm }` — 需 `confirm:true`

### Worker 项目初始化

- `POST /cf/worker/init` body `{ path, name? }` → `{ created: string[], skipped: string[], name }`
  在目录里生成 `wrangler.toml` 与 `src/index.js`；已存在的文件不覆盖，记入 `skipped`。

### 用量与仪表盘

- `GET /cf/usage` → `{ unavailable: false, workers: {requests, errors, subrequests},
  pagesFunctions: {requests, errors} }`，或 `{ unavailable: true, reason, message }`
  （缺 Analytics 权限时不报错，界面隐藏该块）。
- `GET /cf/dashboard` → `{ accountId, accountName, counts: {pages, workers, zones, routes},
  zones: {active, pending, items[]}, projects[], workers[], recentDeployments[], routes[],
  warnings[] }`

### Agent 工具 `cloudflare`

`action` ∈ `{ accounts, overview, projects, workers, zones, detect, deploy, review }`。
每个 action 委托给上述同一批 service 方法（one operation, two callers）。
删除类操作**不**暴露为 agent 动作，只走 UI 确认。

### 深度链接

复杂操作（DNS、防火墙、KV、Cron 等）不重做 UI，提供
`https://dash.cloudflare.com/{accountId}/<resource>` 精确链接。控制台有
`X-Frame-Options` 且要求登录态，本插件**不内嵌**网页端。

