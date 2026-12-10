import { fitsStrict, inventoryFromKits, partNames } from './parts.js';

// Each official model page lists the accessory under “Required Products”.
// Checked the 232 live QUADRO pages in the three-kit snapshot on 2026-12-10.
// Its other 32 official IDs have retired pages. Also checked all 94 additional
// official records that could pass the available kit types at higher quantities
// (93 live pages, one retired). Ordinary panels and bags already counted in the
// reference inventory do not need a separate accessory entry.
const additionalEquipment = new Map([
  ['B0001', ['XS 池内衬', 'large-water-play-table-for-water-and-sand']],
  ['B0024', ['一体式滑梯', 'view-tower-with-integrated-slide']],
  ['B0051', ['XS 池内衬', 'large-water-play-table-with-storage-box']],
  ['B0052', ['XS 池内衬', 'elevated-baby-pool-with-seat-and-shelf']],
  ['B0053', ['XS 池内衬', 'medium-elevated-baby-pool-with-mini-slide']],
  ['B0054', ['XS 池内衬', 'the-cube-stage-with-pool-liner-and-mini-ramp']],
  ['B0055', ['XS 池内衬', 'brilliant-toddler-pool-house-with-slide']],
  // The reference counts zero perforated panels. Page 5 of the manufacturer's
  // https://quadroworld.com/files/designs/B0056.pdf shows them in the sides.
  ['B0056', ['S 号孔板套件', 'hole-panel-playpen-with-tunnel-and-baby-slide']],
  ['B0069', ['XS 池内衬', 'large-sand-water-play-table']],
  ['B0074', ['XS 池内衬', 'sand-water-play-table-with-chair-and-simple-footrest']],
  ['B0081', ['方架布罩', 'cube-cave-with-playhouse']],
  ['B0082', ['方架布罩', 'baby-pavilion-with-baby-slide-and-cube-cover']],
  ['C0058', ['S 号孔板套件', 'sleep-corner-with-baby-step-baby-slide-and-hole-panels']],
  ['C0157', ['2 张 XS 池内衬', 'giant-mud-kitchen-two-basins-workbench-stool-floating-storage-side-open-cube-seating']],
  ['C0161', ['2 张 XS 池内衬', 'giant-mud-kitchen-double-basin-large-workbench-stool-cube-with-seat-storage-floating-large-storage-box-closed']],
]);

function untrackedEquipment(model) {
  const parts = model.externalEquipment ?? [];
  const extra = additionalEquipment.get(model.id);
  return extra ? [...parts, extra[0]] : parts;
}

function completeBom(bom) {
  return Array.isArray(bom) && bom.length === partNames.length &&
    partNames.every((_, i) => Number.isSafeInteger(bom[i]) && bom[i] >= 0) &&
    bom.some(count => count > 0);
}

// Every candidate is a separate choice for ONE more build, including another
// copy of a held design. Only selected copies are debited from the inventory.
export function planCombination(models, kits, held = []) {
  const issues = [];
  let required = Array(partNames.length).fill(0);
  let inventory;
  try {
    inventory = inventoryFromKits(kits);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    inventory = Array(partNames.length).fill(0);
    issues.push({ code: 'invalid-kits', key: null, message: error.message });
  }
  const validInventory = issues.length === 0;
  const byKey = new Map(models.map(model => [model.key ?? model.id, model]));
  const selected = new Map();
  for (const entry of held) {
    const key = entry?.key;
    const quantity = entry?.quantity;
    const previous = selected.get(key) ?? 0;
    if (!Number.isSafeInteger(quantity) || quantity <= 0 || quantity > Number.MAX_SAFE_INTEGER - previous) {
      issues.push({ code: 'invalid-quantity', key, message: `${key ?? '所选方案'} 的搭建数量无效，请重新选择。` });
      continue;
    }
    selected.set(key, previous + quantity);
  }

  const resolved = [];
  const unknownKeys = [];
  for (const [key, quantity] of selected) {
    const model = byKey.get(key) ?? null;
    resolved.push({ key, quantity, model });
    if (!model) {
      unknownKeys.push(key);
      issues.push({ code: 'unknown-model', key, message: `当前方案库没有 ${key}，请加载完整方案库或移除该项。` });
      continue;
    }
    if (!completeBom(model.bom)) {
      issues.push({ code: 'invalid-bom', key, message: `${key} 缺少完整的 ${partNames.length} 类零件清单。` });
      continue;
    }
    const equipment = untrackedEquipment(model);
    if (equipment.length) {
      const official = additionalEquipment.get(model.id);
      const sourceUrl = official ? `https://quadroworld.com/en/designs/${model.id.toLowerCase()}/${official[1]}` : model.url;
      issues.push({ code: 'untracked-equipment', key, message: `${key} 每搭一组另需${equipment.join('、')}，套装清单无法核实这些配件。`, sourceUrl });
    }
    const totals = model.bom.map((count, i) => required[i] + count * quantity);
    if (!totals.every(Number.isSafeInteger)) {
      issues.push({ code: 'invalid-quantity', key, message: `${key} 的搭建数量过大，请重新选择。` });
      continue;
    }
    required = totals;
  }

  const used = required.map((count, i) => Math.min(count, inventory[i]));
  const remaining = inventory.map((count, i) => count - used[i]);
  const missing = [];
  if (validInventory) {
    required.forEach((count, index) => {
      const owned = inventory[index];
      if (count > owned) missing.push({ index, name: partNames[index], required: count, owned, shortage: count - owned });
    });
  }
  if (missing.length) {
    issues.push({ code: 'missing-parts', key: null, message: `保留方案合计有 ${missing.length} 类零件数量不足。` });
  }
  const ok = issues.length === 0;
  const candidates = ok ? models.filter(model => completeBom(model.bom) &&
    !untrackedEquipment(model).length && fitsStrict(model.bom, remaining)) : [];
  return { ok, held: resolved, candidates, inventory, required, used, remaining, missing, unknownKeys, issues };
}
