/**
 * Negative tests for the coding-plan honesty rules (ADDENDUM-CODING.md).
 *
 * Mutates the built HTML in memory and reruns the coding checks:
 *   1. a derived quota rendered without its 估算 label must be rejected
 *   2. a first-month price presented as the recurring monthly price must be
 *      rejected
 * Both must fail. A clean build must pass.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codingErrors } from './coding-checks.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const REF = path.join(ROOT, 'reference');

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

const pages = new Map();
for (const file of walk(DIST).filter((f) => f.endsWith('/index.html'))) {
  const rel = path.relative(DIST, path.dirname(file));
  pages.set(rel === '' ? '/' : `/${rel}/`, fs.readFileSync(file, 'utf8'));
}

const total = (errs) => Object.values(errs).reduce((n, a) => n + a.length, 0);
let failed = 0;
const expect = (name, errs, shouldFail) => {
  const n = total(errs);
  const ok = shouldFail ? n > 0 : n === 0;
  console.log(`  ${ok ? 'OK ' : 'FAIL'}  ${name}: ${n} error${n === 1 ? '' : 's'}${n ? ` (e.g. ${Object.values(errs).flat()[0]})` : ''}`);
  if (!ok) failed++;
};

expect('clean build passes the coding checks', codingErrors(pages, REF), false);

/* 1 — drop the 估算 label from one estimated quota line */
{
  const mutated = new Map(pages);
  const html = mutated.get('/plan/kimi/');
  const target = '15M token 每 5 小时（估算）';
  if (!html.includes(target)) {
    console.log('  FAIL  mutation setup: Kimi page has no estimated quota line to strip');
    failed++;
  } else {
    mutated.set('/plan/kimi/', html.replace(target, '15M token 每 5 小时'));
    expect('dropping an 估算 label is rejected', codingErrors(mutated, REF), true);
  }
}

/* 2 — present a first-month price as the recurring monthly price */
{
  const mutated = new Map(pages);
  const html = mutated.get('/plan/baidu-qianfan/');
  const target = '首月 ¥4.90，之后按月度价计。首月价不是每月的价格。';
  if (!html.includes(target)) {
    console.log('  FAIL  mutation setup: Baidu page has no first-month label to rewrite');
    failed++;
  } else {
    mutated.set('/plan/baidu-qianfan/', html.replace(target, '每月 ¥4.90。'));
    expect('annualising a first-month price is rejected', codingErrors(mutated, REF), true);
  }
}

if (failed) {
  console.error(`\n${failed} negative test(s) failed.`);
  process.exit(1);
}
console.log('\nAll coding negative tests passed.');
