import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { releases, VERSION } from '../js/config/releases.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
assert.equal(JSON.parse(read('version.json')).version, VERSION);
assert.ok(read('sw.js').includes("const CACHE = PREFIX + 'v" + VERSION + "';"), 'Update the PWA cache version');
let last;
for (const { version } of [...releases].reverse()) {
  assert.match(version, /^\d+\.\d+\.\d+$/);
  if (last) {
    const [major, minor, patch] = last.split('.').map(Number);
    const next = [[major, minor, patch + 1], [major, minor + 1, 0], [major + 1, 0, 0]];
    assert.ok(next.some(parts => parts.join('.') === version), last + ' -> ' + version);
  }
  last = version;
}
console.log('Ragad v' + VERSION + ' OK, ' + releases.length + ' releases');
