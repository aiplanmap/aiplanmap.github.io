import fs from 'node:fs';
import path from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { officialSnapshot, endpoint } from './official.mjs';
import { schema, prepareDay, exportTrends } from './history.mjs';

export const historyDir = fileURLToPath(new URL('../../.price-history/', import.meta.url));
const cache = path.join(historyDir, 'latest-usd.json.gz');
export const latestDay = () => JSON.parse(gunzipSync(fs.readFileSync(cache), { maxOutputLength: 64000000 }));
export const latestTrends = () => JSON.parse(fs.readFileSync(path.join(historyDir, 'trends.json'), 'utf8'));

export function localDatabase(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON;');
  return {
    query: (sql) => db.prepare(sql).all(),
    importSql(sql) {
      db.exec('BEGIN IMMEDIATE');
      try {
        db.exec(sql);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    },
    close: () => db.close(),
  };
}

function remoteDatabase() {
  // Resolve the binding locally instead of asking the API to look up a database by name.
  const config = fileURLToPath(new URL('wrangler.json', import.meta.url));
  function execute(args) {
    const stdout = execFileSync(
      'wrangler',
      ['d1', 'execute', 'PRICES', '--config', config, '--remote', '--json', ...args],
      {
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        timeout: 150000,
        env: { ...process.env, WRANGLER_SEND_METRICS: 'false' },
      },
    );
    // Wrangler 4.18 also sends import progress to stdout when --json is set.
    const start = stdout.search(/^\s*\[\s*\{/m);
    assert(start >= 0, 'Wrangler 未返回查询结果');
    const result = JSON.parse(stdout.slice(start));
    assert(result.length === 1 && result[0].success === true, 'D1 查询失败');
    return result[0].results;
  }
  return {
    query: (sql) => execute(['--command', sql]),
    importSql(sql) {
      const file = path.join(historyDir, `import-${process.pid}.sql`);
      fs.writeFileSync(file, sql, { flag: 'wx', mode: 0o600 });
      try {
        console.log('D1', execute(['--file', file, '--yes']));
      } finally {
        fs.unlinkSync(file);
      }
    },
  };
}
async function load(file) {
  if (file) return officialSnapshot(JSON.parse(fs.readFileSync(file, 'utf8')));
  const response = await fetch(endpoint, { redirect: 'error', signal: AbortSignal.timeout(60000) });
  assert(response.ok, `HVoyAI HTTP ${response.status}`);
  const snapshot = officialSnapshot(await response.json());
  const age = Date.now() - Date.parse(snapshot.captured);
  assert(age >= -300000 && age <= 3600000, '拒收过期或未来的接口快照');
  return snapshot;
}
function save(file, bytes) {
  const temp = `${file}.${process.pid}`;
  fs.writeFileSync(temp, bytes, { flag: 'wx' });
  fs.renameSync(temp, file);
}
async function run() {
  const [target, mode, file] = process.argv.slice(2);
  assert(
    ['--local', '--remote'].includes(target) &&
      (mode === '--refresh' || mode === '--init' || (mode === '--file' && file)),
    'archive.mjs --local|--remote --init|--refresh|--file feed.json',
  );
  fs.mkdirSync(historyDir, { recursive: true });
  const db = target === '--remote' ? remoteDatabase() : localDatabase(path.join(historyDir, 'usd.sqlite'));
  try {
    if (target !== '--remote' || mode === '--init') db.importSql(schema);
    if (mode === '--init') return;
    const snapshot = await load(file);
    const batch = await prepareDay(db.query, snapshot);
    if (batch) {
      db.importSql(batch.sql);
      console.log(target, batch.stats);
    } else console.log('快照已入库');
    const trends = await exportTrends(db.query, snapshot);
    save(cache, gzipSync(JSON.stringify(snapshot)));
    save(path.join(historyDir, 'trends.json'), JSON.stringify(trends));
  } finally {
    db.close?.();
  }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await run();
