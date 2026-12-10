import { models } from './catalog.js';
import { KITS, GOALS, defaultProfile, normalizeProfile, evaluateModels, exportProfile, importProfile, profileLink, readProfileLink } from './engine.js';

const $ = (selector) => document.querySelector(selector);
const localKey = 'quadro-planner.profile.v1';
const publicPage = 'https://alexchenic.github.io/quadro-planner/';
const safetyManual = 'https://quadroworld.com/files/manuals/Sicherheitsanweisung.pdf#page=17';
const statusNames = { match: '条件匹配', review: '待核对', excluded: '条件不符' };
const kitColors = { adventure: '#c76b47', beginner: '#628da8', evolution: '#c99a3f' };
const viewBackgrounds = ['#edf1e4', '#eee9dd', '#e7eef0', '#f4eadf'];
const iconPaths = {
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
let view = 'browse';
let tab = 'candidates';
let take = 12;
let entries = [];
let toastTimer;
let detailId = null;
const inputMap = { '#age-input': 'ageMonths', '#length-input': 'roomLength', '#width-input': 'roomWidth' };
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
function cleanHash() {
  try { history.replaceState(null, '', location.href.split('#')[0]); } catch { /* Embedded views may prohibit URL changes. */ }
}
function loadSharedLink() {
  let shared;
  try { shared = readProfileLink(location.hash); }
  catch (error) { notice(error.message); cleanHash(); return; }
  if (!shared) return;
  cleanHash();
  if (!hadLocal || exportProfile(profile) === exportProfile(shared)) {
    profile = shared;
    save();
    notify('已载入分享的家庭配置');
    return;
  }
  notice('收到了一份分享的家庭配置，要使用它替换本机条件和收藏吗？');
  const area = $('#storage-note');
  area.append(button('使用分享配置', 'secondary', () => {
    area.hidden = true; replaceProfile(shared); notify('已载入分享的家庭配置');
  }), button('保留本机配置', 'text-button', () => { area.hidden = true; }));
}
function kitText(kits) {
  return Object.entries(kits).filter(([, n]) => n > 0).map(([kit, n]) => (KITS[kit] || kit) + (n > 1 ? ' × ' + n : '')).join(' + ');
}
function formatAge(model) {
  if (model.minMonths == null) return '查官方说明';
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
      save(); take = 12;
      updateKitControls(); render();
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
  take = 12; tab = 'candidates';
  save(); syncInputs(); render(); paintProfile();
}
function summary() {
  const dims = profile.roomLength != null || profile.roomWidth != null
    ? (profile.roomLength ?? '…') + ' × ' + (profile.roomWidth ?? '…') + ' cm' : '未填写房间';
  return [profile.ageMonths == null ? '未填写月龄' : profile.ageMonths + ' 个月', dims, profile.goal || '全部动作', profile.saved.length + ' 个收藏'].join(' · ');
}
function paintProfile() {
  $('#profile-summary').replaceChildren(element('p', '', kitText(profile.kits) || '尚未选择套装'), element('p', '', summary()));
}
function toggleSaved(id, returnFocus = false) {
  const had = profile.saved.includes(id);
  profile.saved = had ? profile.saved.filter(item => item !== id) : [...profile.saved, id];
  save(); render();
  if (detailId === id && $('#detail-dialog').open) paintDetail(id);
  if (returnFocus) (document.querySelector('[data-bookmark="' + id + '"]') || $('#saved-nav')).focus({ preventScroll: true });
  notify(had ? '已从收藏夹移除' : '已加入收藏夹');
}
function visual(model, index, detail = false) {
  const view = element('div', 'model-visual' + (detail ? ' detail-visual' : ''));
  view.style.setProperty('--view-bg', viewBackgrounds[index % viewBackgrounds.length]);
  const drawing = element('div', 'plan-visual');
  if (model.dimensions) {
    const [length, width] = model.dimensions;
    const scale = Math.min(125 / length, 61 / width);
    const outline = element('div', 'plan-outline');
    outline.style.width = Math.round(length * scale) + 'px';
    outline.style.height = Math.round(width * scale) + 'px';
    drawing.append(outline, element('small', '', '本体占地 · ' + length + ' × ' + width + ' cm'));
  } else {
    drawing.append(icon('layers'), element('small', '', '整组占地请查模型页'));
  }
  view.append(drawing);
  if (model.image) {
    const img = element('img', 'model-photo');
    img.loading = detail ? 'eager' : 'lazy';
    img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    img.alt = model.officialName + ' 官方模型图';
    img.style.opacity = '0';
    img.addEventListener('load', () => { img.style.opacity = '1'; drawing.hidden = true; });
    img.addEventListener('error', () => img.remove());
    img.src = model.image;
    view.append(img);
  }
  return view;
}
function badge(status) { return element('span', 'status-pill ' + status, statusNames[status]); }
function card(entry, index) {
  const { model, status, reasons } = entry;
  const article = element('article', 'model-card');
  const pic = visual(model, index);
  pic.append(badge(status));
  const saved = profile.saved.includes(model.id);
  const mark = button('', 'bookmark', () => toggleSaved(model.id, true));
  mark.dataset.bookmark = model.id;
  mark.setAttribute('aria-label', (saved ? '取消收藏' : '收藏') + '：' + model.name);
  mark.setAttribute('aria-pressed', String(saved)); mark.append(icon('bookmark'));
  const wrapper = element('div', 'card-main');
  const tag = element('div', 'kit-tag', kitText(model.kits));
  tag.style.setProperty('--kit-color', kitColors[Object.keys(model.kits)[0]] || '#698a61');
  const name = element('h3', 'card-title', model.name);
  const note = status === 'excluded' ? reasons[0] : [formatAge(model), model.goals.join('、')].filter(Boolean).join(' · ');
  wrapper.append(tag, name, element('p', 'card-note', note));
  const foot = element('div', 'card-foot');
  const dimensions = element('span', 'footprint');
  dimensions.append(icon('size'), document.createTextNode(model.dimensions ? model.dimensions.slice(0, 2).join(' × ') + ' cm' : '整组占地待核对'));
  dimensions.title = '模型本体占地';
  const inspect = button('看方案', 'details-link', () => openDetail(model.id));
  inspect.setAttribute('aria-label', '查看' + model.name + '方案'); inspect.append(icon('right'));
  foot.append(dimensions, inspect);
  article.append(pic, mark, wrapper, foot);
  return article;
}
function selectView(next, scroll = true) {
  view = next; tab = 'candidates'; take = 12; render();
  if (scroll) $('#library').scrollIntoView();
}
function emptyResults() {
  const empty = element('div', 'empty');
  const isSavedEmpty = view === 'saved' && !entries.length;
  const excludedOnly = entries.length && entries.every(entry => entry.status === 'excluded');
  const heading = isSavedEmpty ? '收藏夹还是空的' : '当前条件下没有方案';
  const hint = isSavedEmpty ? '在模型卡片上点收藏图标，就能把想比较的方案放在这里。'
    : excludedOnly ? '可查看条件不符的方案及原因，也可以调整搭建条件。'
    : '试试其他匹配状态，或调整月龄、空间和套装数量。';
  empty.append(icon(isSavedEmpty ? 'bookmark' : 'filter'), element('h3', '', heading), element('p', '', hint));
  if (isSavedEmpty) empty.append(button('浏览方案库', 'secondary', () => selectView('browse')));
  else if (excludedOnly && tab !== 'excluded') empty.append(button('查看条件不符的方案', 'secondary', () => { tab = 'excluded'; render(); }));
  else empty.append(button('调整搭建条件', 'secondary', () => { $('#filter-panel').open = true; $('#filter-panel').scrollIntoView(); $('#age-input').focus({ preventScroll: true }); }));
  return empty;
}
function render() {
  entries = evaluateModels(models, profile);
  if (view === 'saved') entries = entries.filter(entry => profile.saved.includes(entry.model.id));
  const savedView = view === 'saved';
  $('#collection-title').textContent = savedView ? '我的收藏夹' : '搭建方案库';
  $('#collection-en').textContent = savedView ? 'SAVED MODELS' : 'MODEL LIBRARY';
  for (const [selector, active] of [['#saved-nav', savedView], ['#browse-nav', !savedView]]) {
    const node = $(selector);
    node.classList.toggle('active', active);
    if (active) node.setAttribute('aria-current', 'page'); else node.removeAttribute('aria-current');
  }
  $('#saved-count').textContent = profile.saved.length;
  $('#saved-count').hidden = !profile.saved.length;
  const inTab = (entry, key) => key === 'candidates' ? (savedView || entry.status !== 'excluded') : entry.status === key;
  const tabs = [['candidates', savedView ? '全部收藏' : '候选方案'], ['match', '已匹配'], ['review', '待核对'], ['excluded', '条件不符']];
  $('#status-tabs').replaceChildren(...tabs.map(([key, title]) => {
    const node = button(title + ' ' + entries.filter(entry => inTab(entry, key)).length, 'status-tab' + (tab === key ? ' active' : ''), () => { tab = key; take = 12; render(); document.querySelector('[data-tab="' + key + '"]').focus({preventScroll:true}); });
    node.dataset.tab = key; node.setAttribute('aria-pressed', String(tab === key)); return node;
  }));
  const list = entries.filter(entry => inTab(entry, tab));
  if ($('#sort-input').value === 'area') {
    const area = ({ model }) => model.dimensions ? model.dimensions[0] * model.dimensions[1] : Infinity;
    list.sort((a, b) => area(a) - area(b));
  }
  $('#result-count').textContent = list.length + ' 个方案';
  const grid = $('#results-grid');
  grid.replaceChildren(...(list.length ? list.slice(0, take).map(card) : [emptyResults()]));
  $('.load-more')?.remove();
  if (list.length > take) {
    const more = button('再看 ' + Math.min(12, list.length - take) + ' 个方案', 'secondary load-more', () => {
      const firstNew = take; take += 12; render();
      $('#results-grid').children[firstNew]?.querySelector('.details-link')?.focus({preventScroll:true});
    });
    grid.after(more);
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
function paintDetail(id) {
  const entry = entries.find(item => item.model.id === id) || evaluateModels(models, profile).find(item => item.model.id === id);
  if (!entry) return;
  const {model, status, reasons} = entry;
  const title = element('h2', '', model.name); title.id = 'detail-title';
  const pic = visual(model, models.indexOf(model), true); pic.append(badge(status));
  const facts = element('dl', 'detail-facts');
  const dim = model.dimensions;
  const c = profile.clearance ?? 200;
  for (const [label, value] of [
    ['官方模型编号', model.id], ['官方预计搭建时间', model.assemblyMinutes == null ? '待核对' : model.assemblyMinutes + ' 分钟'],
    ['官方月龄', formatAge(model)], ['动作类型', model.goals.join('、') || '待核对'],
    ['本体长 × 宽 × 高', dim ? dim.join(' × ') + ' cm' : '整组尺寸待核对'],
    ['含四周净距的空间', dim ? (dim[0] + 2*c) + ' × ' + (dim[1] + 2*c) + ' cm' : '待核对']
  ]) {
    const item = element('div'); item.append(element('dt', '', label), element('dd', '', value)); facts.append(item);
  }
  const sources = element('div', 'actions');
  sources.append(externalLink('官方模型页', model.url, 'primary'));
  if (model.instructions && model.instructions !== model.url) sources.append(externalLink('官方搭建说明', model.instructions, 'secondary'));
  const saveButton = button(profile.saved.includes(id) ? '移出收藏夹' : '加入收藏夹', 'secondary', () => {
    toggleSaved(id);
    $('#detail-save')?.focus({preventScroll:true});
  });
  saveButton.id = 'detail-save'; saveButton.prepend(icon('bookmark')); sources.append(saveButton);
  const rules = detailBlock('搭好后，使用前再核对', [
    '按该模型的官方图纸核对零件和紧固点，使用时由成人看护。',
    '室内或硬质地面上的平台高于 60 cm 时，按官方手册固定到墙或地面。另行核对跌落高度和着地区域。'
  ], true);
  rules.append(externalLink('阅读官方安全手册', safetyManual, 'text-button'));
  $('#detail-content').replaceChildren(element('div', 'kit-tag', kitText(model.kits)), title,
    element('p', 'official-name', model.officialName), pic, facts,
    detailBlock('和当前条件的匹配情况', reasons, true), detailBlock('模型说明', [model.note, model.ageNote]), sources, rules);
}
function openDetail(id) { detailId = id; paintDetail(id); $('#detail-dialog').showModal(); $('#detail-dialog').scrollTop = 0; }
$('#detail-dialog').addEventListener('close', () => { detailId = null; });
document.querySelectorAll('dialog').forEach(dialog => {
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
});
$('#browse-nav').addEventListener('click', () => selectView('browse'));
$('#hero-browse').addEventListener('click', () => selectView('browse', false));
$('#saved-nav').addEventListener('click', () => selectView('saved'));
$('#sort-input').addEventListener('change', () => { take = 12; render(); });
$('#goal-input').replaceChildren(new Option('全部动作', ''), ...GOALS.map(goal => new Option(goal, goal)));
$('#goal-input').addEventListener('change', event => { profile.goal = event.target.value; save(); take = 12; render(); });
for (const [selector, key] of Object.entries(inputMap)) {
  const input = $(selector);
  input.max = key === 'ageMonths' ? '1200' : '100000';
  input.addEventListener('input', () => {
    input.setCustomValidity('');
    if (!input.validity.valid) { input.reportValidity(); return; }
    profile[key] = input.value === '' ? null : input.valueAsNumber;
    save(); take = 12; render();
  });
  input.addEventListener('blur', () => { if (!input.validity.valid) input.value = profile[key] ?? ''; });
}
function feedback(text, problem = false) {
  const node = $('#profile-feedback');
  node.textContent = text; node.classList.toggle('error', problem);
}
function showTransfer(value, asLink = false) {
  $('#text-transfer').hidden = false;
  $('#transfer-label').textContent = asLink ? '配置链接' : '配置 JSON';
  $('#transfer-text').value = value;
  $('#import-text').hidden = asLink;
  $('#transfer-text').focus(); $('#transfer-text').select();
}
$('#profile-nav').addEventListener('click', () => {
  paintProfile(); feedback(''); $('#text-transfer').hidden = true; $('#profile-dialog').showModal();
});
$('#show-json').addEventListener('click', () => { showTransfer(exportProfile(profile)); feedback('可复制当前 JSON，或粘贴另一份配置后导入。'); });
$('#select-text').addEventListener('click', () => { $('#transfer-text').focus(); $('#transfer-text').select(); });
$('#copy-link').addEventListener('click', async () => {
  const address = profileLink(profile, publicPage);
  try { await navigator.clipboard.writeText(address); feedback('已复制配置链接，可以发给家人了。'); }
  catch { showTransfer(address, true); feedback('请复制已选中的链接。'); }
});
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
    replaceProfile(importProfile(text)); $('#text-transfer').hidden = true;
    feedback('已导入家庭配置，方案库和收藏夹已更新。');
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
if (matchMedia('(max-width: 700px)').matches) $('#filter-panel').open = false;
loadSharedLink(); syncInputs(); render();
