// Per-test detail recorder.
// Each test calls record(test.info(), 'short detail string') once it has
// something meaningful to say. Details are appended as JSONL so concurrent
// workers never race; save-baseline.js joins them with the JSON reporter
// statuses on the test title.
const fs = require('fs');
const path = require('path');

const DETAILS_FILE = path.join(__dirname, '..', '.details.jsonl');

function record(testInfo, detail) {
  fs.appendFileSync(
    DETAILS_FILE,
    JSON.stringify({ title: testInfo.title, detail: String(detail) }) + '\n'
  );
}

function clear() {
  try {
    fs.unlinkSync(DETAILS_FILE);
  } catch {
    /* first run */
  }
}

module.exports = { record, clear, DETAILS_FILE };
