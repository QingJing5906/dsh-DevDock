# DevDock 架构

> 本文是 DevDock 生态的**上位文档**：说明为什么这样分层、各包职责边界、平台插件如何接入内核。
> 具体开发细节见各包自己的 `README.md`。

---

## 这套分层要解决什么问题

早期 DevDock 是一个单体插件：GitHub、npm、Cloudflare 三个平台的 Host 服务、HTTP 路由、
界面组件、Agent 工具全部塞在 `src/host/index.js`（5000+ 行）与 `client.js`（13000+ 行）里。

单体结构在只有三个平台时还能维护，但有两个必然恶化的趋势：

1. **平台会继续增加**。每加一个平台，两个聚合文件再涨一两千行，任何改动都要在
   上万行里定位，上下文成本极高。
2. **用户不该被迫全量安装**。只想管 npm 的人不该被塞进 GitHub 与 Cloudflare 的全部代码。

所以拆成「一个内核 + N 个平台插件」。拆分的价值不只是文件变小，而是**边界变成契约**：
内核不认识任何具体平台，平台之间互不依赖。

---

## 包结构

```
github管理插件/                      ← 会话工作区
├── dsh-devdock-core/                ← 内核（必须安装）
├── dsh-devdock-github/              ← GitHub 平台插件
├── dsh-devdock-npm/                 ← npm 平台插件
├── dsh-devdock-cloudflare/          ← Cloudflare 平台插件
├── dsh-devdock-review/              ← 发布前审查插件（可选功能）
└── dsh-devdock/                     ← 元包（装它 = 全量安装）
```

| 包名 | 角色 | 单独安装的意义 |
|---|---|---|
| `dsh-devdock-core` | 内核：数据、UI 基础件、Agent 接口、插件通信、能力总线 | 只能打开空壳，提示未安装平台 |
| `dsh-devdock-github` | GitHub / Git 平台 | 装内核 + 它 = 只有 GitHub 能力 |
| `dsh-devdock-npm` | npm 平台 | 装内核 + 它 = 只有 npm 能力 |
| `dsh-devdock-cloudflare` | Cloudflare 平台 | 装内核 + 它 = 只有 Cloudflare 能力 |
| `dsh-devdock-review` | 发布前审查（git / npm / 整个项目） | 可独立用；GitHub 与 npm 的审查入口探测它 |
| `dsh-devdock` | 元包，只声明依赖 | 一次装全家桶（保持原有体验） |

> **命名规则**：`dsh-devdock` 是元包（用户默认装这个）；`dsh-devdock-core` 是内核；
> `dsh-devdock-<平台>` 是平台插件。审查是**可选功能插件**，同样遵循 `dsh-devdock-<名>`。
> 这条规则是硬约定——见 [CONTRIBUTING](./CONTRIBUTING.md)。

---

## 内核的边界（刻意做小）

内核**只**负责这四件事：

| 职责 | 具体内容 | 位置 |
|---|---|---|
| **数据** | 账号、设置、审查预设、推送记忆；原子写入与权限加固 | `dsh-devdock-core/src/host/store.js` |
| **UI 基础件** | `h` / `t` / `api` / `Icon` / `Btn` / `Modal` / 主题与密度 | `dsh-devdock-core/client.js` |
| **Agent 接口** | 一个统一的 `devdock` 工具，聚合各平台贡献的 action | `dsh-devdock-core/src/host/index.js` |
| **插件通信** | `registerPlatform()` 与平台上下文 | `dsh-devdock-core/src/contract.js` |

内核**不做**的事（全部归平台插件）：

- 不认识 GitHub / npm / Cloudflare 的任何 API、字段、错误码；
- 不包含任何平台的路由；
- 不硬编码任何平台的界面文案。

**这条边界带来的检验方法**：把三个平台插件全卸掉，内核仍然要能启动、设置页能打开、
`devdock` 工具能列出「未安装任何平台」。做不到就说明耦合漏进内核了。

---

## 平台插件如何接入

平台插件在 `apply` 里向内核注册一份**平台定义**。内核负责挂路由、聚合工具，
插件只提供业务方法。

```js
// dsh-devdock-cloudflare/index.js（简化）
export const inject = ['webServer', 'devdock'];   // 等内核就绪

export async function apply(ctx) {
  const core = ctx.get('devdock');
  const definition = mod.cloudflarePlatform(core.platformContext());
  ctx.effect(() => core.registerPlatform(definition), 'devdock: cloudflare');
}
```

