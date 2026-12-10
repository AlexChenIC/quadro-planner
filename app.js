import { models as snapshot, loadLibrary } from './library.js';
import { DISCOVERY_PRESETS, normalizeDiscovery, matchesDiscovery, getPlayActivities, getSlideEvidence, readDiscoveryShortcut } from './discovery.js';
import { planCombination } from './combo.js';
import { createComboPanel } from './combo-ui.js';
import { COMBO_COMPONENTS } from './furniture-options.js';
import { assessDesign } from './assessment.js';
import { hasModelGeometry, renderModelPreview } from './visuals.js';
import { MAX_GRID, outerSpan, enclosingGrid, emptyPlacement, placementActive, placementSummary, checkPlacement, wallEvidence, wallNames } from './placement.js';
import { KITS, GOALS, defaultProfile, normalizeProfile, evaluateModels, exportProfile, importProfile, profileLink, readProfileLink } from './engine.js';

const $ = (selector) => document.querySelector(selector);
const localKey = 'quadro-planner.profile.v1';
const publicPage = 'https://quadro-alice.vercel.app/';
const safetyManual = 'https://quadroworld.com/files/manuals/Sicherheitsanweisung.pdf#page=17';
const statusNames = { match: '条件匹配', review: '待核对', excluded: '条件不符' };
const sourceNames = { official: '官方方案', community: '社区方案', legacy: '软件模型' };
const batchSize = 18;
const viewBackgrounds = ['#edf1e4', '#eee9dd', '#e7eef0', '#f4eadf'];
const iconPaths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
  compare: '<path d="M4 5h6v14H4zm10 0h6v14h-6z"/>',
  settings: '<path d="M4 7h7m5 0h4M4 17h3m5 0h8"/><circle cx="13.5" cy="7" r="2.5"/><circle cx="9.5" cy="17" r="2.5"/>',
  filter: '<path d="M3 5h18M6 12h12m-9 7h6"/>',
  down: '<path d="M12 4v15m-6-6 6 6 6-6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  external: '<path d="M14 4h6v6m0-6-10 10M10 6H5v13h13v-5"/>',
  bookmark: '<path d="M6 4.5a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v16l-6-4-6 4z"/>',
  sort: '<path d="M4 6h12M4 11h8m-8 5h4m10-6v10m-3-3 3 3 3-3"/>',
  right: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  size: '<rect x="3" y="6" width="18" height="12" rx="1"/><path d="M7 6v4m4-4v3m4-3v4"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  link: '<path d="m10 14 4-4m-5 5-1.5 1.5a3.5 3.5 0 1 1-5-5L7 8a3.5 3.5 0 0 1 5 0m0 8a3.5 3.5 0 0 0 5 0l3.5-3.5a3.5 3.5 0 0 0-5-5L14 9"/>',
  upload: '<path d="M4 15v4h16v-4M12 15V4m-5 5 5-5 5 5"/>',
  download: '<path d="M4 16v4h16v-4M12 4v11m-5-5 5 5 5-5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zm-9 10 9 5 9-5m-18 5 9 5 9-5"/>'
};
function element(tag, className = '', content = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== '') node.textContent = content;
  return node;
}
function paintIcon(node, name) {
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + iconPaths[name] + '</svg>';
  return node;
}
function icon(name) {
  const node = element('span');
  node.dataset.icon = name;
  return paintIcon(node, name);
}
function button(label, className, handler) {
  const node = element('button', className, label);
  node.type = 'button';
  node.addEventListener('click', handler);
  return node;
}
function externalLink(label, url, className = '') {
  const link = element('a', className, label);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noreferrer';
  link.append(icon('external'));
  return link;
}
document.querySelectorAll('[data-icon]').forEach(node => paintIcon(node, node.dataset.icon));

