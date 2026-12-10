import { assessParts, fitsReference, inventoryFromKits } from './parts.js';
import { normalizeDiscovery, isValidDiscovery, setDiscoveryParams, discoveryFromParams, getPlayActivities } from './discovery.js';
import { emptyPlacement, readPlacement, placementFromParams, placementActive, checkPlacement } from './placement.js';

// The room is the entire clear rectangle, measured between obstacles.
export const MIN_CLEARANCE_CM = 200;
export const KITS = Object.freeze({ adventure: 'Adventure', beginner: 'Beginner', evolution: 'Evolution' });
export const GOALS = Object.freeze(['爬行钻洞', '扶站扶走', '攀爬跨步', '滑行', '桌面活动', '角色游戏', '球类游戏', '乘骑推行']);

export function defaultProfile() {
  return {
    ageMonths: null, roomLength: null, roomWidth: null, clearance: MIN_CLEARANCE_CM,
    kits: { adventure: 1, beginner: 1, evolution: 1 }, goal: '', saved: [], held: [],
    discovery: normalizeDiscovery(), placement: emptyPlacement()
  };
}

function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function numberInRange(value, min, max, integer = false) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max || (integer && !Number.isInteger(number))) return null;
  return number;
}

// Keep unresolved catalog keys so an offline browser cannot silently release their parts.
function normalizeHeld(value) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('组合清单需要逐项列出模型编号和数量。');
  const counts = new Map();
  for (const item of value) {
    if (!isRecord(item) || typeof item.key !== 'string' || !/^(?:[ABC]\d{4}|M(?:ALT)?\d{1,5})(?:-(?:\d{1,2}|stool|desk|table))?$/.test(item.key)) {
      throw new Error('组合清单中的模型编号无法识别。');
    }
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) {
      throw new Error('每款保留数量应是 1 至 99 的整数。');
    }
    const total = (counts.get(item.key) ?? 0) + item.quantity;
    if (total > 99) throw new Error('同一模型的保留数量超过 99。');
    counts.set(item.key, total);
  }
  return Array.from(counts, ([key, quantity]) => ({ key, quantity }));
}

export function normalizeProfile(value) {
  const profile = defaultProfile();
  if (!isRecord(value)) return profile;
  profile.ageMonths = numberInRange(value.ageMonths, 0, 1200, true);
  profile.roomLength = numberInRange(value.roomLength, 0.1, 100000);
  profile.roomWidth = numberInRange(value.roomWidth, 0.1, 100000);
  profile.clearance = numberInRange(value.clearance, MIN_CLEARANCE_CM, 10000) ?? MIN_CLEARANCE_CM;
  if (isRecord(value.kits)) {
    for (const key of Object.keys(KITS)) profile.kits[key] = numberInRange(value.kits[key], 0, 99, true) ?? 0;
  }
  if (GOALS.includes(value.goal)) profile.goal = value.goal;
  profile.discovery = normalizeDiscovery(value.discovery);
  profile.placement = readPlacement(value.placement);
  profile.held = normalizeHeld(value.held);
  if (Array.isArray(value.saved)) {
    profile.saved = [...new Set(value.saved.filter(id => typeof id === 'string' && /^[a-z\d_-]{1,80}$/i.test(id)))].slice(0, 1000);
  }
  return profile;
}

export function exportProfile(profile) {
  return JSON.stringify({ format: 'quadro-planner', version: 1, profile: normalizeProfile(profile) }, null, 2);
}

export function importProfile(text) {
  if (typeof text !== 'string' || text.length > 200000) throw new Error('配置文件过大或格式无效。');
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('无法读取 JSON，请选择搭建手册导出的配置。'); }
  if (data?.format !== 'quadro-planner' || data?.version !== 1 || !isRecord(data.profile) || !isRecord(data.profile.kits)) {
    throw new Error('无法识别这份配置，请选择搭建手册导出的文件。');
  }
  for (const [key, min, max, integer] of [
    ['ageMonths', 0, 1200, true], ['roomLength', 0.1, 100000, false],
    ['roomWidth', 0.1, 100000, false], ['clearance', MIN_CLEARANCE_CM, 10000, false]
  ]) {
    const value = data.profile[key];
    if (value != null && numberInRange(value, min, max, integer) === null) throw new Error('配置中有无效的月龄、房间尺寸或预留距离。');
  }
  for (const [key, quantity] of Object.entries(data.profile.kits)) {
    if (!Object.hasOwn(KITS, key) || numberInRange(quantity, 0, 99, true) === null) throw new Error('配置中的套装或数量无法识别。');
  }
  if ((data.profile.goal && !GOALS.includes(data.profile.goal)) || (data.profile.saved != null && !Array.isArray(data.profile.saved))) {
    throw new Error('配置中的活动目标或收藏格式无效。');
  }
  if (Object.hasOwn(data.profile, 'discovery') && !isValidDiscovery(data.profile.discovery)) {
    throw new Error('配置中的筛选条件无法识别。');
  }
  return normalizeProfile(data.profile);
}

