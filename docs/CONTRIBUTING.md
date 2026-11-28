# 写一个 DevDock 平台插件

> 面向「要给 DevDock 增加一个新平台」的开发者。
> 先读 [ARCHITECTURE](./ARCHITECTURE.md) 了解分层原因。

---

## 一、什么时候该做成平台插件

**是**：接入一个全新的外部服务（Vercel、Railway、Supabase、对象存储……），
有自己的账号体系、资源模型与 API。

**不是**：

| 需求 | 正确做法 |
|---|---|
| 给已有平台加一个操作 | 改那个平台插件，加一个 `action` |
| 跨平台的能力（如统一审查） | 上提到内核 |
| 纯展示的界面装饰 | 不需要 DevDock，直接用 UI 插件 |

判断标准：**它有没有独立的一套凭据与资源？** 有就做成平台，没有就别拆。

---

## 二、最小可用平台插件

### 1. 目录

```
dsh-devdock-<平台>/
├── index.js
├── client.js
├── cordis.patch.yml
├── package.json
├── src/host/platform.js
├── src/host/<api>.js       ← REST 客户端
├── locale/{zh,en}.json
├── icon.svg
└── tests/verify-platform.mjs
```

### 2. `package.json` 的关键字段

```json
{
  "name": "dsh-devdock-vercel",
  "version": "3.0.0",
  "type": "module",
  "main": "index.js",
  "exports": {
    ".": "./index.js",
    "./client": "./client.js",
    "./locale/*.json": "./locale/*.json",
    "./icon": "./icon.svg",
    "./cordis.patch.yml": "./cordis.patch.yml",
    "./package.json": "./package.json"
  },
  "peerDependencies": { "dsh-devdock-core": "^3.0.0" },
  "dsh": {
    "bundle": { "patch": "./cordis.patch.yml" },
    "client": { "platform": "web", "inject": ["@deepseek-ai/dsh-client-ui-conversation"] },
    "surfaces": {
      "settings": { "id": "push-vercel", "label": "DevDock · Vercel", "pages": [ … ] },
      "sidebar":  { "id": "push-vercel", "label": "DevDock · Vercel", "icon": "VercelMark", "platforms": [ … ] },
      "workspaceTab": { … }
    }
  }
}
```

**三条硬性要求**：

1. `name`、patch 行的 `name`、`client.js` 的 `load({ id })` 三处必须一致；
2. `dsh.bundle.patch` 必须指向存在的 `cordis.patch.yml`；
3. `exports` 里必须有 `./client`、`./locale/*.json`、`./icon`。

### 3. `cordis.patch.yml`

```yaml
- insert:
    - id: push-vercel
      name: dsh-devdock-vercel
```

### 4. `index.js`（字节稳定 shim）

直接复制 `dsh-devdock-cloudflare/index.js`，只改两处：

```js
const IMPL_URL = new URL('./src/host/platform.js', import.meta.url);
// 和
const definition = mod.vercelPlatform(core.platformContext());
```

> ⚠️ 这个文件写好后**不要再改**。它靠内容哈希加载实现，自身改动需要重启进程。

### 5. `src/host/platform.js`（真正干活的地方）

导出一个工厂函数，接收内核上下文，返回平台定义：

```js
export function vercelPlatform(context) {
  const { store, httpError, requireString, optionalString } = context;

  async function accounts() { /* 读写 store 里本平台的账号 */ }
  async function projects(query) { /* 调用 src/host/vercel.js */ }

  return {
    id: 'vercel',
    label: 'Vercel',
    order: 40,
    icon: 'VercelMark',
    host: { accounts, projects },
    routes: [
      { path: '/accounts', method: 'GET', run: async () => accounts() },
      { path: '/projects', method: 'GET', run: async ({ query }) => projects({ page: query('page') }) },
    ],
    actions: [
      {
        id: 'projects',
        description: '列出 Vercel 项目',
        run: async () => projects({}),
        render: (v) => ['【Vercel】', ...v.items.map((p) => `  ${p.name}`)].join('\n'),
      },
    ],
  };
}
```

**注意**：平台的 `host` 方法名**不带平台前缀**（用 `projects` 而不是 `vercelProjects`），
因为它在平台命名空间内。旧代码里的 `cloudflareProjects` 是单包时代的遗留命名。

### 6. `src/host/<api>.js`（REST 客户端）

约定（与 `cloudflare.js` / `github.js` 一致）：

| 要求 | 原因 |
|---|---|
| 用 `node:https`，不用 `fetch` | 宿主环境的 undici TLS 曾对若干服务报证书错误 |
| 每个请求带硬超时 | 后台服务器不能被死 socket 挂住 |
| 凭据只进请求头 | 不进 URL、argv、日志 |
| 错误统一抛 `DevDockError` | 内核据此翻译 HTTP 状态 |
| 零第三方依赖 | 插件不该给用户装一堆包 |

参考实现：`dsh-devdock-cloudflare/src/host/cloudflare.js`（1600 行，含分页、
文件上传、GraphQL 查询，是最完整的例子）。

---

## 三、客户端

`client.js` 是一个 IIFE，注册进 `window.__ModuleLoader__`：

```js
window.__ModuleLoader__.load({
  id: 'dsh-devdock-vercel',       // == package.json name
  factory: (require) => {
    const React = require('react');
    const h = React.createElement;
    // …组件…
    exports.apply = apply;
    exports.inject = ['slots'];
    return module.exports;
  },
});
```

**注意**：单个 `factory` 是一个闭包，内部所有组件共享局部变量。如果把组件拆到
多个文件，`factory` 里的 `require` **不能**加载同包的其它 JS 文件（模块加载器只
解析外部包名）。所以：

