import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { GithubLinkStore } from '../src/host/store.js';

const checks = [];
const check = (label, ok, detail) => checks.push({ label, ok: Boolean(ok), detail });
const home = await mkdtemp(path.join(tmpdir(), 'cf-store-'));

try {
  const store = new GithubLinkStore({ home });

  /* 空状态 */
  const empty = await store.cloudflareAccounts();
  check('初始没有 Cloudflare 账号', empty.accounts.length === 0, String(empty.accounts.length));
  check('初始 active 为 null', empty.activeId === null, String(empty.activeId));

  /* 新增 */
  const saved = await store.saveCloudflareAccount({ login: '我的账号', token: 'cf_abc123456789', accountId: 'acct1', accountName: '我的账户' });
  check('保存返回 id', Boolean(saved && saved.id), saved && saved.id);
  check('保存后自动成为当前', (await store.cloudflareAccounts()).activeId === saved.id);
  check('列表里能读到', (await store.cloudflareAccounts()).accounts.length === 1);
  check('列表不返回令牌', !JSON.stringify(await store.cloudflareAccounts()).includes('cf_abc123456789'));

  /* 带令牌的读取 */
  const active = await store.activeCloudflareAccount();
  check('activeCloudflareAccount 带令牌', active && active.token === 'cf_abc123456789');
  check('accountId/accountName 保留', active && active.accountId === 'acct1' && active.accountName === '我的账户');

  /* 脱敏列表包含 Cloudflare 令牌 */
  const secrets = await store.secrets();
  check('secrets 覆盖 Cloudflare 令牌', secrets.includes('cf_abc123456789'), secrets.join('|'));

  /* 第二个账号 + 切换 */
  const second = await store.saveCloudflareAccount({ login: '另一账号', token: 'cf_def987654321' });
  check('第二个账号加入', (await store.cloudflareAccounts()).accounts.length === 2);
  check('新保存的成为当前', (await store.cloudflareAccounts()).activeId === second.id);
  await store.setActiveCloudflareAccount(saved.id);
  check('可以切回第一个', (await store.cloudflareAccounts()).activeId === saved.id);
  check('拒绝切到不存在的账号', (await store.setActiveCloudflareAccount('nope')) === false);

  /* 更新 accountId */
  const updated = await store.updateCloudflareAccount(saved.id, { accountId: 'acct2', accountName: '新账户名' });
  check('更新 accountId/accountName', updated.accountId === 'acct2' && updated.accountName === '新账户名');

  /* 重启后仍在（含 mutate 不丢表） */
  await store.mutate((state) => { state.settings.defaultRemote = 'upstream'; return state; });
  const reopened = new GithubLinkStore({ home });
  const afterRestart = await reopened.cloudflareAccounts();
  check('无关写入不丢 Cloudflare 账号', afterRestart.accounts.length === 2, String(afterRestart.accounts.length));

  /* 删除当前账号后自动切换 */
  await reopened.deleteCloudflareAccount(afterRestart.activeId);
  const afterDelete = await reopened.cloudflareAccounts();
  check('删除后剩一条', afterDelete.accounts.length === 1, String(afterDelete.accounts.length));
  check('删除当前账号后自动切到剩下的', afterDelete.activeId === afterDelete.accounts[0].id);

  /* 脏数据降级 */
  await reopened.mutate((state) => {
    state.cloudflareAccounts = [
      { id: 'ok', login: 'good', token: 'cf_ok000000000' },
      { login: 'no-token' },
      { id: 'no-login', token: '' },
      null,
      'junk',
    ];
    return state;
  });
  const sanitized = await new GithubLinkStore({ home }).cloudflareAccounts();
  check('脏条目被丢弃，只留合法的', sanitized.accounts.length === 1, String(sanitized.accounts.length));
  check('合法条目保留', sanitized.accounts[0] && sanitized.accounts[0].id === 'ok');
} finally {
  await rm(home, { recursive: true, force: true });
}

let failed = 0;
for (const c of checks) {
  if (!c.ok) failed += 1;
  console.log(`${c.ok ? 'ok  ' : 'FAIL'} ${c.label}${c.detail ? ` — ${c.detail}` : ''}`);
}
console.log(`\n${checks.length - failed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
