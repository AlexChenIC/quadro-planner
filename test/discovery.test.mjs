import test from 'node:test';
import assert from 'node:assert/strict';
import { DISCOVERY_PRESETS, getPlayActivities, getSlideEvidence, matchesDiscovery, normalizeDiscovery, readDiscoveryShortcut } from '../discovery.js';
import { defaultProfile, exportProfile, importProfile, profileLink, readProfileLink } from '../engine.js';
import { models } from '../library.js';

const byId = id => models.find(model => model.id === id);
const { combined, slide, all } = DISCOVERY_PRESETS;

test('multi-activity presets remove the simple playhouse and keep mixed-kit routes at 15 months', () => {
  const house = byId('A0014');
  assert.equal(house.structuralCount, 44);
  assert.equal(matchesDiscovery(house, all, 15), true);
  assert.equal(matchesDiscovery(house, combined, 15), false);
  for (const id of ['A0286', 'A0287', 'A0291', 'B0074']) assert.equal(matchesDiscovery(byId(id), combined, 15), false, id);
  assert.equal(matchesDiscovery(byId('A0286'), { ...combined, movementOnly: false }, 15), true);
  for (const id of ['B0062', 'B0124', 'M243', 'M410']) assert.equal(matchesDiscovery(byId(id), combined, 15), true, id);
  assert.equal(matchesDiscovery(byId('B0124'), slide, 15), true);
  assert.equal(matchesDiscovery(byId('B0085'), slide, 15), false);
});

test('ordinary ramps and missing evidence never count as a confirmed slide or confirmed absence', () => {
  for (const id of ['B0062', 'M243', 'M410']) {
    const model = byId(id);
    assert.equal(getSlideEvidence(model).state, 'unknown', id);
    assert.equal(matchesDiscovery(model, { ...all, slide: 'yes' }, null), false);
    assert.equal(matchesDiscovery(model, { ...all, slide: 'no' }, null), false);
    assert.ok(!getPlayActivities(model).includes('滑行'));
  }
  assert.equal(matchesDiscovery(byId('A0014'), { ...all, slide: 'no' }, null), true);
  assert.equal(matchesDiscovery(byId('B0124'), { ...all, slide: 'no' }, null), false);
});

test('piece thresholds are inclusive, and activity count uses distinct recorded actions', () => {
  const model = byId('B0062');
  for (const [pieces, expected] of [[74, false], [75, true], [149, true], [150, true]]) {
    assert.equal(matchesDiscovery({ ...model, structuralCount: pieces }, combined, 15), expected);
    assert.equal(matchesDiscovery({ ...model, structuralCount: pieces }, { ...all, complexity: 'complex' }, null), pieces >= 150);
  }
  const repeated = { ...model, goals: ['攀爬跨步', '攀爬跨步', '滑行'] };
  assert.deepEqual(getPlayActivities(repeated), ['攀爬跨步']);
  assert.equal(matchesDiscovery(repeated, combined, 15), false);
  assert.equal(matchesDiscovery({ ...model, goals: ['攀爬跨步', '爬行钻洞', '角色游戏'] }, { ...combined, minActivities: 3 }, 15), true);
});

test('month range includes both boundaries and known-month filtering excludes undocumented ranges', () => {
  const model = { ...byId('B0062'), minMonths: 12, maxMonths: 24 };
  for (const [age, ok] of [[11, false], [12, true], [24, true], [25, false], [null, true]]) {
    assert.equal(matchesDiscovery(model, combined, age), ok);
  }
  assert.equal(matchesDiscovery({ ...model, minMonths: null }, combined, 15), false);
  assert.equal(matchesDiscovery({ ...model, minMonths: null }, all, 15), true);
});

test('v1 links and files keep household data, and new profiles round-trip every discovery setting', () => {
  const profile = { ...defaultProfile(), ageMonths: 15, saved: ['A0014'], roomWidth: 620 };
  const old = { ...profile };
  delete old.discovery;
  assert.deepEqual(importProfile(JSON.stringify({ format: 'quadro-planner', version: 1, profile: old })), profile);
  assert.deepEqual(readProfileLink('#config=1&adventure=1&beginner=1&evolution=1&age=15&width=620&saved=A0014'), profile);
  const custom = { complexity: 'complex', slide: 'no', minActivities: 3, age: 'all', movementOnly: false };
  for (const discovery of [all, slide, combined, custom]) {
    const current = { ...profile, discovery };
    assert.deepEqual(importProfile(exportProfile(current)), current);
    assert.deepEqual(readProfileLink(new URL(profileLink(current, 'https://example.com/')).hash), current);
  }
  assert.throws(() => readProfileLink('#config=1&adventure=1&beginner=1&evolution=1&pick=custom'));
  assert.deepEqual(normalizeDiscovery({ ...all, minActivities: -1 }), combined);
});

test('a preset shortcut contains only browsing preferences and an optional first-use age', () => {
  assert.deepEqual(readDiscoveryShortcut('#pick=slide&age=15'), { discovery: slide, ageMonths: 15 });
  assert.deepEqual(readDiscoveryShortcut('#pick=all'), { discovery: all, ageMonths: null });
  assert.equal(readDiscoveryShortcut('#pick=slide&age=-15').ageMonths, null);
  assert.deepEqual(readDiscoveryShortcut('#pick=custom&level=complex&slide=any&plays=2&ageMode=within&move=1&age=15'), {
    discovery: { ...combined, complexity: 'complex' }, ageMonths: 15
  });
  assert.equal(readDiscoveryShortcut('#pick=__proto__'), null);
  assert.equal(readDiscoveryShortcut('#config=1&pick=combined'), null);
});