let profile = defaultProfile();
let hadLocal = false;
let allowStorage = true;
let models = snapshot;
let fullLibrary = false;
let loading = false;
let loadFailed = false;
let view = 'stock';
let comboStep = 'edit';
let showExcluded = false;
let placementBucket = 'match';
let mixSelection = 0;
let take = batchSize;
let entries = [];
let entryLookup = new Map();
let modelRevision = 0;
let cacheKey = '';
let comboCache;
let comboCacheKey = '';
let comboModels;
let comboRevision = -1;
let comboPanel;
let pendingSuggestion = '';
let compareKeys = [];
let toastTimer;
let detailId = null;
let routeModel = '';
let awaitingConfig = false;
const canLoadRemote = !location.hostname.endsWith('claudeusercontent.com') && location.protocol !== 'file:';
const inputMap = { '#age-input': 'ageMonths', '#quick-age-input': 'ageMonths', '#length-input': 'roomLength', '#width-input': 'roomWidth' };
function notice(message) {
  const area = $('#storage-note');
  area.hidden = false;
  area.textContent = message;
}
function notify(message) {
  const node = $('#toast');
  node.textContent = message;
  node.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { node.hidden = true; }, 2500);
}
function save() {
  hadLocal = true;
  if (!allowStorage) return;
  try { localStorage.setItem(localKey, exportProfile(profile)); }
  catch {
    allowStorage = false;
    notice('当前浏览器无法保存配置。可在「家庭配置」中复制链接或导出 JSON。');
  }
}
try {
  const raw = localStorage.getItem(localKey);
  if (raw) { profile = importProfile(raw); hadLocal = true; }
} catch {
  notice('当前浏览器未能读取已有配置。可从「家庭配置」导入一份快照。');
}
function modelHash(id) { return '#model=' + encodeURIComponent(id); }
function setLocalHash(hash, push = false, model = false) {
  try {
    const url = location.href.split('#')[0] + hash;
    if (push) history.pushState(model ? { qpModel: true } : null, '', url);
    else history.replaceState(null, '', url);
  } catch { /* Sandboxed Artifact frames can still display the model locally. */ }
}
function applyDiscoveryShortcut() {
  let shortcut;
  try { shortcut = readDiscoveryShortcut(location.hash); }
  catch (error) { notice(error.message); return; }
  if (!shortcut) return;
  profile.discovery = normalizeDiscovery(shortcut.discovery);
  if (shortcut.placement) { profile.placement = shortcut.placement; placementBucket = 'match'; }
  if (profile.ageMonths == null && shortcut.ageMonths != null) profile.ageMonths = shortcut.ageMonths;
  view = 'stock'; take = batchSize; showExcluded = false;
  clearViewSelections(); save(); syncInputs(); render();
  setLocalHash(routeModel ? modelHash(routeModel) : shortcut.placement ? '#placement' : '#library');
  if (!routeModel && !shortcut.placement) $('#library').scrollIntoView();
}
function handleLocation(event) {
  const params = new URLSearchParams(location.hash.slice(1));
  routeModel = params.has('model') ? (params.get('model').trim().toUpperCase() || '!') : '';
  if (awaitingConfig) { awaitingConfig = false; $('#storage-note').hidden = true; }
  if (!params.has('config') && !params.has('pick')) {
    const next = ['combo', 'family', 'saved'].find(key => params.has(key)) || 'stock';
    const step = next === 'combo' && params.get('step') === 'results' ? 'results' : 'edit';
    const months = params.get('age');
    const applyAge = next === 'combo' && profile.ageMonths == null && months != null && /^\d{1,4}$/.test(months) && Number(months) <= 1200;
    if (applyAge) {
      profile.ageMonths = Number(months); save(); syncInputs();
    }
    if (view !== next || comboStep !== step || applyAge) {
      if (view !== next) placementBucket = 'match';
      view = next; comboStep = step; showExcluded = false; take = batchSize; render();
    }
    const suggested = next === 'combo' && params.get('suggest');
    pendingSuggestion = suggested && !comboPanel.suggest(suggested) ? suggested : '';
    if (pendingSuggestion) requestFullLibrary();
  }
  if (params.has('config')) {
    let shared;
    const profileParams = new URLSearchParams({ config: params.get('config') });
    for (const [key, value] of params) if (key !== 'config' && key !== 'model') profileParams.append(key, value);
    try { shared = readProfileLink('#' + profileParams.toString()); }
    catch (error) { notice(error.message); }
    // Remove private data from the address after reading it. Keep the requested model.
    const adopt = () => {
      if (params.get('view') === 'combo' || shared.held?.length) { view = 'combo'; comboStep = 'edit'; }
      setLocalHash(currentViewHash(routeModel));
      replaceProfile(shared); notify('已载入分享的家庭配置');
    };
    setLocalHash(currentViewHash(routeModel));
    if (shared && hadLocal && exportProfile(profile) !== exportProfile(shared)) {
      awaitingConfig = true;
      if ($('#detail-dialog').open) $('#detail-dialog').close();
      notice('收到了一份分享的家庭配置，要使用它替换本机条件、收藏和组合清单吗？');
      const area = $('#storage-note');
      const finish = accept => {
        awaitingConfig = false; area.hidden = true;
        if (accept) adopt();
        syncModelRoute();
      };
      area.append(button('使用分享配置', 'secondary', () => finish(true)), button('保留本机配置', 'text-button', () => finish(false)));
      area.scrollIntoView({block:'center'});
      return;
    }
    if (shared) adopt();
  } else if (params.has('pick')) applyDiscoveryShortcut();
  syncModelRoute();
  if (params.has('placement') && view !== 'saved' && !routeModel) {
    const previousHash = event?.oldURL ? new URL(event.oldURL).hash.slice(1) : '';
    if (!new URLSearchParams(previousHash).has('model')) openPlacement();
  }
}
function kitText(kits) {
  return Object.entries(kits).filter(([, n]) => n > 0).map(([kit, n]) => (KITS[kit] || kit) + (n > 1 ? ' × ' + n : '')).join(' + ');
}
function formatAge(model) {
  if (model.minMonths == null) return '适龄待核实';
  return model.maxMonths == null ? model.minMonths + ' 个月起' : model.minMonths + '–' + model.maxMonths + ' 个月';
}
function syncInputs() {
  Object.entries(inputMap).forEach(([selector, key]) => {
    $(selector).value = profile[key] ?? '';
    $(selector).setCustomValidity('');
  });
  $('#goal-input').value = profile.goal;
  $('#clearance-hint').textContent = '量取无家具阻挡的长方形区域。核算时，模型四周各留 ' + (profile.clearance ?? 200) + ' cm。';
  updateKitControls();
}
function updateKitControls() {
  const rows = Object.entries(KITS).map(([kit, label]) => {
    const row = element('div', 'kit');
    const title = element('span', 'kit-label');
    title.append(element('i', 'kit-swatch ' + kit), document.createTextNode(label));
    const steps = element('div', 'stepper');
    const change = delta => {
      profile.kits[kit] += delta;
      save(); take = batchSize;
      updateKitControls(); render(); loadProfileModels();
      const direction = profile.kits[kit] === 0 ? 1 : profile.kits[kit] === 99 ? -1 : delta;
      document.querySelector('[data-kit-step="' + kit + '/' + direction + '"]')?.focus({ preventScroll: true });
    };
    const dec = button('−', '', () => change(-1));
    const inc = button('+', '', () => change(1));
    for (const [btn, delta] of [[dec, -1], [inc, 1]]) {
      btn.dataset.kitStep = kit + '/' + delta;
      btn.setAttribute('aria-label', (delta === -1 ? '减少 ' : '增加 ') + label + ' 套装');
    }
    dec.disabled = profile.kits[kit] <= 0; inc.disabled = profile.kits[kit] >= 99;
    const count = element('output', '', String(profile.kits[kit]));
    count.setAttribute('aria-label', label + ' 套数');
    steps.append(dec, count, inc); row.append(title, steps);
    return row;
  });
  $('#kit-controls').replaceChildren(...rows);
}
function replaceProfile(next) {
  profile = normalizeProfile(next);
  placementBucket = 'match';
  take = batchSize; showExcluded = false; clearViewSelections();
  save(); syncInputs(); render(); paintProfile(); loadProfileModels();
}
function summary() {
  const dims = profile.roomLength != null || profile.roomWidth != null
    ? (profile.roomLength ?? '…') + ' × ' + (profile.roomWidth ?? '…') + ' cm' : '未填写房间';
  return [profile.ageMonths == null ? '未填写月龄' : profile.ageMonths + ' 个月', dims, profile.goal || '全部动作', presetNames[selectedPreset()] || '自定义玩法', profile.saved.length + ' 个收藏', (profile.held || []).reduce((sum,item) => sum + item.quantity,0) + ' 份保留模型'].join(' · ');
}
function paintProfile() {
  const box = $('#profile-summary');
  box.replaceChildren(element('p', '', kitText(profile.kits) || '尚未选择套装'), element('p', '', summary()));
  if (placementActive(profile.placement)) box.append(element('p', '', '摆放条件 · ' + placementSummary(profile.placement)));
}
function toggleSaved(id, returnFocus = false) {
  const had = profile.saved.includes(id);
  profile.saved = had ? profile.saved.filter(item => item !== id) : [...profile.saved, id];
  save(); render();
  if (detailId === id && $('#detail-dialog').open) {
    const control = $('#detail-save');
    control.replaceChildren(icon('bookmark'), document.createTextNode(had ? '加入收藏夹' : '移出收藏夹'));
  }
  if (returnFocus) (document.querySelector('[data-bookmark="' + id + '"]') || $('#saved-nav')).focus({ preventScroll: true });
  notify(had ? '已从收藏夹移除' : '已加入收藏夹');
}
function modelKey(model) { return model.key || model.id; }
function formatFootprint(model) {
  return model.dimensions ? model.dimensions.slice(0, 2).join(' × ') + ' cm' : '占地待核对';
}
function usedParts(model) {
  return model.structuralCount > 0 ? model.structuralCount + ' 件' : '件数待核对';
}
function sourceName(model) { return sourceNames[model.sourceType] || '资料库模型'; }
function mixedLabel(entry) {
  const n = entry.minKitTypes;
  return n === 3 ? '三类合用' : n === 2 ? '两类混搭' : n === 1 ? '单类可搭' : '待核对';
}
function stockLabel(stock) {
  if (!stock?.available) return '需补件';
  return stock.strictFits ? '逐件充足' : '差件需核对';
}
function makeBadge(text, tone = 'review') {
  return element('span', 'status-pill ' + tone, text);
}
function getEntries() {
  const key = JSON.stringify([modelRevision, profile.kits, profile.ageMonths, profile.roomLength, profile.roomWidth, profile.clearance, profile.goal, profile.placement]);
  if (key !== cacheKey) {
    entries = evaluateModels(models, profile);
    entryLookup = new Map(entries.map(entry => [modelKey(entry.model), entry]));
    cacheKey = key;
  }
}
function comboData() {
  if (modelRevision !== comboRevision) {
    comboModels = models.concat(COMBO_COMPONENTS);
    comboRevision = modelRevision;
  }
  const key = JSON.stringify([modelRevision, profile.kits, profile.held]);
  if (key !== comboCacheKey) {
    const plan = planCombination(comboModels, profile.kits, profile.held || []);
    comboCache = { models: comboModels, plan };
    comboCacheKey = key;
  }
  return comboCache;
}
function setHeldQuantity(key, quantity) {
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) return;
  const held = profile.held || [];
  const previous = held.find(item => item.key === key)?.quantity || 0;
  if (quantity === previous) return;
  const next = held.filter(item => item.key !== key);
  if (quantity) {
    const position = held.findIndex(item => item.key === key);
    next.splice(position < 0 ? next.length : position, 0, { key, quantity });
  }
  if (quantity > previous) {
    const current = comboData();
    const check = planCombination(current.models, profile.kits, next);
    if (!current.plan.ok || !check.ok) {
      notify(check.issues[0]?.message || '现有余料不足，请先调整保留清单。');
      return;
    }
  }
  profile.held = next;
  save(); take = batchSize; render();
  if (detailId && $('#detail-dialog').open) paintDetail(detailId);
  notify(quantity === 0 ? '已移除，零件已归还' : '已更新保留数量和余料');
}
function selectView(next, scroll = true) {
  const changed = next !== view;
  if (changed) { comboStep = 'edit'; placementBucket = 'match'; }
  view = next; showExcluded = false; take = batchSize;
  if (changed || routeModel || !location.hash) setLocalHash(currentViewHash(), true);
  routeModel = ''; pendingSuggestion = ''; $('#model-notice').hidden = true;
  render();
  if (scroll) $('#library').scrollIntoView();
}
function selectComboStep(step) {
  if (view !== 'combo') return;
  if (comboStep !== step) {
    comboStep = step; placementBucket = 'match'; setLocalHash(currentViewHash(), true); render();
  }
  const tab = $(step === 'results' ? '#combo-results-step' : '#combo-edit-step');
  tab.focus({ preventScroll: true });
  $('.combo-switcher').scrollIntoView({ block: 'start' });
}
const presetNames = { combined: '组合玩法', slide: '滑梯组合', all: '全部玩法' };
const discoveryInputs = {
  complexity: ['#complexity-input', [['all','不限'],['advanced','进阶及以上'],['complex','仅复杂']]],
  slide: ['#slide-input', [['any','不限'],['yes','有滑梯'],['no','无滑梯']]],
  minActivities: ['#min-activities-input', [[0,'不限'],[2,'至少 2 种'],[3,'至少 3 种']]],
  age: ['#age-scope-input', [['all','不限'],['within','按孩子月龄']]]
};
function selectedPreset() {
  return Object.keys(presetNames).find(key => [...Object.keys(discoveryInputs), 'movementOnly'].every(field => profile.discovery[field] === DISCOVERY_PRESETS[key][field]));
}
function discoverySummary() {
  const d = profile.discovery;
  return [
    d.complexity === 'complex' ? '仅复杂' : d.complexity === 'advanced' ? '进阶及以上' : '',
    d.slide === 'yes' ? '有滑梯' : d.slide === 'no' ? '无滑梯' : '',
    d.minActivities ? '至少 ' + d.minActivities + ' 种玩法' : '',
    d.movementOnly ? '含攀爬、滑行或扶走' : '',
    d.age === 'within' && profile.ageMonths != null ? '适龄起点不高于 ' + profile.ageMonths + ' 个月' : ''
  ].filter(Boolean).join('、');
}
function updateDiscovery(next) {
  profile.discovery = normalizeDiscovery(next);
  take = batchSize; showExcluded = false; save(); render();
}
function initDiscoveryControls() {
  $('#movement-input').addEventListener('change', event => updateDiscovery({ ...profile.discovery, movementOnly: event.target.checked }));
  for (const [field, [selector, options]] of Object.entries(discoveryInputs)) {
    const control = $(selector);
    control.replaceChildren(...options.map(([value, name]) => new Option(name, String(value))));
    control.addEventListener('change', () => {
      const value = field === 'minActivities' ? Number(control.value) : control.value;
      updateDiscovery({ ...profile.discovery, [field]: value });
    });
  }
  $('#discovery-presets').replaceChildren(...Object.entries(presetNames).map(([key, title]) => {
    const choice = button(title, 'preset-button', () => updateDiscovery(DISCOVERY_PRESETS[key]));
    choice.dataset.preset = key;
    return choice;
  }));
}
function paintDiscoveryControls() {
  const active = selectedPreset();
  document.querySelectorAll('[data-preset]').forEach(node => node.setAttribute('aria-pressed', String(node.dataset.preset === active)));
  $('#custom-state').hidden = !!active;
  $('#movement-input').checked = !!profile.discovery.movementOnly;
  for (const [field,[selector]] of Object.entries(discoveryInputs)) $(selector).value = String(profile.discovery[field]);
  $('#discovery-age').hidden = profile.discovery.age !== 'within';
  $('#slide-filter-hint').hidden = profile.discovery.slide === 'any';
  $('#age-filter-hint').textContent = profile.ageMonths == null ? '填写后按月龄筛选。' : '起始月龄未知的暂不列入，社区标注需核实。';
  $('#play-options-state').textContent = [
    profile.discovery.age === 'within' ? (profile.ageMonths == null ? '待填月龄' : profile.ageMonths + ' 个月') : '',
    profile.discovery.minActivities ? '≥' + profile.discovery.minActivities + ' 种' : '',
    profile.discovery.movementOnly ? '含运动' : ''
  ].filter(Boolean).join(' · ');
}
function clearViewSelections() {
  for (const id of ['#model-query', '#type-input', '#feature-input', '#rule-input']) $(id).value = '';
  mixSelection = 0;
}
function setPlacement(next) {
  profile.placement = next; placementBucket = 'match'; showExcluded = false; take = batchSize;
  save(); render();
}
function clearPlacement() {
  setPlacement(emptyPlacement());
  $('#placement summary').focus();
}
function openPlacement() {
  $('#placement').open = true;
  $('#placement summary').focus({ preventScroll: true });
  $('#placement').scrollIntoView({ block: 'start' });
}
function initPlacement() {
  for (const [field, selector] of [['length', '#grid-length'], ['width', '#grid-width']]) {
    const select = $(selector);
    select.add(new Option('不限', ''));
    for (let units = 0.5; units <= MAX_GRID; units += 0.5) {
      select.add(new Option(units + ' 格 · ' + outerSpan(units) + ' cm', String(units)));
    }
    select.addEventListener('change', () => setPlacement({ ...profile.placement, [field]: select.value === '' ? null : Number(select.value) }));
  }
  for (const input of document.querySelectorAll('input[name="wall-sides"]')) {
    input.addEventListener('change', () => setPlacement({ ...profile.placement, walls: Number(input.value) }));
  }
  $('#clear-placement').addEventListener('click', clearPlacement);
  for (const bucket of ['match', 'review']) {
    $('#placement-' + bucket).addEventListener('click', () => { placementBucket = bucket; take = batchSize; render(); });
  }
}
function paintPlacement() {
  const p = profile.placement;
  $('#grid-length').value = p.length ?? '';
  $('#grid-width').value = p.width ?? '';
  $('input[name="wall-sides"][value="' + p.walls + '"]').checked = true;
  $('#placement-summary').textContent = placementSummary(p);
  $('#clear-placement').hidden = !placementActive(p);
  $('#placement-wall-note').hidden = !p.walls;
  $('#placement-clearance').textContent = profile.clearance;
  const preview = $('#grid-preview');
  preview.hidden = p.length == null || p.width == null;
  if (!preview.hidden) {
    const scale = Math.min(86 / p.length, 52 / p.width);
    preview.style.width = (p.length * scale) + 'px';
    preview.style.height = (p.width * scale) + 'px';
    preview.style.setProperty('--pitch', scale + 'px');
    preview.dataset.walls = p.walls;
  }
  const limits = p.length != null && p.width != null
    ? '本体上限约 ' + outerSpan(p.length) + ' × ' + outerSpan(p.width) + ' cm，可转 90° 摆放。'
    : p.length != null ? '模型最长一边须在 ' + outerSpan(p.length) + ' cm 以内。'
    : p.width != null ? '模型较短一边须在 ' + outerSpan(p.width) + ' cm 以内。'
    : '可只选一个方向，也可同时限制长宽。';
  $('#placement-dim-note').textContent = limits + (view === 'combo'
    ? '按每款单独筛选，桌凳与主架一起摆的占地另量。'
    : '按整款模型标注的外形筛选，房间活动净空另算。');
}
function gridDescription(model) {
  if (!model.dimensions) return '本体尺寸待核';
  const [l, w] = model.dimensions;
  return enclosingGrid(Math.max(l, w)) + ' × ' + enclosingGrid(Math.min(l, w)) + ' 格';
}
function placementDetail(model) {
  const p = profile.placement, evidence = wallEvidence(model);
  const section = detailBlock('占地与靠墙', [
    model.dimensions ? '按标注的 ' + formatFootprint(model) + ' 本体取整，约需 ' + gridDescription(model) + '（向上取半格）。' : '整款本体尺寸待核，需量出所有构件的外沿。',
    placementActive(p) ? placementSummary(p) + '。' + checkPlacement(model, p).label + '。' : '',
    evidence ? evidence.basis + ' · ' + wallNames[evidence.sides] + '候选。' + evidence.note : '这款尚缺可靠的墙面朝向资料。请在图纸中核对入口、出口和成人能接近的方向。',
    '墙面朝向用于规划摆位，四周仍各计 ' + profile.clearance + ' cm 无障碍净距。'
  ]);
  if (evidence?.source) section.append(externalLink('查看这款的朝向依据', evidence.source, 'text-button'));
  return section;
}
function resetExtraFilters() {
  clearViewSelections(); $('#goal-input').value = ''; profile.goal = '';
}
function resetFilters() {
  resetExtraFilters(); save(); take = batchSize; render();
}
function showAllInventory() {
  resetExtraFilters(); if (view !== 'combo' && view !== 'stock') selectView('stock', false); showExcluded = false;
  updateDiscovery(DISCOVERY_PRESETS.all);
}
function updateFeatureOptions() {
  const selector = $('#feature-input'), selected = selector.value;
  const features = [...new Set(models.flatMap(model => model.features || []))].filter(tag => !['滑梯','滑道'].includes(tag)).sort((a,b) => a.localeCompare(b, 'zh'));
  selector.replaceChildren(new Option('全部结构', ''), ...features.map(label => new Option(label, label)));
  selector.value = selected;
}
function stockMessages(available) {
  $('#stock-total').textContent = available.length;
  const strict = available.filter(entry => entry.stock.strictFits).length;
  $('#hero-kits').textContent = kitText(profile.kits) || '尚未选择套装';
  $('#kit-audit').textContent = '按参考库 50 类用件核算，' + strict + ' 款逐件充足，' + (available.length - strict) + ' 款含缺件或替代项。';
  const notice = $('#library-notice');
  notice.hidden = true;
  if (!fullLibrary && (loading || loadFailed || profileNeedsFullLibrary())) {
    notice.hidden = false;
    notice.textContent = loading ? '正在完整资料库中查找更多型号…' : '当前使用内置清单，部分型号需要载入完整资料库才能核对。';
    if (!loading && canLoadRemote) notice.append(button(loadFailed ? '重新载入' : '载入完整资料库', 'text-button', fetchLibrary));
    if (!canLoadRemote) notice.append(externalLink('打开网页版', publicPage, 'text-button'));
  }
}
function requestFullLibrary() {
  if (canLoadRemote && !loadFailed) fetchLibrary();
}
function profileNeedsFullLibrary() {
  const extraStock = Object.values(profile.kits).some(quantity => quantity > 1);
  const missingSaved = profile.saved.some(id => !entryLookup.has(id));
  const missingHeld = (profile.held || []).some(item => !entryLookup.has(item.key) && !COMBO_COMPONENTS.some(model => model.key === item.key));
  return extraStock || missingSaved || missingHeld;
}
function loadProfileModels() {
  if (profileNeedsFullLibrary()) requestFullLibrary();
}
async function fetchLibrary() {
  if (loading || fullLibrary) return;
  loading = true; loadFailed = false; render();
  try {
    const expanded = await loadLibrary();
    if (!Array.isArray(expanded) || expanded.length < snapshot.length) throw new Error('incomplete library');
    models = expanded; fullLibrary = expanded.length > snapshot.length; loadFailed = !fullLibrary; modelRevision++; updateFeatureOptions();
  } catch { loadFailed = true; }
  finally {
    loading = false; render();
    if (view === 'combo' && pendingSuggestion && comboPanel.suggest(pendingSuggestion)) pendingSuggestion = '';
    if (routeModel && !detailId) syncModelRoute();
  }
}
function footprintGraphic(model) {
  const drawing = element('div', 'plan-visual');
  if (model.dimensions) {
    const [length, width] = model.dimensions;
    const scale = Math.min(125 / length, 61 / width);
    const outline = element('div', 'plan-outline');
    outline.style.width = Math.max(2, Math.round(length * scale)) + 'px';
    outline.style.height = Math.max(2, Math.round(width * scale)) + 'px';
    drawing.append(outline, element('small', '', '本体占地 · ' + formatFootprint(model)));
  } else drawing.append(icon('layers'), element('small', '', '模型尺寸待补充'));
  return drawing;
}
function picture(model, stage, { interactive = false } = {}) {
  const diagram = footprintGraphic(model);
  stage.append(diagram);
  const fallback = () => {
    stage.parentElement?.querySelector('.viewer-hint')?.remove();
    sourcePicture(model, stage, diagram, interactive);
  };
  if (!hasModelGeometry(model) || !renderModelPreview(stage, model, { interactive, onUnavailable: fallback })) fallback();
}
function sourcePicture(model, stage, diagram, interactive) {
  if (!model.image) return;
  const img = element('img', 'model-photo');
  img.loading = interactive ? 'eager' : 'lazy';
  img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
  img.alt = model.name + '模型图'; img.style.opacity = '0';
  img.addEventListener('load', () => {
    img.style.opacity = '1'; diagram.hidden = true;
    if (!interactive) return;
    let zoomed = false;
    const zoom = button('放大图像', 'image-zoom', () => {
      zoomed = !zoomed; stage.classList.toggle('zoomed', zoomed);
      zoom.textContent = zoomed ? '还原图像' : '放大图像'; zoom.setAttribute('aria-pressed', String(zoomed));
    });
    zoom.setAttribute('aria-pressed', 'false');
    stage.after(zoom);
  });
  img.addEventListener('error', () => {
    img.remove();
    if (interactive) diagram.append(externalLink('查看来源结构图', model.image, 'text-button'));
  });
  img.src = model.image; stage.append(img);
}
function visual(model, index, interactive = false) {
  const wrapper = element('div', interactive ? 'detail-media' : 'thumb-wrap');
  const stage = element('div', 'model-visual' + (interactive ? ' detail-visual' : ''));
  stage.style.setProperty('--view-bg', viewBackgrounds[index % viewBackgrounds.length]);
  wrapper.append(stage);
  picture(model, stage, { interactive });
  if (interactive && hasModelGeometry(model)) wrapper.append(element('span', 'viewer-hint', '结构示意 · 可拖动旋转'));
  return wrapper;
}
function compareButton(key, compact = false) {
  const active = compareKeys.includes(key);
  const control = button(active ? '已对比' : (compact ? '对比' : '加入对比'), 'compare-button' + (active ? ' selected' : ''), () => {
    if (!compareKeys.includes(key) && compareKeys.length === 3) { notify('最多同时比较 3 款，请先移除一款。'); return; }
    compareKeys = compareKeys.includes(key) ? compareKeys.filter(id => id !== key) : [...compareKeys, key];
    render();
    if (detailId === key && $('#detail-dialog').open) {
      const replacement = compareButton(key);
      control.replaceWith(replacement); replacement.focus({ preventScroll: true });
    } else document.querySelector('[data-compare="' + CSS.escape(key) + '"]')?.focus({ preventScroll: true });
  });
  control.dataset.compare = key;
  control.prepend(icon('compare')); control.setAttribute('aria-pressed', String(active));
  const model = entryLookup.get(key)?.model;
  control.setAttribute('aria-label', (active ? '移除对比：' : '加入对比：') + (model?.name || key));
  return control;
}
function card(entry, index) {
  const { model, stock, status } = entry;
  const key = modelKey(model);
  const article = element('article', 'model-card');
  const pic = visual(model, index);
  const placement = entry.placement;
  const availability = view === 'combo' ? '余料逐项足够' : view === 'family' ? statusNames[status] : stockLabel(stock);
  const tone = view === 'combo' ? 'match' : view === 'family' ? status : (!stock.available ? 'excluded' : stock.strictFits ? 'match' : 'review');
  pic.append(makeBadge(availability, tone));
  const pictureHit = modelAnchor(key, 'open-picture', '');
  pictureHit.setAttribute('aria-label', '看大图：' + model.name);
  pic.append(pictureHit);
  const saved = profile.saved.includes(key);
  const mark = button('', 'bookmark', () => toggleSaved(key, true));
  mark.dataset.bookmark = key;
  mark.setAttribute('aria-label', (saved ? '取消收藏：' : '收藏：') + model.name);
  mark.setAttribute('aria-pressed', String(saved)); mark.append(icon('bookmark'));
  const wrapper = element('div', 'card-main');
  const meta = element('div', 'model-meta');
  meta.append(element('span', 'code-id', model.id), element('span', 'model-source', sourceName(model)));
  if (view !== 'combo' && entry.minKitTypes > 1) meta.append(element('span', 'mix-label', mixedLabel(entry)));
  const title = element('h3', 'card-title', model.name);
  const tags = element('div', 'play-tags');
  const plays = getPlayActivities(model);
  const activities = [...new Set([...(model.features || []), ...plays])];
  activities.slice(0, 3).forEach(item => tags.append(element('span', '', item)));
  const slide = getSlideEvidence(model);
  const playCount = plays.length;
  const playFacts = element('p', 'active-play-facts', [model.complexity, playCount ? playCount + ' 种玩法' : '玩法待补', slide.label].filter(Boolean).join(' · '));
  playFacts.title = slide.reason;
  const facts = element('p', 'card-spec', [formatFootprint(model), usedParts(model)].join(' · '));
  const age = element('span', 'card-age', model.minMonths == null ? '适龄待核实' : (model.ageSource === 'manufacturer' ? '厂家 ' : '参考 ') + model.minMonths + ' 个月起' + (model.ageSource === 'manufacturer' ? '' : ' · 待核'));
  if (profile.ageMonths != null && model.minMonths > profile.ageMonths) age.classList.add('later');
  wrapper.append(meta, title, tags, playFacts, facts, age);
  if (placement) wrapper.append(element('p', 'card-placement ' + placement.state, placement.label));
  if (view === 'family' && entry.reasons?.length) wrapper.append(element('p', 'family-card-reason', entry.reasons[0]));
  const foot = element('div', 'card-foot');
  const inspect = modelAnchor(key, 'details-link', '看搭建方案');
  inspect.setAttribute('aria-label', '查看' + model.name + '方案'); inspect.append(icon('right'));
  if (view === 'combo') {
    const held = comboData().plan.held.find(item => item.key === key)?.quantity || 0;
    const add = button('＋ 加入组合', 'combo-card-add', () => setHeldQuantity(key, held + 1));
    add.disabled = held >= 99; add.setAttribute('aria-label', '加入组合 ' + key);
    foot.append(add, inspect);
  } else foot.append(compareButton(key, true), inspect);
  article.append(pic);
  if (view !== 'combo') article.append(mark);
  article.append(wrapper, foot);
  return article;
}
function getFilters() {
  return { text: $('#model-query').value.trim().toLocaleLowerCase(), type: $('#type-input').value, feature: $('#feature-input').value,
    rule: view === 'combo' ? '' : $('#rule-input').value, goal: profile.goal };
}
function filtered(entry, filters) {
  const m = entry.model;
  if (filters.type && m.sourceType !== filters.type) return false;
  if (filters.feature && !m.features?.includes(filters.feature)) return false;
  if (filters.goal && !getPlayActivities(m).includes(filters.goal)) return false;
  if (filters.rule === 'strict' && !entry.stock.strictFits) return false;
  if (filters.rule === 'exceptions' && !(entry.stock.available && !entry.stock.strictFits)) return false;
  if (!filters.text) return true;
  const haystack = [m.id, m.name, m.officialName, ...getPlayActivities(m), ...(m.features || []), ...(m.tags || [])].join(' ').toLocaleLowerCase();
  return filters.text.split(/\s+/).every(term => haystack.includes(term));
}
function emptyResults(hasFilters) {
  const empty = element('div', 'empty');
  if (view !== 'saved' && placementActive(profile.placement) &&
      (view !== 'combo' || comboData().plan.candidates.some(model => !model.componentOf))) {
    empty.append(icon('size'), element('h3', '', placementBucket === 'review' ? '当前没有待核的方案' : '当前条件下没有可初选的方案'),
      element('p', '', '可以调整格数、墙面或玩法。尺寸和朝向资料不足的款式可在「资料待核」中查看。'),
      button('调整占地与靠墙', 'secondary', openPlacement));
    return empty;
  }
  if (view === 'combo') {
    const plan = comboData().plan;
    const hasCandidate = plan.candidates.some(model => !model.componentOf);
    const reason = !plan.ok ? '请在保留清单减少数量或移除待核对型号。'
      : hasCandidate ? '当前余料还有候选。放宽玩法、月龄或更多筛选即可查看。'
      : '余料已无法逐项满足另一个整套模型。可减少保留数量，或调整拥有的套装。';
    empty.append(icon('layers'), element('h3', '', '当前没有余料候选'), element('p', '', reason));
    if (hasCandidate) empty.append(button('查看全部余料候选', 'secondary', showAllInventory));
    else empty.append(button('调整保留清单', 'secondary', () => {
      if (compactScreen.matches) selectComboStep('edit');
      else { $('#combo-pick').focus({ preventScroll: true }); $('#combo-board').scrollIntoView(); }
    }));
    return empty;
  }
  const noSaved = view === 'saved' && !profile.saved.length;
  const hint = noSaved ? '点模型图上的收藏图标，把想再看的方案放在这里。'
    : hasFilters ? (discoverySummary() ? '当前条件包括' + discoverySummary() + '。可放宽上方任一项，或查看全部库存候选。' : '可缩短搜索词或放宽更多筛选，然后再比较。')
    : view === 'family' ? '可切回零件可搭库，查看哪些方案被月龄或房间净空排除。'
    : '请核对拥有的套装数量，再查看可搭模型。';
  empty.append(icon(noSaved ? 'bookmark' : 'filter'), element('h3', '', noSaved ? '收藏夹还是空的' : '没有符合当前条件的方案'), element('p', '', hint));
  if (noSaved || view === 'family' && !hasFilters) empty.append(button('浏览零件可搭方案', 'secondary', () => selectView('stock')));
  else if (hasFilters) empty.append(button('查看全部库存候选', 'secondary', showAllInventory));
  else empty.append(button('调整套装数量', 'secondary', () => { $('#filter-panel').open = true; $('#filter-panel').scrollIntoView(); }));
  return empty;
}
function sortResults(list) {
  const sort = $('#sort-input').value;
  if (sort === 'match') {
    // All inventory matches remain visible in stock mode regardless of family constraints.
    if (view === 'stock' || view === 'combo') list.sort((a, b) => (b.score || 0) - (a.score || 0) || a.model.id.localeCompare(b.model.id, 'en', {numeric: true}));
    return;
  }
  if (sort === 'id') { list.sort((a, b) => a.model.id.localeCompare(b.model.id, 'en', { numeric: true })); return; }
  const value = m => sort === 'area' ? (m.dimensions ? m.dimensions[0]*m.dimensions[1] : Infinity) : (m.structuralCount || Infinity);
  list.sort((a, b) => value(a.model) - value(b.model));
}
function render() {
  getEntries();
  const available = entries.filter(entry => entry.stock.available);
  const family = available.filter(entry => entry.status !== 'excluded');
  const saved = entries.filter(entry => profile.saved.includes(modelKey(entry.model)));
  const excluded = available.filter(entry => entry.status === 'excluded');
  stockMessages(available);
  const savedView = view === 'saved';
  const inCombo = view === 'combo';
  const results = $('.results');
  if (inCombo) results.dataset.comboStep = comboStep;
  else delete results.dataset.comboStep;
  $('#combo-results-heading').hidden = !inCombo;
  const remaining = inCombo ? comboData().plan.candidates.filter(model => !model.componentOf).map(model => entryLookup.get(modelKey(model))).filter(Boolean) : [];
  $('#combo-board').hidden = !inCombo;
  $('.hero').hidden = inCombo;
  $('#mode-tabs').hidden = inCombo;
  $('#mix-choices').hidden = inCombo;
  $('#rule-input').closest('label').hidden = inCombo;
  $('#kit-audit').hidden = inCombo;
  $('#personalize').hidden = inCombo;
  if (inCombo) comboPanel.render();
  $('#finder-tools').hidden = savedView;
  paintDiscoveryControls(); paintPlacement();
  $('#collection-title').textContent = inCombo ? '组合拼搭' : savedView ? '我的收藏夹' : '搭建方案库';
  $('#collection-en').textContent = inCombo ? 'MULTI-BUILD PLANNER' : savedView ? 'SAVED MODELS' : 'MODEL LIBRARY';
  for (const [selector, active] of [['#saved-nav', savedView], ['#browse-nav', !savedView && !inCombo], ['#combo-nav', inCombo]]) {
    const node = $(selector); node.classList.toggle('active', active);
    if (active) node.setAttribute('aria-current', 'page'); else node.removeAttribute('aria-current');
  }
  $('#saved-count').textContent = profile.saved.length; $('#saved-count').hidden = !profile.saved.length;
  const modes = [['stock', '零件可搭', available.length], ['family', '家庭适配', family.length]];
  if (savedView) modes.push(['saved', '已收藏', saved.length]);
  $('#mode-tabs').replaceChildren(...modes.map(([key, title, count]) => {
    const node = button('', 'mode-tab' + (view === key ? ' active' : ''), () => {
      selectView(key, false); document.querySelector('[data-mode="' + key + '"]').focus({preventScroll:true});
    });
    node.append(document.createTextNode(title), element('b', '', String(count)));
    node.dataset.mode = key; node.setAttribute('aria-pressed', String(view === key)); return node;
  }));
  const filters = getFilters();
  const advanced = [filters.type, filters.feature, filters.goal, filters.rule, inCombo ? 0 : mixSelection].filter(Boolean).length;
  $('#refine-count').textContent = advanced; $('#refine-count').hidden = !advanced;
  // The excluded list must include age mismatches, even when the candidate
  // list is limited to the child's age. All other selected filters still apply.
  const excludedDiscovery = { ...profile.discovery, age: 'all' };
  const excludedScope = view === 'family' ? excluded.filter(entry => matchesDiscovery(entry.model, excludedDiscovery, profile.ageMonths) && filtered(entry, filters)) : [];
  const pool = inCombo ? remaining : view === 'family' ? family : available;
  const candidates = savedView ? saved : view === 'family' && showExcluded ? excludedScope : pool.filter(entry => matchesDiscovery(entry.model, profile.discovery, profile.ageMonths) && filtered(entry, filters));
  const spaceFilter = !savedView && placementActive(profile.placement);
  const inMix = entry => inCombo || savedView || !mixSelection || entry.minKitTypes >= mixSelection;
  const inPlacement = entry => !spaceFilter || entry.placement.state === placementBucket;
  let scoped = candidates;
  let matchCount;
  $('#placement-states').hidden = !spaceFilter;
  if (spaceFilter) {
    const counts = { match: 0, review: 0 };
    scoped = candidates.filter(entry => {
      const { state } = entry.placement;
      if (state !== 'outside' && inMix(entry)) counts[state]++;
      return state === placementBucket;
    });
    matchCount = counts.match;
    for (const [bucket, count] of Object.entries(counts)) {
      const control = $('#placement-' + bucket);
      control.querySelector('b').textContent = count;
      control.setAttribute('aria-pressed', String(bucket === placementBucket));
    }
  }
  const mixOptions = [[0, '全部组合'], [2, '需混搭'], [3, '三类合用']];
  $('#mix-choices').replaceChildren(...mixOptions.map(([n, label]) => {
    const count = n ? scoped.filter(entry => entry.minKitTypes >= n).length : scoped.length;
    const node = button(label + ' ' + count, 'mix-choice' + (mixSelection === n ? ' active' : ''), () => {
      mixSelection = n; take = batchSize; render(); document.querySelector('[data-mix="' + n + '"]').focus({preventScroll:true});
    });
    node.dataset.mix = n; node.setAttribute('aria-pressed', String(mixSelection === n)); return node;
  }));
  const list = scoped.filter(inMix);
  if (inCombo) {
    $('#combo-step-held').textContent = (profile.held || []).reduce((n, item) => n + item.quantity, 0);
    $('#combo-step-count').textContent = matchCount ?? list.length;
    $('#combo-edit-step').setAttribute('aria-pressed', String(comboStep === 'edit'));
    $('#combo-results-step').setAttribute('aria-pressed', String(comboStep === 'results'));
  }
  sortResults(list);
  $('#pick-total').textContent = list.length;
  $('#hero-scope').textContent = savedView ? '我的收藏' : view === 'family' ? '家庭适配' : presetNames[selectedPreset()] || '自选玩法';
  const summary = $('#result-summary');
  if (view === 'family') {
    const checked = list.filter(entry => entry.status === 'match').length;
    const missing = [profile.ageMonths == null ? '月龄' : '', profile.roomLength == null || profile.roomWidth == null ? '房间净尺寸' : ''].filter(Boolean).join('和');
    summary.textContent = showExcluded ? '以下方案的月龄、可用净空或动作条件不符。' : missing ? '补全' + missing + '可继续核对家庭候选。' : checked + ' 款条件匹配，' + (list.length - checked) + ' 款仍需核对。';
    const excludedCount = excludedScope.filter(entry => inMix(entry) && inPlacement(entry)).length;
    if (showExcluded || excludedCount) summary.append(button(showExcluded ? '返回候选' : '查看排除的 ' + excludedCount + ' 款', 'text-button', () => { showExcluded = !showExcluded; take = batchSize; render(); }));
  } else summary.textContent = savedView ? '显示所有已载入的收藏。' : '';
  const limited = !!(advanced || filters.text || selectedPreset() !== 'all');
  if (!savedView && (limited || view === 'family')) summary.append(button(spaceFilter ? '放宽其他筛选' : inCombo ? '查看全部余料' : '放宽到全部库存', 'text-button', showAllInventory));
  const resultCount = $('#result-count');
  const reviewLabel = spaceFilter && placementBucket === 'review' ? '待核 ' : '';
  resultCount.replaceChildren(element('b', '', reviewLabel + list.length + ' 款'), element('small', '', inCombo ? ' / 余料可搭 ' + remaining.length + ' 款' : savedView ? ' / 已收藏 ' + profile.saved.length + ' 款' : ' / 库存候选 ' + available.length + ' 款'));
  $('#results-grid').replaceChildren(...(list.length ? list.slice(0, take).map(card) : [emptyResults(!savedView && limited)]));
  $('.load-more')?.remove();
  if (list.length > take) {
    const more = button('加载更多方案（' + Math.min(take, list.length) + ' / ' + list.length + '）', 'secondary load-more', () => {
      const first = take; take += batchSize; render();
      const added = $('#results-grid').children[first];
      added?.querySelector('.details-link')?.focus({preventScroll:true});
      added?.scrollIntoView({block:'start'});
    });
    $('#results-grid').after(more);
  }
  paintCompareBar();
}
function paintCompareBar() {
  const bar = $('#compare-bar');
  bar.hidden = view === 'combo' || !compareKeys.length;
  if (bar.hidden) return;
  const names = element('span', 'compare-list', compareKeys.map(key => entryLookup.get(key)?.model.name || key).join('、'));
  const open = button('比较 ' + compareKeys.length + ' 款', 'primary', () => openOverlay('compare'));
  open.disabled = compareKeys.length < 2;
  const hint = element('b', '', compareKeys.length === 1 ? '再选一款即可比较' : '待比较');
  bar.replaceChildren(hint, names, open, button('清空', 'text-button', () => { compareKeys = []; render(); }));
}
function paintCompare() {
  const selected = compareKeys.map(key => entryLookup.get(key)).filter(Boolean);
  const table = element('table', 'compare-table'), head = element('thead'), body = element('tbody');
  const headings = element('tr');
  headings.append(element('th', '', '方案'));
  selected.forEach(({model}) => {
    const th = element('th'); th.scope = 'col';
    th.append(element('small', '', model.id), element('b', '', model.name)); headings.append(th);
  });
  head.append(headings);
  const values = [
    ['零件库存', entry => stockLabel(entry.stock)], ['套装混搭', mixedLabel], ['家庭条件', entry => statusNames[entry.status]],
    ['滑梯', ({model:m}) => getSlideEvidence(m).label], ['玩法动作', ({model:m}) => getPlayActivities(m).join('、') || '待核对'], ['模型结构', ({model:m}) => m.features?.join('、') || '待核对'],
    ['月龄参考', ({model:m}) => ageWithSource(m)], ['本体长宽高', ({model:m}) => m.dimensions ? m.dimensions.join(' × ') + ' cm' : '待核对'],
    ['本体约需格数', ({model}) => gridDescription(model)], ['墙面朝向', ({model}) => {
      const evidence = wallEvidence(model);
      return evidence ? wallNames[evidence.sides] + '候选。' + evidence.note : '朝向待核';
    }],
    ['含四周净距', ({model:m}) => roomNeeded(m)], ['搭建复杂度', ({model:m}) => [m.complexity, usedParts(m)].filter(Boolean).join(' · ')],
    ['核对重点', entry => entry.reasons?.[0] || '查模型说明']
  ];
  for (const [label, value] of values) {
    const row = element('tr'), th = element('th', '', label); th.scope = 'row'; row.append(th);
    selected.forEach(entry => row.append(element('td', '', value(entry) || '待核对'))); body.append(row);
  }
  table.append(head,body);
  const scroll = element('div', 'comparison-scroll'); scroll.tabIndex = 0; scroll.setAttribute('aria-label', '方案对比表，可左右滚动'); scroll.append(table);
  const hint = element('p', 'compare-hint', '左右滑动可查看其他方案。');
  hint.hidden = true;
  $('#compare-content').replaceChildren(hint, scroll);
  const updateHint = () => { hint.hidden = scroll.scrollWidth <= scroll.clientWidth; };
  if (typeof ResizeObserver === 'undefined') requestAnimationFrame(updateHint);
  else {
    const observer = new ResizeObserver(updateHint);
    observer.observe(scroll);
    $('#compare-dialog').addEventListener('close', () => observer.disconnect(), { once: true });
  }
}
function detailBlock(title, items, list = false) {
  const section = element('section', 'detail-block');
  section.append(element('h3', '', title));
  if (list) {
    const ul = element('ul'); items.filter(Boolean).forEach(text => ul.append(element('li', '', text))); section.append(ul);
  } else items.filter(Boolean).forEach(text => section.append(element('p', '', text)));
  return section;
}
function roomNeeded(model) {
  if (!model.dimensions) return '待核对';
  const margin = 2 * (profile.clearance ?? 200);
  return (model.dimensions[0] + margin) + ' × ' + (model.dimensions[1] + margin) + ' cm';
}
function ageWithSource(model) {
  if (model.minMonths == null) return '适龄待核实';
  return formatAge(model) + (model.ageSource === 'manufacturer' ? '（厂家）' : model.ageSource === 'community' ? '（社区标注）' : '（来源待核实）');
}
function partsSection(entry) {
  const {stock} = entry;
  const section = element('section', 'detail-block materials');
  const lines = (stock.lines || []).filter(line => line.required > 0);
  section.append(element('h3', '', '搭建用件与库存'));
  section.append(element('p', '', stock.strictFits ? '本方案清单所列的结构件，库存逐项足够。安装前请按图纸另行清点螺丝及附件。'
    : stock.available ? '按参考库的兼容规则计入可搭。请先核对下列差项及替代条件，再决定能否实搭。'
    : '部分所需零件超出现有库存。建议对照下方清单逐项清点。'));
  if (entry.kitOptions?.length) {
    const combos = entry.kitOptions.map(option => option.map(key => KITS[key] || key).join(' + '));
    section.append(element('p', 'mix-explanation', mixedLabel(entry) + ' · 以当前套数计算，最少可用 ' + combos.join(' 或 ') + '。'));
  }
  const issues = stock.available ? (stock.exceptions || []) : (stock.missing || []);
  if (issues.length) {
    const ul = element('ul', 'part-issues');
    issues.forEach(line => ul.append(element('li', '', line.name + '：需 ' + line.required + '，有 ' + line.owned + '。' + (line.action || '请按图核对。'))));
    section.append(ul);
  }
  if (!lines.length) { section.append(element('p', '', '这份资料未提供可逐项显示的用件清单。')); return section; }
  const details = element('details', 'parts-list');
  const title = element('summary', '', '查看全部 ' + lines.length + ' 类用件'); title.append(icon('chevron'));
  const table = element('table', 'parts-table'), thead = element('thead'), tbody = element('tbody'), header = element('tr');
  for (const value of ['零件', '需要', '库存', '差额']) header.append(element('th', '', value));
  thead.append(header);
  for (const line of lines) {
    const row = element('tr', line.shortage > 0 ? 'shortage' : '');
    for (const value of [line.name, line.required, line.owned, line.shortage > 0 ? '缺 ' + line.shortage : '足够']) row.append(element('td', '', String(value)));
    tbody.append(row);
  }
  table.append(thead, tbody); details.append(title, table); section.append(details); return section;
}
function paintDetail(id) {
  const entry = entryLookup.get(id);
  if (!entry) return;
  const {model, status, reasons} = entry;
  const title = element('h2', '', model.name); title.id = 'detail-title';
  const meta = element('div', 'model-meta'); meta.append(element('span', 'code-id', model.id), element('span', '', sourceName(model)));
  const core = element('div', 'detail-core');
  const media = visual(model, 0, true);
  const facts = element('dl', 'detail-facts');
  for (const [label, value] of [
    ['本体长 × 宽 × 高', model.dimensions ? model.dimensions.join(' × ') + ' cm' : '待核对'], ['含四周净距的空间', roomNeeded(model)],
    ['月龄参考', ageWithSource(model)], ['玩法动作', getPlayActivities(model).join('、') || '待核对'],
    ['搭建复杂度', [model.complexity, usedParts(model)].filter(Boolean).join(' · ')],
    ['预计搭建时间', model.assemblyMinutes == null ? '无记录' : model.assemblyMinutes + ' 分钟']
  ]) {
    const item = element('div'); item.append(element('dt', '', label), element('dd', '', value)); facts.append(item);
  }
  core.append(media, facts);
  const sourceLinks = element('div', 'actions source-links');
  if (model.instructions) sourceLinks.append(externalLink(model.sourceType === 'official' ? '官方搭建图纸' : '参考搭建图 PDF', model.instructions, 'primary'));
  if (model.url && model.url !== model.instructions) {
    const sourceLabel = model.url.includes('quadroworld.com/en/designs/') ? '官方模型页' : model.urlLabel || '查看资料来源';
    sourceLinks.append(externalLink(sourceLabel, model.url, 'secondary'));
  }
  if (model.designFile && model.designFile !== model.url && model.designFile !== model.instructions) sourceLinks.append(externalLink('软件模型文件（QDF）', model.designFile, 'secondary'));
  if (model.image && model.image !== model.url && /^(https?:|\.\/|\/)/.test(model.image)) sourceLinks.append(externalLink('查看原图', model.image, 'secondary'));
  if (!model.instructions) sourceLinks.append(element('span', 'instructions-note', '资料库未提供本款搭建图纸。'));
  const saveButton = button(profile.saved.includes(id) ? '移出收藏夹' : '加入收藏夹', 'secondary', () => {
    toggleSaved(id); $('#detail-save')?.focus({preventScroll:true});
  });
  saveButton.id = 'detail-save'; saveButton.prepend(icon('bookmark'));
  const share = button('复制模型链接', 'secondary', async () => {
    const address = publicPage + modelHash(id);
    try {
      await navigator.clipboard.writeText(address);
      share.textContent = '已复制模型链接';
    } catch {
      const field = element('input', 'model-link-field');
      field.readOnly = true; field.value = address; field.setAttribute('aria-label', '可复制的模型链接');
      sourceLinks.querySelector('.model-link-field')?.remove();
      sourceLinks.append(field); field.focus(); field.select();
    }
  });
  share.prepend(icon('link'));
  if (view !== 'combo') sourceLinks.append(saveButton, compareButton(id));
  sourceLinks.append(share);
  const assessments = element('section', 'detail-block assessment-section');
  assessments.append(element('h3', '', '这个方案适合家里吗？'));
  const findings = element('div','assessment-grid');
  for (const finding of (view === 'combo' ? [] : assessDesign(entry, profile))) {
    const tile = element('div', 'assessment-item'); tile.append(element('h4', '', finding.title), element('p', '', finding.text)); findings.append(tile);
  }
  assessments.append(findings);
  const rules = detailBlock('搭好后，使用前再核对', [
    '逐个检查连接件、螺丝、板面和紧固点。让成人近距离看护。',
    '室内或硬质地面上的平台高于 60 cm 时，按官方手册固定到墙或地面。另行核对跌落高度和着地区域。'
  ], true);
  rules.append(externalLink('阅读官方安全手册', safetyManual, 'text-button'));
  const origin = model.kits && Object.keys(model.kits).length ? '来源套装：' + kitText(model.kits) : '';
  const slide = getSlideEvidence(model);
  const description = [...new Set([model.note !== model.focus ? model.note : '', model.ageNote, origin].filter(Boolean))];
  const content = [meta, title];
  if (model.officialName && model.officialName !== model.name) content.push(element('p', 'official-name', model.officialName));
  content.push(core, sourceLinks);
  content.push(placementDetail(model));
  if (slide.reason) {
    const evidence = element('details', 'slide-evidence');
    evidence.append(element('summary', '', '滑梯标注 · ' + slide.label), element('p', '', slide.reason));
    if (slide.url) evidence.append(externalLink('查看判定依据', slide.url, 'text-button'));
    content.push(evidence);
  }
  if (view !== 'combo' && model.focus) content.push(element('p', 'design-focus', model.focus));
  if (view === 'combo') content.push(comboPanel.detail(model));
  else content.push(assessments, partsSection(entry), detailBlock('家庭适配 · ' + statusNames[status], reasons || [], true));
  if (description.length) content.push(detailBlock('模型资料', description));
  content.push(rules); $('#detail-content').replaceChildren(...content);
}

