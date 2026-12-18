// Failure diagnostics only. Never log credentials, account identifiers or response bodies.
import { readFileSync } from 'node:fs';
const { CLOUDFLARE_API_TOKEN: token, CLOUDFLARE_ACCOUNT_ID: account } = process.env;
if (!token || /\s/.test(token) || !/^[a-f0-9]{32}$/i.test(account ?? '')) {
  console.error('Check Actions secrets: use a bare token without Bearer or whitespace and a Cloudflare account ID.');
  process.exit(1);
}
const db = JSON.parse(readFileSync(new URL('wrangler.json', import.meta.url))).d1_databases[0];
async function probe(label, path, sql) {
  const response = await fetch(`https://api.cloudflare.com/client/v4/${path}`, {
    method: sql ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: sql ? JSON.stringify({ sql }) : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  const data = await response.json().catch(() => null);
  const ok = response.ok && data?.success === true && (sql ? data.result?.[0]?.success : data.result?.status === 'active');
  console.log(label, `HTTP ${response.status}`, ok ? 'OK' : 'failed', data?.errors?.map(e => Number(e.code)) ?? []);
  return ok;
}
if (!(await probe('D1 query', `accounts/${account}/d1/database/${db.database_id}/query`, 'SELECT 1'))) {
  const active = (await probe('User token', 'user/tokens/verify')) ||
    (await probe('Account token', `accounts/${account}/tokens/verify`));
  console.error(active ? 'Check Account > D1 > Edit and the selected Cloudflare account.' : 'Check token value, validity, account and IP restrictions.');
}
