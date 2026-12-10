import { FURNITURE_OPTIONS } from './furniture-options.js';
import { partNames } from './parts.js';

const $ = selector => document.querySelector(selector);
const keyOf = model => model.key || model.id;
const total = values => values.reduce((sum, n) => sum + n, 0);
const names = { table:'桌子', seat:'椅凳', set:'整套桌椅', other:'任意型号' };

function sourceLabel(model) {
  if (model.componentOf) return '原厂图纸独立组件';
  if (model.sourceType === 'official') return '官方方案';
  return model.sourceType === 'community' ? '社区方案' : '软件模型';
}
function constraints(model) {
  return [model.extra, ...(model.externalEquipment || [])].filter(Boolean).join('、');
}
function maximumExtra(model, plan) {
  if (!model || !plan.ok || !plan.candidates.some(item => keyOf(item) === keyOf(model))) return 0;
  let max = 99 - (plan.held.find(item => item.key === keyOf(model))?.quantity || 0);
  model.bom.forEach((required, i) => { if (required) max = Math.min(max, Math.floor(plan.remaining[i] / required)); });
  return Math.max(0, max);
}
export function createComboPanel({ getData, explainUnlisted, setQuantity, inspect, share, requestFullLibrary, placementNote, visual, element, button, ageWithSource, externalLink }) {
  let kind = 'table', selection = '', modelList = [], previewStamp = '';
  let lastModels, lastPlan;
  const picker = $('#combo-pick'), quantity = $('#combo-quantity'), search = $('#combo-find');
  const heldCount = (plan, key) => plan.held.find(item => item.key === key)?.quantity || 0;
  function modelAction(model, label, style) {
    if (model.componentOf) return externalLink('打开组件图纸', model.instructions || model.url, style);
    return button(label, style, () => inspect(keyOf(model)));
  }
  function refreshPicker() {
    const { models, plan } = getData(), byKey = new Map(models.map(model => [keyOf(model),model]));
    const query = search.value.trim().toLocaleLowerCase();
    modelList = kind === 'other'
      ? models.filter(model => !query || [model.id, model.name, model.officialName].join(' ').toLocaleLowerCase().includes(query))
        .map(model => ({ model, label:model.name, key:keyOf(model) }))
      : FURNITURE_OPTIONS.filter(item => item.kind === kind && byKey.has(item.key)).map(item => ({...item, model:byKey.get(item.key)}));
    const previous = selection;
    picker.replaceChildren(...modelList.map(item => new Option(item.label + ' · ' + item.model.id, item.key)));
    if (!modelList.length) picker.add(new Option('没有找到型号', ''));
    selection = modelList.some(item => item.key === previous) ? previous : (modelList[0]?.key || '');
    picker.value = selection; picker.disabled = !modelList.length;
    refreshPreview(plan);
  }
  function refreshPreview(plan = getData().plan) {
    const item = modelList.find(item => item.key === selection), model = item?.model;
    paintPlacement(model);
    const max = maximumExtra(model, plan);
    const stamp = [selection,item?.label,item?.note,model?.ageSource,model?.minMonths].join('/');
    if (previewStamp !== stamp) {
      previewStamp = stamp;
      const preview = $('#combo-preview'); preview.replaceChildren();
      if (model) {
        const image = visual(model, 1);
        const facts = element('div','combo-preview-facts');
        facts.append(element('b','',model.name),element('small','',sourceLabel(model) + ' · ' + ageWithSource(model) + ' · ' + model.structuralCount + ' 件'));
        if (item.note) facts.append(element('small','',item.note));
        if (model.componentOf) facts.append(element('small','',model.ageNote));
        if (constraints(model)) facts.append(element('small','',constraints(model)));
        facts.append(modelAction(model, '看模型与图纸', 'text-button'));
        preview.append(image, facts);
      }
    }
    const count = quantity.valueAsNumber;
    $('#combo-add').disabled = !Number.isInteger(count) || count < 1 || count > max;
    let hint = '';
    if (!model) hint = '可以换个名称或直接输入模型编号。';
    else if (!plan.ok) hint = '请先处理已保留清单中的问题。';
    else if (!max) {
      const shortages = model.bom.map((n,i) => n > plan.remaining[i] ? partNames[i] + '差 ' + (n-plan.remaining[i]) + ' 件' : '').filter(Boolean);
      hint = shortages.length ? '余料不足：' + shortages.slice(0,3).join('，') + '。' : explainUnlisted(model) || '此款有未覆盖的用件或附件，需要按图另行核对。';
    } else hint = '按当前余料，最多可再保留 ' + max + ' 份。';
    $('#combo-limit').textContent = hint;
  }
  function paintPlacement(model) {
    const note = placementNote(model);
    const line = $('#combo-item-placement');
    line.hidden = !note;
    line.textContent = note && '这款单独摆放 · ' + note;
  }
  function changeKind(next) {
    kind = next; selection = ''; quantity.value = '1';
    $('#combo-search-label').hidden = next !== 'other';
    document.querySelectorAll('[data-combo-kind]').forEach(node => node.setAttribute('aria-pressed',String(node.dataset.comboKind === next)));
    refreshPicker();
    if (next === 'other') requestFullLibrary();
  }
  $('#combo-kinds').replaceChildren(...Object.entries(names).map(([key,label]) => {
    const node = button(label, 'combo-kind', () => changeKind(key)); node.dataset.comboKind = key; node.setAttribute('aria-pressed',String(key===kind)); return node;
  }));
  picker.addEventListener('change',()=>{ selection = picker.value; quantity.value = '1'; refreshPreview(); });
  search.addEventListener('input',()=>{ quantity.value='1';refreshPicker(); });
  quantity.addEventListener('input',()=>refreshPreview());
  $('#combo-add').addEventListener('click',()=>{
    const plan = getData().plan, count = quantity.valueAsNumber;
    if (selection && Number.isInteger(count) && count > 0) setQuantity(selection, heldCount(plan,selection) + count);
  });
  $('#combo-share').addEventListener('click',share);
  function paintHeld(plan) {
    const held = $('#combo-held');
    const focused = document.activeElement;
    const previousRow = focused?.closest('#combo-held .combo-held-row');
    const rowIndex = previousRow ? Array.from(held.children).indexOf(previousRow) : -1;
    $('#combo-held-count').textContent = plan.held.length ? plan.held.length + ' 款 · 共 ' + total(plan.held.map(item => item.quantity)) + ' 份' : '0 份';
    if (!plan.held.length) {
      held.replaceChildren(element('p','combo-empty','保留清单是空的。可以先选一张桌子，再加入想保留的椅凳。'));
      if (previousRow) (picker.disabled ? $('#combo-find') : picker).focus();
      return;
    }
    held.replaceChildren(...plan.held.map(({key,quantity,model})=>{
      const row = element('div','combo-held-row'), info = element('div','combo-held-info');
      row.dataset.heldKey = key;
      if (model) {
        const name = element('b','',model.name);
        info.append(name,element('small','',model.id+' · '+sourceLabel(model)+' · '+ageWithSource(model)+' · '+(model.structuralCount*quantity)+' 件'));
        if (model.componentOf && model.ageNote) info.append(element('small','',model.ageNote));
        info.append(modelAction(model,'模型与图纸','held-detail'));
        if (constraints(model)) info.append(element('small','combo-extra',constraints(model)));
      } else info.append(element('b','',key),element('small','','型号资料尚未载入'));
      const step = element('div','combo-adjust');
      const less = button('−','',()=>setQuantity(key,quantity-1));
      const more = button('+','',()=>setQuantity(key,quantity+1));
      less.setAttribute('aria-label','减少一份 '+key);more.setAttribute('aria-label','增加一份 '+key);
      more.disabled = !model || maximumExtra(model,plan) === 0;
      const remove = button('移除','text-button held-remove',()=>setQuantity(key,0));remove.setAttribute('aria-label','移除全部 '+key);
      less.dataset.adjust = 'less'; more.dataset.adjust = 'more'; remove.dataset.adjust = 'remove';
      step.append(less,element('span','',String(quantity)),more,remove);row.append(info,step);return row;
    }));
    if (previousRow) {
      const currentRow = Array.from(held.children).find(row => row.dataset.heldKey === previousRow.dataset.heldKey);
      const nearestRow = currentRow || held.children[Math.min(rowIndex, held.children.length - 1)];
      const sameControl = currentRow && focused.dataset.adjust && currentRow.querySelector('[data-adjust="' + focused.dataset.adjust + '"]:enabled');
      const target = sameControl || nearestRow.querySelector('.held-detail, [data-adjust]:enabled');
      target?.focus({ preventScroll: true });
    }
  }
  function paintInventory(plan) {
    const meter = $('#combo-meter');
    const figures = [['库存',total(plan.inventory)],['已占用',total(plan.used)],['剩余',total(plan.remaining)]];
    meter.replaceChildren(...figures.map(([label,count])=>{ const cell=element('div');cell.append(element('small','',label),element('b','',count+' 件'));return cell; }));
    const issues = $('#combo-issues');issues.hidden = plan.ok;
    if (!plan.ok) {
      const reasons = (plan.issues || []).map(issue => {
        const node = element('p','',issue.message);
        if (issue.sourceUrl) node.append(' ',externalLink('查看资料', issue.sourceUrl, 'held-detail'));
        return node;
      });
      const missing = (plan.missing || []).map(item => item.name + '差 ' + item.shortage + ' 件').join('，');
      issues.replaceChildren(element('b','','请先调整保留清单'), ...reasons);
      if (missing) issues.append(element('p','',missing));
    }
    const table = element('table','parts-table'),head = element('thead'),body=element('tbody'),titles=element('tr');
    ['零件','库存','保留需要','剩余'].forEach(label=>titles.append(element('th','',label)));head.append(titles);
    partNames.forEach((part,i)=>{
      if (!plan.inventory[i] && !plan.required[i]) return;
      const row=element('tr',plan.required[i]>plan.inventory[i]?'shortage':'');
      [part,plan.inventory[i],plan.required[i],plan.remaining[i]].forEach(value=>row.append(element('td','',String(value))));body.append(row);
    });
    table.append(head,body);$('#combo-quantities-body').replaceChildren(table);
  }
  function render() {
    const {plan,models} = getData();
    if (plan === lastPlan && models === lastModels) {
      paintPlacement(modelList.find(item => item.key === selection)?.model);
      return;
    }
    if (models!==lastModels) refreshPicker(); else refreshPreview(plan);
    lastModels=models;lastPlan=plan;
    paintHeld(plan);paintInventory(plan);
  }
  function detail(model) {
    const {plan} = getData(),key=keyOf(model),max=maximumExtra(model,plan);
    const section=element('section','detail-block combo-detail');
    const held=heldCount(plan,key);
    section.append(element('h3','','按组合余料再搭一份'));
    const message = !plan.ok ? '先解决保留清单中的缺件或型号问题，再判断能否加搭。'
      : max ? '现有余料逐项足够，最多可再搭 '+max+' 份。' : '此款未通过余料核对，请检查下表及附件要求。';
    section.append(element('p','',(held?'当前已保留本款 '+held+' 份。':'')+message));
    if (!max && plan.ok) {
      const issue = explainUnlisted(model);
      if (issue) section.append(element('p','combo-extra',issue));
    }
    if (constraints(model)) section.append(element('p','combo-extra','附件核对：'+constraints(model)));
    const table=element('table','parts-table'),head=element('thead'),hdr=element('tr'),body=element('tbody');
    ['登记用件','再搭一份需','当前剩余'].forEach(label=>hdr.append(element('th','',label)));head.append(hdr);
    model.bom.forEach((required,i)=>{ if(!required)return;const row=element('tr',required>plan.remaining[i]?'shortage':'');
      [partNames[i],required,plan.remaining[i]].forEach(value=>row.append(element('td','',String(value))));body.append(row); });
    table.append(head,body);section.append(table);
    const add=button('再加入一份','primary',()=>setQuantity(key,held+1));add.disabled=!max;section.append(add);
    section.append(element('p','combo-space','净空数值按单个模型计算。请分别标出所有保留模型、这款模型和出入口的位置，再量整组空间。'));
    return section;
  }
  function suggest(key) {
    const { models } = getData();
    const model = models.find(item => keyOf(item).toLowerCase() === key.toLowerCase());
    if (!model) return false;
    const match = FURNITURE_OPTIONS.find(item => item.key === keyOf(model));
    search.value = match ? '' : keyOf(model);
    changeKind(match?.kind || 'other');
    selection = keyOf(model);
    picker.value = selection;
    refreshPreview();
    return true;
  }
  return { render, detail, suggest };
}
