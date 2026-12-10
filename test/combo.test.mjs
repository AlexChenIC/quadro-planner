import test from 'node:test';
import assert from 'node:assert/strict';
import { planCombination } from '../combo.js';
import { models } from '../library.js';
import { fitsReference, inventoryFromKits, partNames } from '../parts.js';

const kits = { adventure: 1, beginner: 1, evolution: 1 };
const sum = counts => counts.reduce((total, count) => total + count, 0);
const hold = (key, quantity = 1) => ({ key, quantity });
const get = key => models.find(model => model.key === key);
const plan = (...held) => planCombination(models, kits, held);
function bill(parts) {
  return Object.assign(Array(partNames.length).fill(0), parts);
}

test('one desk and two identical chairs reserve each part three builds require', () => {
  const { ok, inventory, held, required, used, remaining, candidates } = plan(hold('M35'), hold('M48'), hold('M35'));
  assert.equal(ok, true);
  assert.deepEqual(held.map(({ key, quantity }) => [key, quantity]), [['M35', 2], ['M48', 1]]);
  assert.deepEqual(required, get('M48').bom.map((n, i) => n + 2 * get('M35').bom[i]));
  assert.deepEqual(used, required);
  assert.deepEqual(remaining, inventory.map((count, i) => count - used[i]));
  assert.deepEqual([sum(inventory), sum(used), sum(remaining), candidates.length], [314, 96, 218, 11]);
  for (const candidate of candidates) {
    assert.ok(candidate.bom.every((count, i) => count + required[i] <= inventory[i]));
    assert.equal(plan(hold('M35', 2), hold('M48'), hold(candidate.key)).ok, true);
  }
  assert.ok(plan(hold('M48'), hold('M35')).candidates.includes(get('M35')));
  const drawingTable = plan(hold('A0296'), hold('M36', 2));
  assert.deepEqual([drawingTable.ok, sum(drawingTable.used), drawingTable.candidates.length], [true, 204, 51]);
});

test('two individually buildable designs can exhaust three specific components together', () => {
  assert.equal(plan(hold('B0062')).candidates.length, 83);
  assert.equal(plan(hold('B0070')).ok, true);
  assert.ok(!plan(hold('B0062')).candidates.includes(get('B0070')));
  const both = plan(hold('B0062'), hold('B0070'));
  assert.equal(both.ok, false);
  assert.deepEqual(both.candidates, []);
  assert.deepEqual(both.missing.map(({ index, required, owned, shortage }) => [index, required, owned, shortage]),
    [[2, 27, 22, 5], [4, 26, 20, 6], [12, 123, 113, 10]]);
  assert.ok(both.issues.some(issue => issue.code === 'missing-parts'));
  assert.ok(both.remaining.every((count, i) => count >= 0 && count + both.used[i] === both.inventory[i]));
  assert.equal(both.used[12], 113);
  assert.equal(both.remaining[12], 0);
});

test('missing accessories and alternate panels never pass exact simultaneous matching', () => {
  const inventory = inventoryFromKits(kits);
  for (const index of [18, 19, 24, 26, 28, 31, 35, 41]) {
    const model = { id: 'TEST', bom: bill({ [index]: 1 }) };
    assert.equal(fitsReference(model.bom, inventory), true);
    assert.deepEqual(planCombination([model], kits).candidates, []);
    const result = planCombination([model], kits, [hold('TEST')]);
    assert.equal(result.ok, false);
    assert.equal(result.missing[0].name, partNames[index]);
  }
});

test('untracked equipment blocks the affected build, age guidance remains independent', () => {
  const independent = { id: 'TABLE', extra: '起始月龄待核实', bom: bill({ 12: 1 }) };
  const swing = { id: 'SWING', externalEquipment: ['秋千'], bom: bill({ 12: 1 }) };
  const rows = [get('B0024'), get('B0074'), swing, independent];
  assert.deepEqual(planCombination(rows, kits).candidates, [independent]);
  for (const [model, label] of [[rows[0], '一体式滑梯'], [rows[1], 'XS 池内衬'], [swing, '秋千']]) {
    const result = planCombination(rows, kits, [hold(model.id)]);
    assert.equal(result.ok, false);
    assert.deepEqual(result.candidates, []);
    assert.ok(result.issues.some(issue => issue.code === 'untracked-equipment' && issue.message.includes(label)));
    assert.deepEqual(result.required, model.bom);
  }
});

