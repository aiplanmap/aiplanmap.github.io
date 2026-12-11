/**
 * Sync the coding-plan feed into reference/coding-plans.json.
 *
 * Mirrors site 7's sync (site7-cc/scripts/coding-plans.mjs): the feed is
 * fetched from hvoyai/awesome-ai-api and validated by the same
 * loadCodingPlans the generator and verifier import, so a feed that changed
 * shape fails here instead of publishing a wrong number.
 *
 *   node scripts/sync-coding-plans.mjs            # refresh the snapshot
 *   node scripts/sync-coding-plans.mjs --check    # compare only, exit 1 if stale
 *
 * The model-leaderboards snapshot used by the calculators is synced by
 * scripts/sync-data.mjs.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCodingPlans } from './coding-plans.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const FEED = 'https://raw.githubusercontent.com/hvoyai/awesome-ai-api/main/coding-plans.json';
const DEST = path.join(ROOT, 'reference', 'coding-plans.json');

const checkOnly = process.argv.includes('--check');
const res = await fetch(FEED);
if (!res.ok) throw new Error(`fetch ${FEED}: ${res.status}`);
const text = await res.text();

const tmpDir = fs.mkdtempSync(path.join(ROOT, '.sync-'));
const tmp = path.join(tmpDir, 'coding-plans.json');
fs.writeFileSync(tmp, text, 'utf8');
try {
  const coding = loadCodingPlans(tmpDir);
  console.log(`feed: ${coding.plans.length} plans, ${coding.consumer.length} consumer, ${coding.sellers.length} sellers, generated ${coding.generatedAt}`);
} catch (err) {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  throw err;
}

if (current === text) {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('reference/coding-plans.json is current.');
} else if (checkOnly) {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.error('reference/coding-plans.json is stale. Run scripts/sync-coding-plans.mjs.');
  process.exit(1);
} else {
  fs.renameSync(tmp, DEST);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('updated reference/coding-plans.json.');
}
