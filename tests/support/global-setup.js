// Runs once in the main process before any worker starts (unlike
// test.beforeAll, which runs once per worker and races on shared files).
const fs = require('fs');
const path = require('path');

module.exports = async () => {
  for (const f of ['results.json', '.details.jsonl']) {
    try {
      fs.unlinkSync(path.join(__dirname, '..', f));
    } catch {
      /* first run */
    }
  }
};