平台定义由四部分组成：

```js
{
  id: 'cloudflare',       // 稳定标识
  label: 'Cloudflare',    // 界面显示名
  order: 30,              // 平台下拉里的排序
  host: { /* 业务方法 */ },
  routes: [{ path: '/projects', method: 'GET', run: async ({ query }) => … }],
  actions: [{ id: 'overview', description: '…', run: async () => … }],
}
```

### 路由：插件不需要自己管 HTTP 基础设施

内核统一处理信封（`{ok, data}` / `{ok:false, error}`）、CSRF 头、错误翻译与脱敏。
平台插件挂上 `/api/push/<平台id>/...`，方法签名是：

```js
run({ query, body, req, host, ctx })   // host = 自己提供的 host 对象，ctx = 平台上下文
```

### 工具：一个工具名，N 个平台动作

模型只需要记住 `devdock` 一个工具。它有两个必填参数：`platform` 与 `action`。
内核的 `toolSchema()` 会按**当前已安装的平台**动态生成描述，所以：

- 只装 npm → 描述里只有 `npm.*` 的 action；
- 三个都装 → 描述里列出全部；
- 卸载某平台 → 该平台的 action 自动从描述里消失。

**为什么不用静态 enum**：enum 在插件卸载后就会过期，模型会调用一个不存在的动作。
动态描述 + 执行时校验是唯一自洽的做法。

---

## 一次操作的三种调用者

同一份业务方法必须同时服务界面与模型：

```
                  ┌──────────────────┐
   界面点击 ──────▶│  平台 host 方法   │◀────── devdock 工具（模型）
                  └──────────────────┘
                           │
                           ▼
                  平台自己的 REST 客户端
                  （github.js / npm.js / cloudflare.js）
```

内核不拦截、不转发，只负责把 action 路由到平台方法。这让「界面能做但模型不能」
或反过来的情况在结构上不会发生。

---

## 安装与依赖关系

```
dsh-devdock（元包）
   └── dsh-devdock-github      ─┐
   └── dsh-devdock-npm          ├── 都依赖 dsh-devdock-core
   └── dsh-devdock-cloudflare  ─┘
```

平台插件用 `peerDependencies` 声明对内核的依赖，并在 `inject` 里写明 `devdock`：

- **依赖顺序由 cordis 保证**：内核没就绪时平台行保持 INACTIVE，装上内核后自动激活；
- **不会因为缺内核而崩溃**：只是安静地不工作，配合 `plugin_manager` 的失败状态可诊断。

---

## 目录约定

每个包遵循同一套布局：

```
dsh-devdock-<name>/
├── index.js              # 加载器入口（字节稳定 shim，见下）
├── client.js             # 浏览器半边（元包是产物，源码在 src/client/）
├── cordis.patch.yml      # bundle patch（一行）
├── package.json          # dsh.bundle / dsh.client / dsh.surfaces
├── src/host/             # Host 实现
│   ├── platform.js       # 平台定义（平台包）
│   └── <api>.js          # 各服务的 REST 客户端（零依赖）
├── src/client/           # 客户端片段（仅元包；不进产物）
├── scripts/              # 构建脚本（仅元包）
├── locale/{zh,en}.json   # 显示元数据
├── icon.svg              # 原创图标
├── tests/                # 行为测试
└── README.md             # 本包开发文档
```

### 客户端产物的两种写法

| 包 | 写法 | 原因 |
|---|---|---|
| `dsh-devdock`（元包） | `src/client/*.js` 片段 → `scripts/build-client.mjs` 拼成 `client.js` | 13000 行，必须能分工维护 |
| 平台包 | 直接写 `client.js` | 平台包本身就是切分单位，再拆没有收益 |

约束对两者一致：**交付物必须是单个自包含 IIFE**。宿主的模块表只按包名解析，
同包内不能 `require('./x.js')`。片段方案因此是「磁盘上拆、产物上不拆」。

### 客户端已经真的拆开了（Cloudflare 是第一个）

跨包共享是**已核实可用**的，不是设想。内核的 `client.js` 提供共享件与
面板注册表，平台包这样用：

```json
"dsh": { "client": { "external": ["dsh-devdock-core/client"] } }
```

```js
const core = require('dsh-devdock-core/client');
function apply(ctx) {
  core.registerMessages('zh', ZH);
  ctx.effect(() => core.registerPanel({ id: 'x', settings, sidebar, workspace }), 'x: panel');
}
```

