import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, exportProfile, importProfile, normalizeProfile, profileLink, readProfileLink } from '../engine.js';

const bare = '#config=1&adventure=1&beginner=1&evolution=1';
const file = profile => JSON.stringify({ format: 'quadro-planner', version: 1, profile });
test('model reservations survive reload, links and old profile imports', () => {
  const old = defaultProfile();
  delete old.held;
  assert.deepEqual(importProfile(file(old)).held, []);
  assert.deepEqual(readProfileLink(bare).held, []);
  const profile = normalizeProfile({ ...old, ageMonths: 15, saved: ['B0124'], held: [
    { key: 'M36', quantity: 1 }, { key: 'A0294', quantity: 1 }, { key: 'M36', quantity: 1 },
    { key: 'M600-2', quantity: 1 }, { key: 'A0295-stool', quantity: 2 }
  ] });
  assert.deepEqual(profile.held, [{ key: 'M36', quantity: 2 }, { key: 'A0294', quantity: 1 }, { key: 'M600-2', quantity: 1 }, { key: 'A0295-stool', quantity: 2 }]);
  const url = new URL(profileLink(profile, 'https://example.com/'));
  assert.equal(new URLSearchParams(url.hash.slice(1)).get('view'), 'combo');
  assert.deepEqual(readProfileLink(url.hash), profile);
  assert.deepEqual(importProfile(exportProfile(profile)), profile);
});

test('invalid reservations cannot be silently ignored during file or link import', () => {
  for (const held of [null, {}, [{ key: 'M36', quantity: 0 }], [{ key: 'M36', quantity: 1.5 }],
    [{ key: 'unknown', quantity: 1 }], [{ key: 'M36', quantity: 99 }, { key: 'M36', quantity: 1 }]]) {
    assert.throws(() => importProfile(file({ ...defaultProfile(), held })));
  }
  for (const spec of ['M36~', 'M36~2~1', 'M36~999', 'M36~0', 'M36~1,', 'X~1']) {
    assert.throws(() => readProfileLink(bare + '&held=' + spec));
  }
});
