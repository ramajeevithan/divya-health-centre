#!/usr/bin/env node
/**
 * Diffs two parity run files (baseline.json format).
 *
 * Usage: node diff.js baseline.json newrun.json
 * Exit code 1 when any test newly fails (regression); 0 otherwise.
 * "Still failing" is parity (same as before), not a regression.
 */
const fs = require('fs');

const [baselinePath, newPath] = process.argv.slice(2);
if (!baselinePath || !newPath) {
  console.error('usage: node diff.js baseline.json newrun.json');
  process.exit(2);
}

const base = new Map(JSON.parse(fs.readFileSync(baselinePath, 'utf8')).tests.map((t) => [t.name, t]));
const curr = new Map(JSON.parse(fs.readFileSync(newPath, 'utf8')).tests.map((t) => [t.name, t]));

const newlyFailing = [];
const newlyPassing = [];
const stillFailing = [];
const added = [];
const removed = [];

for (const [name, t] of curr) {
  const b = base.get(name);
  if (!b) { added.push(name); continue; }
  if (b.status === 'passed' && t.status !== 'passed') newlyFailing.push({ name, detail: t.detail });
  else if (b.status !== 'passed' && t.status === 'passed') newlyPassing.push(name);
  else if (b.status !== 'passed' && t.status !== 'passed') stillFailing.push({ name, detail: t.detail });
}
for (const name of base.keys()) {
  if (!curr.has(name)) removed.push(name);
}

function section(title, items, showDetail) {
  console.log(`\n== ${title} (${items.length}) ==`);
  for (const it of items) {
    if (typeof it === 'string') console.log(`  - ${it}`);
    else {
      console.log(`  - ${it.name}`);
      if (showDetail && it.detail) console.log(`      ${it.detail}`);
    }
  }
}

console.log(`baseline: ${baselinePath} (${base.size} tests)`);
console.log(`new run : ${newPath} (${curr.size} tests)`);
section('NEWLY FAILING (regressions)', newlyFailing, true);
section('NEWLY PASSING (improvements)', newlyPassing, false);
section('STILL FAILING (parity, unchanged)', stillFailing, true);
section('ADDED TESTS', added, false);
section('REMOVED TESTS', removed, false);

if (newlyFailing.length > 0) {
  console.log('\nRESULT: REGRESSION — fix before shipping.');
  process.exit(1);
}
console.log('\nRESULT: OK — no regressions vs baseline.');
