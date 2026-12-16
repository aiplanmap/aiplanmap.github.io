/**
 * Sync the coding-plan feed into reference/coding-plans.json.
 *
 * The generator and the standalone sync use the same coding-plan validator.
 *
 *   node scripts/sync-coding-plans.mjs            # refresh the snapshot
 *   node scripts/sync-coding-plans.mjs --check    # compare only, exit 1 if stale
 *
 * The model-leaderboards snapshot used by the calculators is synced by
 * scripts/site/build.mjs --refresh.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadCodingPlans } from './exports.mjs';
import { loadCodingPlans } from './coding-plans.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DEST = path.join(ROOT, 'reference', 'coding-plans.json');

const checkOnly = process.argv.includes('--check');
const text = JSON.stringify(await downloadCodingPlans(process.env.EXPORT_DATA_API_KEY));
const current = fs.existsSync(DEST) ? JSON.stringify(JSON.parse(fs.readFileSync(DEST, 'utf8'))) : null;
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
  fs.mkdirSync(path.dirname(DEST), { recursive: true });
  fs.renameSync(tmp, DEST);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log('updated reference/coding-plans.json.');
}
