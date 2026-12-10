import test from 'node:test';
import assert from 'node:assert/strict';
import { COMBO_COMPONENTS, FURNITURE_OPTIONS } from '../furniture-options.js';
import { models } from '../library.js';
import { planCombination } from '../combo.js';
import { defaultProfile } from '../engine.js';
import { matchesDiscovery, DISCOVERY_PRESETS } from '../discovery.js';

const catalog = [...models, ...COMBO_COMPONENTS];
const model = key => catalog.find(row => row.key === key);
const reserve = (...keys) => planCombination(catalog, defaultProfile().kits, keys.map(key => ({ key, quantity: 1 })));

test('furniture shortcuts resolve to unique models or documented standalone components', () => {
  const keys = FURNITURE_OPTIONS.map(option => option.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const key of keys) assert.ok(model(key));
  assert.equal(models.some(row => row.componentOf), false);
  for (const row of COMBO_COMPONENTS) {
    assert.ok(model(row.componentOf));
    assert.match(row.instructions, /\.pdf#page=\d+$/);
    assert.equal(row.minMonths, null);
    assert.equal(row.structuralCount, row.bom.reduce((a, b) => a + b, 0));
  }
});

test('desk and stool reconcile per part to the full A0295 model', () => {
  const stool = model('A0295-stool'), desk = model('A0295-desk');
  assert.equal(stool.structuralCount, 22);
  assert.equal(desk.structuralCount, 125);
  assert.deepEqual(desk.bom.map((n, i) => n + stool.bom[i]), model('A0295').bom);
  assert.deepEqual(reserve(stool.key, desk.key).remaining, reserve('A0295').remaining);
  const remaining = reserve(stool.key).candidates.filter(row => !row.componentOf && matchesDiscovery(row, DISCOVERY_PRESETS.slide, 15));
  assert.ok(remaining.includes(model('B0124')));
});

test('a standalone A0169 table does not debit its separate chair', () => {
  const table = model('A0169-table');
  const chair = { 1: 2, 2: 2, 5: 6, 9: 6, 12: 7, 16: 1 };
  assert.equal(table.structuralCount, 51);
  assert.deepEqual(table.bom.map((n, i) => n + (chair[i] ?? 0)), model('A0169').bom);
  assert.equal(reserve(table.key, 'A0295-stool').remaining.reduce((a, b) => a + b, 0), 241);
});
