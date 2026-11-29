# DevDock 开发索引

> 每个平台一个独立对话时，先读这里再读对应的包文档。
> 这样每次开发只需要加载自己关心的那部分上下文，不必读完整个仓库。

---

## 按任务找文档

| 我要做什么 | 读这个 | 代码在哪 |
|---|---|---|
| 改内核（存储、工具聚合、平台协议） | [core/README](../dsh-devdock-core/README.md) | `dsh-devdock-core/` |
| 改 GitHub 相关功能 | [github/README](../dsh-devdock-github/README.md) | `dsh-devdock-github/` |
| 改 npm 相关功能 | [npm/README](../dsh-devdock-npm/README.md) | `dsh-devdock-npm/` |
| 改 Cloudflare 相关功能 | [cloudflare/README](../dsh-devdock-cloudflare/README.md) | `dsh-devdock-cloudflare/` |
| 改审查功能 | [review/README](../dsh-devdock-review/README.md) | `dsh-devdock-review/` |
| 新增一个平台插件 | [CONTRIBUTING](./CONTRIBUTING.md) | — |
| 理解为什么这样分层 | [ARCHITECTURE](./ARCHITECTURE.md) | — |
| 改 Host ⇄ Client 的接口 | [CONTRACT](../dsh-devdock/CONTRACT.md) | 两个半边都要改 |

---

## 包一览

| 包 | 职责 | 典型改动入口 |
|---|---|---|
| `dsh-devdock-core` | 数据存储、共享 UI、`devdock` 工具、平台协议、能力总线 | `src/contract.js`、`src/host/index.js`、`client.js` |
| `dsh-devdock-github` | 多账号、仓库管理、工作区 Git | `src/host/platform.js`、`client.js` |
| `dsh-devdock-npm` | 账号、包的浏览、打包、发布 | `src/host/platform.js`、`client.js` |
| `dsh-devdock-cloudflare` | Pages/Workers/域名与 DNS、部署、用量 | `src/host/platform.js`、`client.js` |
| `dsh-devdock-review` | 发布前审查：git / npm 包 / 整个项目 | `src/host/platform.js`、`client.js` |
| `dsh-devdock` | 元包：**仍自带全部实现**，是「全量安装」那条路 | `src/host/*.js`、`src/client/*` |

> **元包的当前状态**：四个平台都已独立成包，但元包自身还没改成纯依赖聚合——
> 它的 `src/host/` 与 `src/client/` 仍是完整实现，`package.json` 里也没有
> `dependencies`。所以「全量安装」与「按需安装」目前是两条并行的代码路径。
>
> 改成纯聚合包会改变已发布包的安装语义（装 `dsh-devdock` 会连带装四个子包），
> 需要单独评估与一次独立发布，不在本轮范围内。


---

## 每次开发的最小上下文

**只改一个平台时，需要读的只有三处：**

1. 该包的 `README.md`（约定与注意事项）
2. 该包的 `src/host/platform.js`（对模型与界面的方法）
3. [ARCHITECTURE](./ARCHITECTURE.md) 的「三个必须遵守的约束」一节

**不需要读**：其他平台的任何文件。这正是拆包的目的。

### 元包的客户端已经按片段拆开

`dsh-devdock/client.js`（13000 行）是**产物**，源码在 `src/client/*.js`。
改界面时只读自己那个片段即可：

| 改什么 | 读哪个片段 |
|---|---|
| 文案 | `src/client/10-copy.js` |
| 请求层 | `src/client/20-http.js` |
| 样式表 | `src/client/30-styles.js` |
| 基础控件 | `src/client/45-controls.js` |
| 设置页 | `src/client/60-settings.js` |
| 平台切换 / 密度 | `src/client/65-platform-switch.js` |
| 可选功能探测 | `src/client/66-capabilities.js` |
| npm 各处界面 | `src/client/70/76/78/80/82/89/90/91-*.js` |
| Cloudflare 各处界面 | `src/client/85/86/87-cf-*.js` |
| 仓库页 / Git 表单 / 工作区标签 | `src/client/92/93/94-*.js` |
| 界面注册（`apply`） | `src/client/99-wiring.js` |

> 审查对话框本体已迁到 `dsh-devdock-review/client.js`，元包只在 `66-capabilities.js`
> 里探测它。所以元包里的 `72-review.js` / `74-npm-review.js` 只剩一句迁移说明。

改完必须 `npm run build:client`；`npm test` 的第一项就会检查产物与片段一致。


**改内核时反过来**：内核的任何改动都会影响所有平台，改完必须跑
`dsh-devdock-core/tests/` 与至少一个平台包的测试。

---

## 常用命令

```powershell
# 改完客户端片段后重新生成 client.js
cd dsh-devdock; npm run build:client

# 只校验产物是否与片段一致（不写文件）
cd dsh-devdock; node scripts/build-client.mjs --check

# 内核测试
cd dsh-devdock-core; npm test

# 单个平台测试
cd dsh-devdock-cloudflare; npm test
cd dsh-devdock-github; npm test
cd dsh-devdock-npm; npm test
cd dsh-devdock-review; npm test   # 需要先设 npm_config_cache 指向工作区

# 全量（元包）
cd dsh-devdock; npm test
```

---

## 目录速查

```
github管理插件/
├── dsh-devdock-core/
│   ├── src/contract.js          ← 平台协议（最重要）
│   ├── src/host/index.js        ← 内核服务与工具聚合
│   ├── src/host/errors.js       ← 共享错误类型
│   ├── src/host/store.js        ← 持久化
│   ├── src/host/review.js       ← 扫描原语（Cloudflare 部署审查共用）
│   ├── src/host/git.js          ← Git 命令封装
│   ├── src/host/npmcli.js       ← npm 命令封装（npm 平台与审查共用）
│   └── client.js                ← 共享 UI 组件 + 面板注册表 + 能力总线
├── dsh-devdock-github/          ← GitHub 平台
├── dsh-devdock-npm/             ← npm 平台
├── dsh-devdock-cloudflare/      ← Cloudflare 平台
├── dsh-devdock-review/          ← 发布前审查（可选功能）
├── dsh-devdock/                 ← 元包 + 契约文档
└── docs/                        ← 你正在读的这套文档
```
