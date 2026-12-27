#!/usr/bin/env node
/**
 * Builds baseline.json from a Playwright JSON-reporter run plus the
 * per-test detail file written by tests/support/details.js.
 *
 * Usage: node save-baseline.js [results.json] [details.jsonl] [out.json]
 * Defaults: results.json, .details.jsonl, baseline.json (all in this dir).
 */
const fs = require('fs');
const path = require('path');

const dir = __dirname;
const resultsPath = process.argv[2] || path.join(dir, 'results.json');
const detailsPath = process.argv[3] || path.join(dir, '.details.jsonl');
const outPath = process.argv[4] || path.join(dir, 'baseline.json');

const results = JSON.parse(fs.readFileSync(resultsPath, 'utf8'));

const details = new Map();
try {
  for (const line of fs.readFileSync(detailsPath, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const { title, detail } = JSON.parse(line);
    details.set(title, detail); // each test records once; last wins
  }
} catch {
  /* details file may be absent */
}

const tests = [];
function walk(suites) {
  for (const suite of suites || []) {
    for (const spec of suite.specs || []) {
      for (const t of spec.tests || []) {
        const r = (t.results && t.results[0]) || {};
        let status = r.status || 'unknown';
        if (status !== 'passed' && status !== 'skipped') status = 'failed';
        let detail = details.get(spec.title) || null;
        if (!detail && status === 'failed' && r.error && r.error.message) {
          detail = 'ERROR: ' + String(r.error.message).split('\n').slice(0, 3).join(' ').slice(0, 300);
        }
        if (!detail) detail = status === 'passed' ? 'passed' : 'no detail recorded';
        tests.push({ name: spec.title, status, detail });
      }
    }
    walk(suite.suites);
  }
}
walk(results.suites);

const baseline = {
  generated_at: new Date().toISOString(),
  base_url: process.env.BASE_URL || 'http://localhost:8901',
  tests,
};

fs.writeFileSync(outPath, JSON.stringify(baseline, null, 2) + '\n');
const counts = { passed: 0, failed: 0, skipped: 0 };
for (const t of tests) counts[t.status] = (counts[t.status] || 0) + 1;
console.log(`wrote ${outPath}: ${tests.length} tests — ` +
  `${counts.passed} passed, ${counts.failed} failed, ${counts.skipped} skipped`);
