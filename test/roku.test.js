const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

test('BrightScript release regressions: ties, 12-player layout, saved rosters, scoring and repeat takes', () => {
  const root = path.resolve(__dirname, '..');
  const run = spawnSync(process.execPath, [require.resolve('@rokucommunity/brs/bin/cli.js'),
    'components/common/Utils.brs', 'test/roku/rules.brs'], { cwd: root, encoding: 'utf8', timeout: 30000 });
  const output = run.stdout + run.stderr;
  assert.equal(run.error, undefined, String(run.error));
  assert.equal(run.status, 0, output);
  assert.doesNotMatch(output, /FAIL|error|Runtime Error/i);
  assert.match(output, /ROKU_RULES_PASSED/);
});
