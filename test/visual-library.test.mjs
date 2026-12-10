import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { drawingGroups } from '../visual-index.js';
import { hasDrawing } from '../visual-data.js';
import { snapshotRows } from '../parts-snapshot.js';

test('every indexed drawing is present in exactly one content-addressed file', async () => {
  const found = new Set();
  for (const [file, ids] of drawingGroups) {
    const bytes = await readFile(new URL('../assets/drawings/' + file, import.meta.url));
    const digest = createHash('sha256').update(bytes).digest('hex');
    assert.equal(file, digest.slice(0, 16) + '.json');
    const group = JSON.parse(bytes);
    assert.deepEqual(Object.keys(group), ids.split(' '));
    for (const id of Object.keys(group)) {
      assert.equal(found.has(id), false, id);
      assert.equal(hasDrawing(id), true, id);
      found.add(id);
    }
  }
  assert.equal(snapshotRows.filter(model => found.has(model.id)).length, 353);
});