export function profileLink(profile, pageURL = location.href) {
  const url = new URL(pageURL);
  const data = normalizeProfile(profile);
  const params = new URLSearchParams({ config: '1' });
  for (const [kit, count] of Object.entries(data.kits)) params.set(kit, count);
  if (data.ageMonths != null) params.set('age', data.ageMonths);
  if (data.roomLength != null) params.set('length', data.roomLength);
  if (data.roomWidth != null) params.set('width', data.roomWidth);
  if (data.placement.length != null) params.set('gridL', data.placement.length);
  if (data.placement.width != null) params.set('gridW', data.placement.width);
  if (data.placement.walls) params.set('walls', data.placement.walls);
  if (data.clearance !== MIN_CLEARANCE_CM) params.set('clearance', data.clearance);
  if (data.goal) params.set('goal', data.goal);
  if (data.saved.length) params.set('saved', data.saved.join(','));
  if (data.held.length) {
    params.set('held', data.held.map(({ key, quantity }) => key + '~' + quantity).join(','));
    params.set('view', 'combo');
  }
  setDiscoveryParams(params, data.discovery);
  url.search = '';
  url.hash = params.toString();
  return url.href;
}

export function readProfileLink(hash = location.hash) {
  if (!hash.startsWith('#config=')) return null;
  const params = new URLSearchParams(hash.slice(1));
  if (params.get('config') !== '1' || !Object.keys(KITS).every(kit => params.has(kit))) {
    throw new Error('配置链接不完整或版本无法识别。');
  }
  const kits = Object.fromEntries(Object.keys(KITS).map(kit => [kit, params.get(kit)]));
  const heldParam = params.get('held');
  const held = heldParam == null ? [] : heldParam.split(',').map(item => {
    const match = /^([^~]+)~([1-9]\d?)$/.exec(item);
    if (!match) throw new Error('链接中的组合清单格式有误。');
    return { key: match[1], quantity: Number(match[2]) };
  });
  const profile = {
    kits, ageMonths: params.get('age'), roomLength: params.get('length'), roomWidth: params.get('width'),
    clearance: params.get('clearance'), goal: params.get('goal'), saved: (params.get('saved') ?? '').split(',').filter(Boolean),
    discovery: discoveryFromParams(params), held,
    placement: placementFromParams(params)
  };
  return importProfile(JSON.stringify({ format: 'quadro-planner', version: 1, profile }));
}

function stockContext(kits) {
  const series = Object.keys(KITS).filter(key => kits[key] > 0);
  const subsets = [];
  for (let mask = 1; mask < 2 ** series.length; mask++) {
    const keys = series.filter((_, i) => mask & (1 << i));
    const selected = Object.fromEntries(keys.map(key => [key, kits[key]]));
    subsets.push({ keys, inventory: inventoryFromKits(selected) });
  }
  subsets.sort((a, b) => a.keys.length - b.keys.length);
  return { inventory: inventoryFromKits(kits), subsets };
}

