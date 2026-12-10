import { getSlideEvidence } from './slide-evidence.js';
import { placementFromParams } from './placement.js';

export { getSlideEvidence };

const combined = Object.freeze({ complexity: 'advanced', slide: 'any', minActivities: 2, age: 'within', movementOnly: true });
export const DISCOVERY_PRESETS = Object.freeze({
  combined,
  slide: Object.freeze({ ...combined, slide: 'yes' }),
  all: Object.freeze({ complexity: 'all', slide: 'any', minActivities: 0, age: 'all', movementOnly: false })
});

const options = {
  complexity: ['all', 'advanced', 'complex'],
  slide: ['any', 'yes', 'no'],
  minActivities: [0, 2, 3],
  age: ['all', 'within'],
  movementOnly: [true, false]
};
const minimumPieces = { all: 0, advanced: 75, complex: 150 };

export function isValidDiscovery(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.entries(options).every(([key, choices]) => choices.includes(value[key]));
}

export function normalizeDiscovery(value) {
  if (!isValidDiscovery(value)) return { ...combined };
  return Object.fromEntries(Object.keys(options).map(key => [key, value[key]]));
}

export function getPlayActivities(model) {
  const activities = new Set(model.goals ?? []);
  // An incline can be a climbing surface. Count sliding only with model-specific evidence.
  if (getSlideEvidence(model).state === 'yes') activities.add('滑行');
  else activities.delete('滑行');
  return [...activities];
}

export function matchesDiscovery(model, discovery, ageMonths) {
  const threshold = minimumPieces[discovery.complexity];
  if (threshold && !(model.structuralCount >= threshold)) return false;
  if (discovery.age === 'within' && ageMonths != null) {
    if (model.minMonths == null || ageMonths < model.minMonths || (model.maxMonths != null && ageMonths > model.maxMonths)) return false;
  }
  if (discovery.slide !== 'any' && discovery.slide !== getSlideEvidence(model).state) return false;
  if (!discovery.movementOnly && discovery.minActivities === 0) return true;
  const activities = getPlayActivities(model);
  if (discovery.movementOnly && !activities.some(activity => ['攀爬跨步', '滑行', '扶站扶走'].includes(activity))) return false;
  return activities.length >= discovery.minActivities;
}

export function setDiscoveryParams(params, discovery) {
  const preset = Object.entries(DISCOVERY_PRESETS).find(([, candidate]) =>
    Object.keys(options).every(key => candidate[key] === discovery[key]));
  if (preset) {
    params.set('pick', preset[0]);
    return;
  }
  params.set('pick', 'custom');
  params.set('level', discovery.complexity);
  params.set('slide', discovery.slide);
  params.set('plays', discovery.minActivities);
  params.set('ageMode', discovery.age);
  params.set('move', discovery.movementOnly ? '1' : '0');
}

export function discoveryFromParams(params) {
  const pick = params.get('pick');
  if (pick === null) return { ...combined }; // Version 1 links predate discovery filters.
  if (Object.hasOwn(DISCOVERY_PRESETS, pick)) return { ...DISCOVERY_PRESETS[pick] };
  if (pick === 'custom') {
    const plays = params.get('plays');
    const move = params.get('move');
    const value = { complexity: params.get('level'), slide: params.get('slide'),
      minActivities: /^[023]$/.test(plays ?? '') ? Number(plays) : null, age: params.get('ageMode'),
      movementOnly: move === '1' ? true : move === '0' ? false : null };
    if (isValidDiscovery(value)) return value;
  }
  throw new Error('链接中的筛选条件无法识别。');
}

export function readDiscoveryShortcut(hash) {
  if (!hash.startsWith('#pick=')) return null;
  const params = new URLSearchParams(hash.slice(1));
  const pick = params.get('pick');
  if (pick !== 'custom' && !Object.hasOwn(DISCOVERY_PRESETS, pick)) return null;
  const age = params.get('age');
  const shortcut = { discovery: discoveryFromParams(params),
    ageMonths: age != null && /^\d{1,4}$/.test(age) && Number(age) <= 1200 ? Number(age) : null };
  if (params.has('placement') && ['gridL', 'gridW', 'walls'].some(key => params.has(key))) {
    shortcut.placement = placementFromParams(params);
  }
  return shortcut;
}
