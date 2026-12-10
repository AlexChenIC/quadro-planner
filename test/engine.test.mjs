import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultProfile, evaluateModels, normalizeProfile, exportProfile, importProfile, profileLink, readProfileLink } from '../engine.js';

const model = {
  id: 'B0127', kits: { beginner: 1, adventure: 1 }, minMonths: 12,
  dimensions: [233, 125, 85], goals: ['攀爬跨步', '滑行']
};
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