test('model-specific product requirements detect catalog omissions without excluding ordinary panel builds', () => {
  for (const id of ['B0001', 'B0051', 'B0052', 'B0053', 'B0054', 'B0055', 'B0074', 'B0056']) {
    const result = plan(hold(id));
    const issue = result.issues.find(item => item.code === 'untracked-equipment');
    assert.ok(issue.message.includes(id === 'B0056' ? '孔板套件' : 'XS 池内衬'));
    assert.ok(issue.sourceUrl.startsWith(`https://quadroworld.com/en/designs/${id.toLowerCase()}/`));
    assert.deepEqual(result.candidates, []);
  }
  for (const id of ['A0197', 'A0198', 'A0207', 'B0018', 'B0019', 'B0029']) {
    const result = plan(hold(id));
    assert.ok(result.missing.some(line => line.index === 31 && line.name === '布袋'));
    assert.ok(!result.issues.some(item => item.code === 'untracked-equipment'));
  }
  for (const id of ['A0078', 'C0105', 'C0139']) assert.equal(plan(hold(id)).ok, true);
});

test('full-catalog designs also retain model-specific, per-build accessory requirements', () => {
  for (const [id, label] of [['B0069', 'XS 池内衬'], ['B0081', '方架布罩'], ['B0082', '方架布罩'],
    ['C0058', 'S 号孔板套件'], ['C0157', '2 张 XS 池内衬'], ['C0161', '2 张 XS 池内衬']]) {
    const model = { id, bom: bill({ 12: 1 }) };
    const result = planCombination([model], { evolution: 3 }, [hold(id, 2)]);
    assert.ok(result.issues.some(issue => issue.code === 'untracked-equipment' && issue.message.includes(label)));
    assert.deepEqual(result.candidates, []);
  }
});

test('the 381-record catalog yields 322 exact candidates; empty inventory grants none', () => {
  assert.equal(plan().candidates.length, 322);
  const empty = planCombination(models, {});
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.candidates, []);
  const invalid = planCombination(models, { beginner: -1 }, [hold('M35')]);
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.candidates, []);
  assert.ok(invalid.issues.some(issue => issue.code === 'invalid-kits'));
});

test('unknown keys and incomplete or empty part lists block additional builds', () => {
  const complete = { id: 'OK', bom: bill({ 12: 1 }) };
  const hole = bill({ 12: 1 });
  delete hole[40];
  const invalid = [undefined, [], [1], bill({}), hole, bill({ 1: -1 }), bill({ 2: 1.5 }), bill({ 3: NaN }), bill({ 2: '1' })];
  for (const bom of invalid) {
    const rows = [complete, { id: 'NO-BOM', bom }];
    assert.deepEqual(planCombination(rows, kits).candidates, [complete]);
    const result = planCombination(rows, kits, [hold('NO-BOM')]);
    assert.equal(result.ok, false);
    assert.deepEqual(result.candidates, []);
    assert.ok(result.issues.some(issue => issue.code === 'invalid-bom'));
  }
  const restored = planCombination([complete], kits, [hold('OK'), hold('M565-2', 2)]);
  assert.deepEqual(restored.unknownKeys, ['M565-2']);
  assert.deepEqual(restored.held[1], { key: 'M565-2', quantity: 2, model: null });
  assert.deepEqual(restored.used, complete.bom);
  assert.deepEqual(restored.candidates, []);
});

test('keys distinguish two catalog entries with the same model ID', () => {
  const primary = { id: 'M565', key: 'M565', bom: bill({ 9: 2 }) };
  const other = { id: 'M565', key: 'M565-2', bom: bill({ 12: 7 }) };
  const result = planCombination([primary, other], kits, [hold(other.key, 2), hold(primary.key)]);
  assert.deepEqual(result.used, bill({ 9: 2, 12: 14 }));
  assert.deepEqual(result.held.map(row => row.model), [other, primary]);
});

test('invalid copy counts never restore parts or offer candidates', () => {
  for (const count of [0, -1, 0.5, '2', null, NaN, Number.MAX_SAFE_INTEGER]) {
    const bad = plan(hold('M35'), hold('M48', count));
    assert.equal(bad.ok, false);
    assert.deepEqual(bad.candidates, []);
    assert.deepEqual(bad.used, get('M35').bom);
    assert.ok(bad.issues.some(issue => issue.code === 'invalid-quantity'));
  }
});
