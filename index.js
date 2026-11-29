/**
 * DevDock · 全量安装入口（纯聚合包）。
 *
 * 本包**不含任何实现**。它只做一件事：用 `dependencies` 声明内核与四个平台
 * 插件，装 `dsh-devdock` 一个 = 全量安装。真正的界面与逻辑全部由下面的子包
 * 提供：
 *
 *   - dsh-devdock-core         内核：存储 / 共享 UI / `devdock` 工具 / 能力总线
 *   - dsh-devdock-github       GitHub / Git 平台
 *   - dsh-devdock-npm          npm 平台
 *   - dsh-devdock-cloudflare   Cloudflare 平台
 *   - dsh-devdock-review       发布前审查（可选功能，其余平台探测它）
 *
 * 为什么还要保留一个 Host 行（而不是「零文件纯依赖」）：
 *
 *   - DSH 的 bundle 机制以「声明了 `dsh.bundle` 的包」为粒度，安装时由
 *     plugin-manager 的 reconcile 自动把 dependencies 里声明了 bundle 的子包
 *     选进 profile 并应用它们的 patch。
 *   - 但本包自己也必须是一个 bundle（有 patch、能被用户「安装」这个动作选中），
 *     否则用户无法通过「安装 dsh-devdock」这一下触发整条依赖链的安装与选入。
 *   - 因此本包提供一个 no-op Host 插件：apply 里什么都不做，只负责存在。
 *     它用 `inject: []` 无任何依赖，绝不与子包抢服务名或路由。
 *
 * 字节稳定 shim 的策略这里**不需要**：本文件没有要热重载的实现模块，它
 * 永远不变。改动本文件本身需要重启进程才能生效，这是可以接受的——聚合包的
 * 入口本来就不承载逻辑。
 *
 * @module index.js
 */

/**
 * 无任何宿主服务依赖。
 * @type {string[]}
 */
export const inject = [];

/**
 * 纯聚合：什么都不挂载。
 *
 * 子包各自在自己的 `apply` 里通过 `inject: ['devdock']` 等内核服务，并在
 * `ctx.get('devdock').registerPlatform(...)` 完成实际工作。本包的存在意义
 * 只是让「安装 dsh-devdock」这一个动作触发 npm 把五个子包全部装出。
 *
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @returns {Promise<void>}
 */
export async function apply(ctx) {
  // 本包不贡献任何运行时行为。注释说明清楚，避免将来被当作「空实现忘了填」。
  // 全量能力的装配发生在 npm 安装阶段（dependencies），不在运行时。
}
