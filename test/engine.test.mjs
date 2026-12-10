import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, evaluateModels, normalizeProfile, exportProfile, importProfile, profileLink, readProfileLink } from '../engine.js';
import { models } from '../library.js';
import { assessDesign } from '../assessment.js';
import { fitsReference, fitsStrict, inventoryFromKits } from '../parts.js';

const model = models.find(row => row.id === 'B0127');
const exactFit = { ...defaultProfile(), ageMonths: 12, roomLength: 633, roomWidth: 525 };
const evaluate = (changes, target = model) => evaluateModels([target], { ...exactFit, ...changes })[0];

test('every edge needs the manufacturer clearance, including after a quarter turn', () => {
  assert.equal(evaluate({}).status, 'match');
  assert.equal(evaluate({ roomLength: 525, roomWidth: 633 }).rotated, true);
  assert.equal(evaluate({ roomLength: 632 }).status, 'excluded');
  assert.match(evaluate({ roomLength: 233, roomWidth: 125 }).reasons[0], /净空不足/);
  assert.equal(evaluate({ clearance: 1, roomLength: 400 }).status, 'excluded');
  assert.equal(evaluate({ roomWidth: null, roomLength: 500 }).status, 'excluded');
  assert.doesNotMatch(evaluate({ roomWidth: null, roomLength: 500 }).reasons[0], /本体放得下/);
});

test('a missing measurement or age is a review, and known mismatches still exclude', () => {
  for (const field of ['ageMonths', 'roomLength', 'roomWidth']) assert.equal(evaluate({ [field]: null }).status, 'review');
  assert.equal(evaluate({}, { ...model, dimensions: null }).status, 'review');
  assert.equal(evaluate({}, { ...model, minMonths: null }).status, 'review');
  assert.equal(evaluate({ ageMonths: 11, roomLength: null }).status, 'excluded');
  assert.equal(evaluate({ ageMonths: 0 }).status, 'excluded');
  assert.equal(evaluate({ kits: { beginner: 1 } }).status, 'excluded');
});

test('only selected activities qualify, and an age mismatch still excludes', () => {
  const other = { ...model, id: 'small', dimensions: [45, 45, 45], goals: ['角色游戏'] };
  const future = { ...model, id: 'future', minMonths: 36 };
  const results = evaluateModels([other, future, model], { ...exactFit, goal: '滑行' });
  assert.deepEqual(results.filter(r => r.status === 'match').map(r => r.model.id), [model.id]);
  assert.match(results.find(r => r.model.id === other.id).reasons[0], /本次选择了/);
  assert.match(results.find(r => r.model.id === future.id).reasons[0], /相差/);
});

test('file and fragment both round-trip Unicode goals, zero inventory, and saved models', () => {
  const profile = normalizeProfile({ ...exactFit, goal: '攀爬跨步', kits: { beginner: 0, adventure: 2, evolution: 1 }, saved: ['B0127', 'A0014', 'B0127'] });
  assert.deepEqual(importProfile(exportProfile(profile)), profile);
  const url = new URL(profileLink(profile, 'https://example.com/planner/?utm=example#saved'));
  assert.equal(url.search, '');
  assert.deepEqual(readProfileLink(url.hash), profile);
  assert.equal(readProfileLink('#saved'), null);
  assert.throws(() => readProfileLink('#config=1&age=15'));
  assert.throws(() => importProfile('{"kits":{}}'));
  assert.throws(() => importProfile(exportProfile(profile).replace('"clearance": 200', '"clearance": -10')));
  assert.throws(() => importProfile(exportProfile(profile).replace('"version": 1', '"version": 99')));
});

test('the 381-model inventory and its strict and mixed-kit subsets agree with the source example', () => {
  const entries = evaluateModels(models, defaultProfile());
  assert.equal(entries.filter(x => x.stock.available).length, 381);
  assert.equal(entries.filter(x => x.stock.strictFits).length, 344);
  assert.deepEqual([1, 2, 3].map(n => entries.filter(x => x.minKitTypes === n).length), [238, 116, 27]);
  assert.deepEqual(['official', 'community', 'legacy'].map(type => entries.filter(x => x.model.sourceType === type).length), [264, 102, 15]);
  assert.equal(new Set(models.map(m => m.key)).size, 381);
  for (const [kit, count] of [['beginner', 29], ['adventure', 42], ['evolution', 229]]) {
    const inventory = inventoryFromKits({ [kit]: 1 });
    assert.equal(models.filter(m => fitsReference(m.bom, inventory)).length, count);
  }
});

test('a manufacturer recipe can be built from different kits, with an identifiable limiting part', () => {
  const record = models.find(m => m.id === 'B0124');
  assert.equal(record.kits.adventure, 2);
  const [entry] = evaluateModels([record], exactFit);
  assert.equal(entry.stock.strictFits, true);
  assert.equal(entry.minKitTypes, 3);
  assert.match(assessDesign(entry, exactFit)[1].text, /平面直角接头差 1 件/);
});

test('relaxed panel matching consumes ordinary panels once; a listed accessory may still need confirmation', () => {
  const inventory = inventoryFromKits({ beginner: 1 });
  const bom = Array(50).fill(0);
  bom[18] = 1;
  assert.equal(fitsReference(bom, inventory), true);
  assert.equal(fitsStrict(bom, inventory), false);
  bom[16] = 1;
  assert.equal(fitsReference(bom, inventory), false);
  const table = models.find(m => m.id === 'B0074');
  const [result] = evaluateModels([table], { ...exactFit, ageMonths: 15, roomLength: 900, roomWidth: 900 });
  assert.equal(result.stock.strictFits, true);
  assert.equal(result.status, 'review');
  assert.match(result.reasons[0], /XS/);
});