宿主侧两段保证：组合期 `orderByModuleGraph` 把被依赖包排到消费者之前；
运行期 `require` 依次查平台种子表 → 已物化模块 → boot graph 行 → 已注册
factory。内核的 factory 已注册，所以平台拿到的必然是就绪导出。

| 包 | 客户端状态 |
|---|---|
| `dsh-devdock-core` | ✅ `client.js` 已生成（共享件 + 注册表 + 三个入口 + 能力总线） |
| `dsh-devdock-cloudflare` | ✅ `client.js` 已生成（三段界面 + 124 条文案） |
| `dsh-devdock-npm` | ✅ `client.js` 已生成（账号/包/发布三段界面，审查入口探测式） |
| `dsh-devdock-review` | ✅ `client.js` 已生成（三个审查对话框 + 三段面板 + 能力登记） |
| `dsh-devdock-github` | ✅ `client.js` 已生成（三段界面 + 351 条文案，57 路由 / 9 动作） |
| `dsh-devdock`（元包） | 仍自己带全部界面 — 迁移期并存，不影响用户 |

### 六个包的测试基线

| 包 | 断言 |
|---|---|
| `dsh-devdock`（元包） | 713 |
| `dsh-devdock-core` | 76 |
| `dsh-devdock-cloudflare` | 57 |
| `dsh-devdock-npm` | 156 |
| `dsh-devdock-review` | 261 |
| `dsh-devdock-github` | 309 |

迁移已完成，元包进入「保持现状、不再扩功能」状态。是否把它改造成纯依赖聚合包
（`dependencies` 里只放四个子包，自己不再带实现）是下一步的独立决策——那会
改变已发布包的安装语义，需要单独评估。

### 迁移等价性怎么验证

拆包最容易犯的错不是「编译不过」，而是「少搬一条路由」——后者表现为某个
按钮点了没反应，而所有单元测试仍然全绿。

所以 `dsh-devdock-github/tests/verify-parity.mjs` 直接读元包源码，逐条比对新
旧两边的路由表、host 方法、agent 动作。这个做法值得其它平台包照抄：它比对
的是**两份实现**，不是单份实现的自我一致性。



### `index.js` 必须是「字节稳定 shim」

`index.js` **不得随版本变化**。它唯一的职责是按内容哈希导入实现模块：

```js
const IMPL_URL = new URL('./src/host/index.js', import.meta.url);
// 按 sha256 缓存破坏导入，详见文件内注释
```

原因：同一进程里重装插件时，Node 的 ESM 缓存会让相同 URL 返回**旧模块对象**。
靠内容哈希换 URL 才能拿到新代码。改动这个文件本身需要重启进程。

---

## 三个必须遵守的约束

### 1. 身份三处一致

`package.json` 的 `name`、`cordis.patch.yml` 的行 `name`、`client.js` 里
`__ModuleLoader__.load({ id })` 的 `id` **必须完全相同**。
不一致会导致 Host 半边活着、界面全部消失（历史上踩过一次）。

### 2. 平台插件不得互相依赖

Cloudflare 插件不能 `import` GitHub 的任何东西。共享的需求一律上提到内核：

| 想共享的内容 | 正确做法 |
|---|---|
| 错误类型 | `dsh-devdock-core/src/host/errors.js` |
| 账号/设置存储 | `context.store` |
| 脱敏 | `context.redact` |
| LLM 探测 | `context.llm` / `context.reviewModels` |
| 扫描原语（凭据形态） | `context.scanSecrets` / `dsh-devdock-core/src/host/review.js` |
| 另一插件是否在场 | `context.hasPlatform(id)`（Host） / `useCapability(id)`（Client） |

**可选功能靠探测，不靠 import**：npm 插件要知道审查插件在不在，用
`context.hasPlatform('review')`（Host）或 `useCapability('review')`（Client）。
直接 `require('dsh-devdock-review/…')` 会让两个包强绑定——只装 npm 时直接
报错，而不是「少一个功能」。

### 3. 没有内核时插件保持 INACTIVE

平台插件的 `inject` 必须包含 `devdock`。这样缺内核时是安静的 INACTIVE，
而不是「启动了但注册失败」——后者极难诊断。

### 4. 客户端只有一个作用域，不许重名

客户端的 `factory` 是一个闭包，所有片段共享同一层作用域。同一个名字两份
`function` 声明**不会报错**：后声明的那份静默覆盖前一份。