- 交付给宿主的 `client.js` 必须**单文件**；
- 需要共享的 UI 基础件（`Icon`/`Btn`/`Modal`/`t`/`api`）由内核提供。

> 这是当前加载器的限制，不是设计偏好。将来若要拆客户端文件，必须先把这些
> 基础件做成可 `require` 的包。

### 跨包共享是可行的（已核实，尚未实施）

上面那条限制只针对**同一个包内部**。跨包没问题——内核的 `client.js` 只要
正常注册（`dsh.client` + `./client` 导出），平台包在 manifest 里声明：

```json
"dsh": { "client": { "external": ["dsh-devdock-core/client"] } }
```

宿主的两段代码保证了这一点：

1. 组合期 `orderByModuleGraph` 会把被依赖的包排到消费者之前；
2. 运行期 `require` 的解析顺序是「平台种子表 → 已materialize的记录 →
   boot graph 行 → 已注册的 factory」，内核的 factory 已注册，所以能解析到。

这意味着**未来可以把内核的共享件抽出来，让各平台的 `client.js` 只写自己的
界面**。代价要诚实看待：内核因此多出一个被所有平台依赖的客户端契约，改动
它的破坏面是全部平台；而且 `dsh-devdock` 元包目前是单文件，改造期必须两种
形态并存，不能一步切换。

所以当前策略是：**仓库里按片段拆（已完成），交付物仍是各自单文件**。


### 仓库里怎么拆：片段 + 拼接

约束只针对**产物**。元包的 `client.js`（13000 行）在仓库里按职责拆成
`src/client/*.js`，由 `scripts/build-client.mjs` 按文件名顺序拼回单文件：

```
src/client/
├── 00-boot.js            # Loader 头 + React/h + 常量
├── 10-copy.js            # 文案表与 t()
├── 20-http.js            # api() 与错误码映射
├── 25-utils.js           # 时间/复制/分组等纯函数
├── 30-styles.js          # 样式表 CSS
├── 40-icons.js           # ICONS + Icon
├── 45-controls.js        # Btn/Switch/Row/Modal/Segmented/Avatar
├── 50-repo-picker.js     # 推送目标选择器
├── 55-repo-manage.js     # 仓库管理弹窗
├── 60-settings.js        # 设置页
├── 65-platform-switch.js # 套件标记 / 平台切换 / 信息密度
├── 70-…-9x               # 各平台各自的界面
└── 99-wiring.js          # apply() 与三个界面注册
```

规则：

1. **顺序即语义**：文件名前缀 `00`/`10`/`20`…是拼接顺序，插入新片段时留空档；
2. **不要手改 `client.js`**：改片段后运行 `npm run build:client`；
   `tests/verify-client-fragments.mjs` 会在两者不一致时直接失败；
3. 片段共享同一个函数作用域，**不能**写 `import`/`export`；
4. 片段不进产物：`package.json` 的 `files` 用 `!src/client` 排除。

好处是分工明确：只改设置页就只看 `60-settings.js`，不必在 13000 行里翻。


---

## 四、测试

`tests/verify-platform.mjs` 必须覆盖这五类（照抄 cloudflare 的写法即可）：

1. **定义形状**：`id` / `label` / `host` / `routes` / `actions` 齐全；
2. **动作完整性**：每个 action 都有 `run`，id 形状合法且唯一；
3. **路由合法性**：路径以 `/` 开头，method 只有 GET/POST，每个都有 `run`；
4. **未登录行为**：没有账号时抛 `NO_ACCOUNT`，**不是** `TypeError`；
5. **host 方法齐全**：`host` 上声明的方法与路由/动作里调用的名字对得上。

第 4 条最重要：它检验「拆包后有没有引用到内核里不存在的符号」，
这类错误在真实网络下才会暴露，本地单测能提前拦住。

```powershell
cd dsh-devdock-vercel; npm test
```

---

## 五、图标与文案

- **图标**：`icon.svg` 必须是原创或可再分发的矢量图，24×24 viewBox，
  用 `currentColor` 描边以便跟随宿主主题。
- **locale**：`locale/zh.json` 与 `en.json` 都要写 `meta.title` 与 `meta.description`。
  缺少会导致 Plugin Manager 显示回退文案。

---

## 六、检查清单

发布前逐项确认：

- [ ] 三处身份一致（package name / patch 行名 / client id）
- [ ] `inject` 含 `devdock`（缺内核时安静 INACTIVE）
- [ ] 平台定义通过 `tests/verify-platform.mjs`
- [ ] 未登录时所有 action 抛 `NO_ACCOUNT`
- [ ] `src/host/<api>.js` 零第三方依赖
- [ ] 凭据不进 URL / argv / 日志
- [ ] 有 `icon.svg` 与双语 `locale`
- [ ] 在「只装内核 + 本插件」的环境里手工验证过一次
- [ ] 若改过 `src/client/`：`npm run build:client` 已跑，`client.js` 是产物

---

## 七、常见错误

| 现象 | 原因 |
|---|---|
| Host 活着但界面全消失 | 三处身份不一致 |
| 插件装了但一直 INACTIVE | `inject` 里缺 `devdock`，或内核未安装 |
| 路由 404 | patch 行没插入，或路径不是以 `/` 开头 |
| 模型看不到 action | `actions` 里 `run` 不是函数，被 `normalizePlatformDefinition` 丢掉 |
| 改了代码但行为没变 | 改了 `index.js`；那个文件必须字节稳定，改了要重启 |
| 测试报「client.js 与片段拼接不一致」 | 直接改了 `client.js`；改片段后跑 `npm run build:client` |
| 片段拼接后语法错误 | 片段里写了 `import`/`export`，或切分点落在语句中间 |