function currentViewHash(id = '') {
  if (view === 'stock') return id ? modelHash(id) : '#library';
  const step = view === 'combo' && comboStep === 'results' ? '&step=results' : '';
  return '#' + view + step + (id ? '&model=' + encodeURIComponent(id) : '');
}
function openModelHere(id) {
  if (routeModel !== id) setLocalHash(currentViewHash(id), true, true);
  routeModel = id; syncModelRoute();
}
function modelAnchor(id, className, label) {
  const link = element('a', className, label);
  link.href = publicPage + modelHash(id);
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openModelHere(id);
  });
  return link;
}
function closeModel() {
  const shouldGoBack = history.state?.qpModel && location.hash === currentViewHash(routeModel);
  routeModel = '';
  if ($('#detail-dialog').open) $('#detail-dialog').close();
  $('#model-notice').hidden = true;
  if (shouldGoBack) history.back(); else setLocalHash(currentViewHash());
}
function syncModelRoute() {
  if (awaitingConfig) return;
  const panel = $('#model-notice');
  panel.hidden = true; panel.replaceChildren();
  const dialog = $('#detail-dialog');
  if (routeModel && entryLookup.has(routeModel)) {
    if (detailId !== routeModel || !dialog.open) {
      for (const other of [$('#compare-dialog'), $('#profile-dialog')]) if (other.open) other.close();
      detailId = routeModel; paintDetail(routeModel);
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
    }
    return;
  }
  if (dialog.open) dialog.close();
  detailId = null;
  if (!routeModel) return;
  const valid = /^(?:[ABC]\d{4}|M(?:ALT)?\d{1,5})(?:-\d{1,2})?$/.test(routeModel);
  panel.hidden = false;
  if (!valid || fullLibrary) {
    panel.textContent = valid ? '资料库中找不到编号 ' + routeModel + '。' : '链接中的模型编号格式有误。';
  } else if (canLoadRemote && !loadFailed) {
    panel.textContent = '正在完整资料库查找 ' + routeModel + '…';
    if (!loading) fetchLibrary();
    return;
  } else {
    panel.textContent = '编号 ' + routeModel + ' 未收录在当前离线库中。';
    if (canLoadRemote) panel.append(button('重新载入资料库', 'text-button', fetchLibrary));
    else panel.append(externalLink('打开网页版查找', publicPage + modelHash(routeModel), 'text-button'));
  }
  panel.append(button('返回方案库', 'text-button', closeModel));
}
let importedCombo = false;
function openOverlay(name, push = true) {
  const dialog = $('#' + name + '-dialog');
  if (dialog.open) return;
  if (name === 'compare') {
    if (compareKeys.length < 2) return;
    paintCompare();
  } else {
    paintProfile(); feedback(''); $('#text-transfer').hidden = true;
  }
  if (push) {
    try { history.pushState({ qpOverlay: name }, '', location.href); } catch { /* Embedded view */ }
  }
  dialog.showModal();
  dialog.scrollTop = 0;
}
function closeOverlay(dialog) {
  if (history.state?.qpOverlay) history.back();
  else { dialog.close(); finishProfileImport(); }
}
function finishProfileImport() {
  if (importedCombo) { importedCombo = false; selectView('combo'); }
}
function syncOverlays() {
  const name = history.state?.qpOverlay;
  for (const id of ['compare', 'profile']) {
    const dialog = $('#' + id + '-dialog');
    if (id === name) openOverlay(id, false);
    else if (dialog.open) dialog.close();
  }
  if (!name) finishProfileImport();
}
window.addEventListener('popstate', syncOverlays);
window.addEventListener('hashchange', handleLocation);
$('#detail-dialog').addEventListener('close', () => { if (!$('#detail-dialog').open) detailId = null; });
document.querySelectorAll('dialog').forEach(dialog => {
  const dismiss = dialog.id === 'detail-dialog' ? closeModel : () => closeOverlay(dialog);
  dialog.querySelector('[data-close]').addEventListener('click', dismiss);
  dialog.addEventListener('click', event => { if (event.target === dialog) dismiss(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
});
for (const [selector, next] of [['#browse-nav','stock'], ['#combo-nav','combo'], ['#saved-nav','saved']]) {
  $(selector).addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault(); selectView(next);
  });
}
$('#hero-browse').addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  selectView('stock', false);
  $('#result-count').focus({ preventScroll: true }); $('.result-bar').scrollIntoView();
});
$('#combo-edit-step').addEventListener('click', () => selectComboStep('edit'));
$('#combo-results-step').addEventListener('click', () => selectComboStep('results'));
$('#combo-see-results').addEventListener('click', () => selectComboStep('results'));
$('#combo-layout-link').addEventListener('click', event => {
  if (location.hash === event.currentTarget.hash && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault(); openPlacement();
  }
});
$('#play-toggle').addEventListener('click', event => {
  const control = event.currentTarget;
  control.setAttribute('aria-expanded', String(control.getAttribute('aria-expanded') === 'false'));
});
$('#hero-family').addEventListener('click', () => selectView('family'));
$('#personalize').addEventListener('click', () => selectView('family'));
for (const id of ['#sort-input', '#type-input', '#feature-input', '#rule-input']) {
  $(id).addEventListener('change', () => { take = batchSize; render(); });
}
$('#goal-input').replaceChildren(new Option('全部动作', ''), ...GOALS.map(goal => new Option(goal, goal)));
$('#goal-input').addEventListener('change', event => { profile.goal = event.target.value; save(); take = batchSize; render(); });
$('#model-query').addEventListener('input', () => { take = batchSize; render(); });
$('#refine-button').addEventListener('click', () => {
  const panel = $('#library-filters');
  panel.hidden = !panel.hidden;
  $('#refine-button').setAttribute('aria-expanded', String(!panel.hidden));
});
$('#reset-filters').addEventListener('click', resetFilters);
for (const [selector, key] of Object.entries(inputMap)) {
  const input = $(selector);
  input.max = key === 'ageMonths' ? '1200' : '100000';
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    if (!input.validity.valid) { input.reportValidity(); return; }
    profile[key] = input.value === '' ? null : input.valueAsNumber;
    if (key === 'ageMonths') {
      const other = selector === '#quick-age-input' ? $('#age-input') : $('#quick-age-input');
      other.value = profile.ageMonths ?? '';
    }
    save(); take = batchSize; render();
  });
  input.addEventListener('blur', () => { if (!input.validity.valid) input.value = profile[key] ?? ''; });
}
function feedback(text, problem = false) {
  const node = $('#profile-feedback');
  node.textContent = text; node.classList.toggle('error', problem);
}
function showTransfer(value, linkLabel = '') {
  $('#text-transfer').hidden = false;
  $('#transfer-label').textContent = linkLabel || '配置 JSON';
  $('#transfer-text').value = value;
  $('#import-text').hidden = Boolean(linkLabel);
  $('#transfer-text').focus(); $('#transfer-text').select();
}
$('#profile-nav').addEventListener('click', () => openOverlay('profile'));
$('#show-json').addEventListener('click', () => { showTransfer(exportProfile(profile)); feedback('可复制当前 JSON，或粘贴另一份配置后导入。'); });
$('#select-text').addEventListener('click', () => { $('#transfer-text').focus(); $('#transfer-text').select(); });
async function copyShareLink(address, label) {
  try { await navigator.clipboard.writeText(address); feedback('已复制' + label + '。'); }
  catch { showTransfer(address, label); feedback('请复制已选中的链接。'); }
}
$('#copy-site-link').addEventListener('click', () => copyShareLink(publicPage, '公开主页链接'));
$('#copy-link').addEventListener('click', () => copyShareLink(profileLink(profile, publicPage), '家庭配置链接'));
$('#export-file').addEventListener('click', () => {
  const json = exportProfile(profile);
  try {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const anchor = element('a'); anchor.href = url; anchor.download = 'quadro-profile.json';
    document.body.append(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 3000);
    feedback('已请求下载。如果设备拦截下载，可点击「使用文本」复制 JSON。');
  } catch { showTransfer(json); feedback('请复制已选中的 JSON。'); }
});
function loadFileText(text) {
  try {
    const imported = importProfile(text);
    importedCombo = Boolean(imported.held?.length && view !== 'combo');
    replaceProfile(imported); $('#text-transfer').hidden = true;
    feedback('已导入家庭配置、收藏和保留清单。');
  } catch (error) { feedback(error.message || '未能导入，请检查文件内容。', true); }
}
$('#import-button').addEventListener('click', () => $('#import-file').click());
$('#import-file').addEventListener('change', async event => {
  const file = event.target.files[0]; event.target.value = '';
  if (!file) return;
  if (file.size > 200000) { feedback('配置文件过大，请选择家庭配置 JSON。', true); return; }
  try { loadFileText(await file.text()); } catch { feedback('无法读取文件，请重新选择。', true); }
});
$('#import-text').addEventListener('click', () => loadFileText($('#transfer-text').value));
comboPanel = createComboPanel({
  getData: comboData,
  placementNote: model => model && placementActive(profile.placement) ? checkPlacement(model, profile.placement).label : '',
  explainUnlisted(model) {
    const report = planCombination([model], profile.kits, [{key: modelKey(model), quantity: 1}]);
    return report.issues.find(issue => issue.code !== 'missing-parts')?.message || '';
  },
  setQuantity: setHeldQuantity, inspect: openModelHere, share: () => openOverlay('profile'), requestFullLibrary,
  visual, element, button, ageWithSource, externalLink
});
const compactScreen = matchMedia('(max-width: 700px), (pointer: coarse) and (max-width: 820px), (pointer: coarse) and (max-width: 980px) and (max-height: 500px)');
const fitFilterPanel = () => { $('#filter-panel').open = !compactScreen.matches; };
fitFilterPanel(); compactScreen.addEventListener('change', fitFilterPanel);
initDiscoveryControls(); initPlacement(); updateFeatureOptions(); syncInputs(); render(); handleLocation();
loadProfileModels();
syncOverlays();
