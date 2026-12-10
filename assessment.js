import { KITS } from './engine.js';
import { getPlayActivities } from './discovery.js';
import { assessParts, inventoryFromKits } from './parts.js';

const observations = {
  '爬行钻洞': '观察孩子是否愿意自己进入、转身和退出，同时确认你能从外侧看见出口。',
  '扶站扶走': '观察孩子怎样扶住横杆、侧步和蹲回地面，尤其留意手从一根杆移到另一根杆的位置。',
  '攀爬跨步': '先找出第一处落脚点和原路退下的位置，观察孩子能否主动停下或退回。',
  '滑行': '分别检查上坡入口、顶部转向处和出口，确认成人能够同时照看到上下两端。',
  '角色游戏': '从孩子实际能进出的那一侧观察，看她是否愿意来回走动、藏身或和大人轮流玩。',
  '桌面活动': '看孩子能否自己接近桌边或进出座位，也要量坐下和起身需要的空间。',
  '球类游戏': '沿取球、滚球和拾球的路线检查开口和周边空地，再核对图纸里的球或布件。',
  '乘骑推行': '先按图纸核对轮组、轴承和转向装置，再量移动路线以及停车所需的空地。'
};

function roomAssessment(entry, profile) {
  const d = entry.model.dimensions;
  if (!d) return '整组外形尺寸待核实。先从图纸量出所有构件摆好后的外包长宽，分体桌椅还要把座椅实际位置计入。';
  const margin = profile.clearance ?? 200;
  const [l, w] = d;
  const length = l + 2 * margin, width = w + 2 * margin;
  const area = (l * w / 10000).toFixed(2);
  const needed = `本体占地约 ${area} m²。每边预留 ${margin} cm 后，矩形净空需 ${length} × ${width} cm。`;
  if (profile.roomLength == null || profile.roomWidth == null) return needed + '填写无家具阻挡的净长和净宽后，可核对摆放方向。';
  const straight = [profile.roomLength - length, profile.roomWidth - width];
  const turned = [profile.roomLength - width, profile.roomWidth - length];
  const loss = gaps => gaps.reduce((sum, gap) => sum + Math.max(0, -gap), 0);
  const rotate = loss(turned) < loss(straight);
  const [a, b] = rotate ? turned : straight;
  const diff = (value, axis) => `${axis}${value < 0 ? '还差' : '余'} ${Math.round(Math.abs(value) * 10) / 10} cm`;
  return needed + `${rotate ? '长宽互换摆放' : '按标注方向摆放'}，${diff(a, '长边方向')}、${diff(b, '宽边方向')}。`;
}

function closestSmallerMix(entry, kits) {
  const series = entry.kitOptions[0];
  if (!series || series.length < 2) return '';
  const choices = series.map(omit => {
    const remaining = series.filter(key => key !== omit);
    const inventory = inventoryFromKits(Object.fromEntries(remaining.map(key => [key, kits[key]])));
    const result = assessParts(entry.model, inventory);
    return { remaining, result };
  });
  choices.sort((a, b) => a.result.referenceMissingTotal - b.result.referenceMissingTotal);
  const { remaining, result } = choices[0];
  const first = result.referenceMissing[0];
  if (!first) return '';
  return `只用 ${remaining.map(k => KITS[k]).join(' + ')} 会少 ${result.referenceMissingTotal} 件，其中${first.name}差 ${first.shortage} 件。`;
}

function materials(entry, profile) {
  const { stock, kitOptions, minKitTypes } = entry;
  if (!stock.available) {
    const largest = [...stock.referenceMissing].sort((a, b) => b.shortage - a.shortage).slice(0, 3);
    return `参考口径下仍差 ${stock.referenceMissingTotal} 件。` + largest.map(line => `${line.name}差 ${line.shortage} 件`).join('，') + '。';
  }
  const mixes = kitOptions.map(combo => combo.map(key => KITS[key]).join(' + '));
  const combination = mixes.length ? `按目前各系列的盒数，最少用到 ${minKitTypes} 类套装。可用组合为 ${mixes.join(' 或 ')}。` + closestSmallerMix(entry, profile.kits) : '';
  if (stock.exceptions.length) return combination + '逐项核对时有差额：' + stock.exceptions.map(line => `${line.name}缺 ${line.shortage} 件`).join('，') + '。按原图纸确认具体型号与用途后再搭。';
  const scarce = stock.lines.filter(line => line.required && line.owned === line.required)
    .sort((a, b) => b.required - a.required).slice(0, 3);
  const tight = scarce.length ? '其中' + scarce.map(line => `${line.name}（${line.required} 件）`).join('、') + '用完后没有余量。' : '各类已登记用件均有库存覆盖。';
  return combination + tight;
}

function buildEffort(model, lines) {
  const categories = lines.filter(line => line.required > 0).length;
  const time = model.assemblyMinutes != null ? `资料标注搭建约 ${model.assemblyMinutes} 分钟。` : '现有资料未列搭建时间。';
  return `清单列出 ${categories} 类、${model.structuralCount} 件用料。${time}本页按清单件数分档：少于 75 件为简易，75 至 149 件为进阶，150 件起为复杂。件数衡量分拣工作量，平台高度和动作难度另行核对。`;
}

function checkDetail(model) {
  const tags = model.features ?? [];
  if (model.extra) return model.extra;
  if (tags.includes('秋千') || tags.includes('蹦床')) return '悬挂或弹性附件须按对应图纸确认固定位置、附件型号与周围活动范围。50 类零件清单未完整涵盖绳、带、弹性件。';
  if (tags.includes('泳池') || tags.includes('球池')) return '核对池体内衬、布件和入口。若方案涉及水，活动时须由成人全程看护。';
  if (tags.some(tag => ['塔架', '平台', '学习塔', '桥', '平衡桥'].includes(tag))) return '按图纸找到孩子脚下的最高平台，核对侧面开口和着地面。室内或硬地上平台高度超过 60 cm 时，官方手册要求永久固定。';
  if (tags.includes('滑道') || tags.includes('坡道')) return '核对坡面固定点、板面方向和出口净空，并在使用前逐一检查管件与板件的螺丝。';
  return '逐个核对图纸的管件和板件紧固点、开口与地面接触位置。表里的总高无法代替平台高度或自由跌落高度。';
}

export function assessDesign(entry, profile) {
  const model = entry.model;
  const activities = getPlayActivities(model);
  const chosen = activities.includes(profile.goal) ? profile.goal : activities[0];
  const age = model.minMonths == null ? '起始月龄待核实。' : (
    (model.ageSource === 'manufacturer' ? '制造商标注 ' : '参考目录标注 ') + model.minMonths + ' 个月起。'
  );
  const comparison = profile.ageMonths == null || model.minMonths == null ? '' :
    (profile.ageMonths < model.minMonths ? `按当前月龄还差 ${model.minMonths - profile.ageMonths} 个月，可先收藏。` : '当前月龄已达到这个起点。');
  const activity = chosen ? observations[chosen] : '可先打开原图纸，确认这个造型实际提供的动作和进出路线。';
  return [
    { title: '玩什么，怎样观察', text: [age, comparison, activity].join('') },
    { title: '现有套装怎样搭配', text: materials(entry, profile) },
    { title: '摆在家里还余多少', text: roomAssessment(entry, profile) },
    { title: '搭建和换搭工作量', text: buildEffort(model, entry.stock.lines) },
    { title: '使用前的重点核对', text: checkDetail(model) }
  ];
}