function checkModel(model, profile, context) {
  const exclusions = [];
  const unknowns = [];
  const confirmed = [];
  const stock = assessParts(model, context.inventory);
  stock.available = stock.referenceFits;
  const kitOptions = [];
  if (!stock.available) {
    exclusions.push(`按参考规则仍缺 ${stock.referenceMissingTotal} 件，详见用料表`);
  } else {
    if (!stock.strictFits) unknowns.push(`有 ${stock.missing.length} 类配件需补齐或核对替代规则`);
    else confirmed.push('已登记的零件逐项数量足够');
    for (const { keys, inventory } of context.subsets) {
      if (kitOptions.length && keys.length > kitOptions[0].length) break;
      if (fitsReference(model.bom, inventory)) kitOptions.push(keys);
    }
  }
  if (model.extra) unknowns.push(model.extra);
  if (model.minMonths == null) unknowns.push('起始月龄待原图纸确认');
  else if (model.ageSource !== 'manufacturer') unknowns.push('月龄来自参考目录，需要进一步核对');
  const ageLabel = model.ageSource === 'manufacturer' ? '官方' : '参考目录';
  if (profile.ageMonths == null) {
    unknowns.push('填写孩子的月龄后可核对年龄');
  } else if (model.minMonths != null && model.minMonths > profile.ageMonths) {
    exclusions.push(`${ageLabel}从 ${model.minMonths} 个月起，目前相差 ${model.minMonths - profile.ageMonths} 个月`);
  } else if (model.maxMonths != null && profile.ageMonths > model.maxMonths) {
    exclusions.push('已超过模型标示的年龄范围');
  } else if (model.minMonths != null) {
    confirmed.push(`已达到${ageLabel}起始月龄（${model.minMonths} 个月）`);
  }
  let rotated = false;
  if (!model.dimensions) {
    unknowns.push('请查官方图纸确认整组占地');
  } else {
    const [length, width] = model.dimensions;
    const neededL = length + 2 * profile.clearance;
    const neededW = width + 2 * profile.clearance;
    const fits = (a, b) => (profile.roomLength == null || a <= profile.roomLength) && (profile.roomWidth == null || b <= profile.roomWidth);
    rotated = !fits(neededL, neededW) && fits(neededW, neededL);
    if (!fits(neededL, neededW) && !rotated) {
      const bodyFits = fits(length, width) || fits(width, length);
      const bodyFitsBoth = bodyFits && profile.roomLength != null && profile.roomWidth != null;
      if (!bodyFits) exclusions.push(`本体超出可用空间（${length} × ${width} cm）`);
      else exclusions.push(`${bodyFitsBoth ? '本体放得下，' : ''}四周净空不足（需 ${neededL} × ${neededW} cm）`);
    } else if (profile.roomLength == null || profile.roomWidth == null) {
      unknowns.push(`补全房间净尺寸，核对 ${neededL} × ${neededW} cm 所需空间`);
    } else {
      confirmed.push(`${rotated ? '旋转 90° 后，' : ''}四周可各留 ${profile.clearance} cm`);
    }
  }
  const placement = placementActive(profile.placement) ? checkPlacement(model, profile.placement) : null;
  if (placement?.state === 'outside') exclusions.push('模型本体超出所选横杆格数上限');
  else if (placement?.state === 'review') unknowns.push(placement.label);
  else if (placement) {
    confirmed.push(placement.label);
    if (profile.placement.walls) unknowns.push('已按图纸初选朝向，需在现场核对墙侧净距、入口与照看位置');
  }
  if (profile.goal) {
    const activities = getPlayActivities(model);
    if (activities.includes(profile.goal)) confirmed.push(`可练习「${profile.goal}」`);
    else exclusions.push(`本次选择了「${profile.goal}」，该模型登记的活动为${activities.join('、') || '待核对'}`);
  }
  const minKitTypes = kitOptions[0]?.length ?? null;
  // Rank rich routes within each suitability group. This score measures browsing interest only.
  const score = (model.focus ? 32 : 0) + (minKitTypes ?? 0) * 7
    + Math.min(model.activityCount ?? 0, 3) * 7 + Math.min(model.features?.length ?? 0, 4) * 3
    + (model.ageSource === 'manufacturer' ? 8 : 0) + (stock.strictFits ? 12 : 0);
  return { model, stock, minKitTypes, kitOptions, score, status: exclusions.length ? 'excluded' : unknowns.length ? 'review' : 'match', reasons: [...exclusions, ...unknowns, ...confirmed], rotated, placement };
}

export function evaluateModels(models, rawProfile) {
  const profile = normalizeProfile(rawProfile);
  const priority = { match: 0, review: 1, excluded: 2 };
  const context = stockContext(profile.kits);
  return models.map(model => checkModel(model, profile, context)).sort((a, b) =>
    Number(b.stock.available) - Number(a.stock.available)
    || priority[a.status] - priority[b.status] || b.score - a.score
    || a.model.id.localeCompare(b.model.id, 'en', { numeric: true }));
}