这不是理论风险——`copyText` 真的踩过：一份返回布尔值、一份返回 `undefined`，
6 个调用点都按 `ok ? '已复制' : '复制失败'` 判断，于是「复制」永远提示失败，
而且开发者和用户在控制台里都看不到任何异常。

规则：模块级函数/类不得重名。`tests/verify-client-fragments.mjs` 会检查；
它按每个片段自己的模块级缩进判断作用域，所以嵌套函数里的同名局部变量
不会被误报。

---

## 未来演进（已预留，尚未实现）

| 方向 | 预留位置 | 现状 |
|---|---|---|
| 审查功能拆成独立插件 | ✅ **已完成**：`dsh-devdock-review` 已建，含闸门、预设、三种审查对象 | GitHub / npm 只留探测入口 |
| 平台从「内部切换」变成「一级菜单并列」 | 内核注册表已有 `label` / `order` / `mark`，切换条已实现 | 切换条在面板内，入口仍固定三处 |
| 独立安装成为默认 | `plugin_manager` 已支持按包安装/启用 | 目前主推元包全量安装 |
| 客户端共享件下沉到内核 | ✅ **已完成**，含三个入口与面板切换条 | 内核已能独立提供界面 |

### 审查插件（dsh-devdock-review）是如何独立出来的

审查原本在 GitHub 与 npm 两个平台里各写一遍。拆出来的核心设计：

1. **扫描原语留在内核**：`scanSecrets` / `runModelReview` / `normalizeFinding` /
   `sortFindings` 仍在内核 `review.js`，因为 Cloudflare 的部署前审查也用它们；
2. **审查产品在 review 插件**：预设目录、路由、编排、agent 闸门都搬过去了；
3. **平台只探测、不依赖**：GitHub 与 npm 通过内核的**能力总线**探测
   `review` 在不在，在就给可用入口，不在就渲染灰色入口提示安装。

关于能力总线——这是「可选功能」在客户端成立的唯一自洽做法：

```
每个插件的 client.js 是一个独立 factory 闭包，各有各的局部变量。
所以总线必须挂在 window 上（__DEVDOCK_CAPABILITIES_v1__），
否则审查插件登记的对话框组件，全量包看不到，入口就永远是灰的。
```

### 迁移期的并存策略

元包 `dsh-devdock` 目前仍自带全部界面，用户装它就能用——**这是有意的**，
不是遗漏。任何一个平台包没迁完就切换发布形态，都会让装上元包的用户少
一块功能。顺序因此是：

1. ✅ 内核客户端（共享件 + 注册表 + 能力总线）
2. ✅ Cloudflare 客户端（第一块验证）
3. ✅ 审查插件（git / npm / 项目三种审查）
4. ✅ npm 客户端
5. ⏳ GitHub 客户端
6. 元包改为只声明依赖，旧的单体 `client.js` 退役

第 6 步之前，元包与平台包可以同时安装，不会互相踩：

- 元包自己注册的入口 id 是 `push`，界面由它自己的 `client.js` 提供；
- 内核注册的是 `devdock`，并把注册表里的面板画出来。

**重复入口的防护**：内核在挂载入口前先尝试 `require('dsh-devdock/client')`。
解析得到说明全量包也装着，内核就让出入口——否则用户会看到两个 DevDock
入口，比没有入口更难解释。这条逻辑有测试
（`verify-core-client.mjs` 的「全量包在场时内核不注册入口」）。

所以现在的实际状态是：

| 装了什么 | 用户看到 |
|---|---|
| 只有 `dsh-devdock`（全量） | 原来的界面，行为完全不变 |
| `dsh-devdock-core` 单独 | 设置页出现 DevDock，内容是「还没装平台插件」 |
| `core` + `cloudflare` | 设置页 / 左栏 / 工作区出现 Cloudflare 的三段界面 |
| `core` + `npm` | 设置页 / 左栏 / 工作区出现 npm 的三段界面；审查入口灰色（提示装 review） |
| `core` + `review` | 三个入口出现审查对象选择；GitHub / npm 装上后它们的审查入口自动变可用 |
| `dsh-devdock` + `core` + 平台 | 只有全量包的界面（内核主动让位） |




---

## 相关文档

- [各包开发索引](./INDEX.md)
- [平台插件开发指南](./CONTRIBUTING.md)
- [Host ⇄ Client 契约](../dsh-devdock/CONTRACT.md)
