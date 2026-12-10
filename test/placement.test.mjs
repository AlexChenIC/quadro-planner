import test from 'node:test';
import assert from 'node:assert/strict';
import { outerSpan, enclosingGrid, checkPlacement, readPlacement, emptyPlacement, wallEvidence } from '../placement.js';
import { defaultProfile, exportProfile, importProfile, profileLink, readProfileLink, evaluateModels } from '../engine.js';
import { models } from '../library.js';
import { DISCOVERY_PRESETS, matchesDiscovery, readDiscoveryShortcut } from '../discovery.js';
import { COMBO_COMPONENTS } from '../furniture-options.js';
import { planCombination } from '../combo.js';

const model = id => models.find(m => m.id === id);
const zone = (length = null, width = null, walls = 0) => ({ length, width, walls });
const check = (dimensions, area) => checkPlacement({ id: 'TEST', dimensions }, area);

test('one end allowance per straight run, with half-size tubes and non-grid projections', () => {
  assert.deepEqual([0.5, 1, 1.5, 2, 2.5, 3].map(outerSpan), [25, 45, 65, 85, 105, 125]);
  assert.deepEqual([25, 45, 85, 86, 125, 125.1].map(enclosingGrid), [0.5, 1, 2, 2.5, 3, 3.5]);
  assert.equal(check([125, 65, 155], zone(3, 1.5)).state, 'match');
  assert.equal(check([125.1, 65, 10], zone(3, 1.5)).state, 'outside');
  assert.deepEqual(check([65, 125, 155], zone(3, 1.5)), {state:'match', label:'转 90° 可放入', rotated:true});
  assert.equal(checkPlacement(model('A0213'), zone(3, 2.5)).state, 'outside');
});

test('a lone length limits the longest side and a lone width limits the narrower one', () => {
  assert.equal(check([45, 200, 30], zone(3)).state, 'outside');
  assert.equal(check([200, 45, 30], zone(null, 1)).state, 'match');
  assert.equal(check([200, 46, 30], zone(null, 1)).state, 'outside');
  assert.equal(check([85, 125, 30], zone(2, 3)).state, 'match');
});

test('wall evidence is model-specific and two adjacent sides must have their own evidence', () => {
  const corner = model('M137'), single = model('M136');
  assert.equal(checkPlacement(corner, zone(3, 2, 2)).state, 'match');
  assert.equal(checkPlacement(corner, zone(3, 2, 1)).state, 'match');
  assert.equal(checkPlacement(single, zone(3, 2, 1)).state, 'match');
  assert.equal(checkPlacement(single, zone(3, 2, 2)).state, 'review');
  assert.equal(wallEvidence(model('A0261')).basis, '厂家墙角设计');
  assert.match(wallEvidence(corner).source, /M137/);
  assert.equal(wallEvidence({...corner, key:'M137-2'}), null);
  assert.equal(checkPlacement({id:'other',dimensions:[200,85,40]}, zone(3,2,2)).state,'outside');
  assert.equal(check(null, zone(3,2,0)).state,'review');
  assert.equal(check(null, zone()).state,'match');
  assert.equal(checkPlacement(COMBO_COMPONENTS.find(m=>m.key==='A0295-stool'), zone(2,2,2)).state,'review');
});

test('a footprint and corner candidate still needs the full obstacle-free rectangle', () => {
  const p = { ...defaultProfile(), placement:zone(3,2,2), ageMonths:15, roomLength:125, roomWidth:85 };
  const m = model('M137');
  assert.equal(checkPlacement(m, p.placement).state,'match');
  const [entry] = evaluateModels([m],p);
  assert.equal(entry.status,'excluded');
  assert.match(entry.reasons.join(' '), /520 × 480 cm/);
});

test('grid and walls travel with family settings, including legacy imports', () => {
  const p = {...defaultProfile(), placement: zone(3, 1.5, 2), saved:['M137'], held:[{key:'A0295-stool',quantity:1}]};
  const link = profileLink(p, 'https://example.com/');
  assert.deepEqual(readProfileLink(new URL(link).hash), p);
  const shortcut = readDiscoveryShortcut('#pick=combined&age=15&placement&gridL=3&gridW=2&walls=2');
  assert.deepEqual(shortcut, { discovery: DISCOVERY_PRESETS.combined, ageMonths: 15, placement: zone(3, 2, 2) });
  assert.throws(() => readDiscoveryShortcut('#pick=combined&placement&gridW=1.25'));
  assert.deepEqual(importProfile(exportProfile(p)), p);
  const old = {...p}; delete old.placement;
  const file = profile => JSON.stringify({format:'quadro-planner',version:1,profile});
  assert.deepEqual(importProfile(file(old)).placement, emptyPlacement());
  const bare = '#config=1&adventure=1&beginner=1&evolution=1';
  assert.deepEqual(readProfileLink(bare).placement, emptyPlacement());
  for (const bad of [zone(0),zone(1.25),zone(21),zone(null,' '),zone(null,null,3)]) {
    assert.throws(()=>importProfile(file({...p,placement:bad})));
  }
  for(const query of ['gridW=-1','gridL=','walls=3','walls=']) assert.throws(()=>readProfileLink(bare+'&'+query));
  assert.throws(()=>readPlacement(null));
});

test('reserving a stool and applying a layout only narrows the residual model choices', () => {
  const all = [...models,...COMBO_COMPONENTS];
  const held = [{key:'A0295-stool',quantity:1}];
  const plan = planCombination(all, defaultProfile().kits, held);
  const candidates = plan.candidates.filter(m=>!m.componentOf && checkPlacement(m,zone(3,2,2)).state==='match');
  assert.ok(candidates.length > 0);
  assert.equal(plan.remaining.reduce((a,b)=>a+b),292);
  const furniture = model('M265');
  assert.deepEqual(furniture.goals,['桌面活动']);
  assert.equal(matchesDiscovery(furniture,DISCOVERY_PRESETS.combined,15),false);
  assert.equal(checkPlacement(furniture,zone(3,2,2)).state,'match');
});
