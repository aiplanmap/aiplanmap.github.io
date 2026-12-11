#!/usr/bin/env node
/**
 * Daily data sync for 订阅价图 / AI Plan Price Atlas.
 *
 *   node scripts/sync-data.mjs               # fail on any fetch error
 *   node scripts/sync-data.mjs --allow-stale # keep last snapshots on error
 *
 * Fetches hvoyai's official subscription price endpoint for three products and
 * writes reference/official-plans-<product>.json atomically. The generator
 * only ever reads those snapshots, so a failed sync never leaves a half file.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(ROOT, 'reference');
const PRODUCTS = ['chatgpt', 'claude', 'gemini'];
const ENDPOINT = 'https://www.hvoyai.com/__provider-price/official-ai-plans?version=2&product=';
const ALLOW_STALE = process.argv.includes('--allow-stale');

fs.mkdirSync(DIR, { recursive: true });

async function fetchProduct(product) {
  const url = ENDPOINT + encodeURIComponent(product);
  const res = await fetch(url, {
    headers: {
      accept: 'application/json',
      'user-agent': 'aiplanatlas-build/1.0 (+https://aiplanatlas.github.io/)',
    },
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${product}`);
  const json = await res.json();
  if (json.ok !== true) throw new Error(`${product}: ok is not true`);
  if (json.productKey !== product) throw new Error(`${product}: productKey is ${json.productKey}`);
  if (!Array.isArray(json.plans) || json.plans.length === 0) throw new Error(`${product}: no plans`);
  if (!Array.isArray(json.items) || json.items.length === 0) throw new Error(`${product}: no items`);
  if (!Array.isArray(json.regions) || json.regions.length === 0) throw new Error(`${product}: no regions`);
  return json;
}

let failed = 0;
for (const product of PRODUCTS) {
  const target = path.join(DIR, `official-plans-${product}.json`);
  try {
    const json = await fetchProduct(product);
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(json), 'utf8');
    fs.renameSync(tmp, target);
    console.log(`synced ${product}: ${json.plans.length} plans, ${json.items.length} items, updatedAt ${json.updatedAt}`);
  } catch (error) {
    failed += 1;
    console.error(`FAILED ${product}: ${error.message}`);
    if (!ALLOW_STALE || !fs.existsSync(target)) {
      console.error(`  no usable snapshot for ${product}; aborting`);
      process.exit(1);
    }
    const stat = fs.statSync(target);
    console.warn(`  keeping previous snapshot (${(stat.size / 1024).toFixed(0)} KB, mtime ${stat.mtime.toISOString()})`);
  }
}

if (failed && !ALLOW_STALE) process.exit(1);
console.log(failed ? `done with ${failed} stale snapshot(s)` : 'sync complete');
