import { partNames } from './parts-data.js';

// QUADRO A0295 manual, pages 2–10 (desk) and 11–13 (stool). Page 14 shows both.
// https://quadroworld.com/files/qdf/A0295.qdf
// SHA-256 01d14065c2c059c9fd8b390a77fefbfe1ae4d21413d17976b1b7763a5d8525b7
// The QDF contains two disconnected tube frames, with 41 and 8 connectors. Connector
// socket masks identify the actual connector type, including unused sockets. Each panel's
// four mounting corners belong to exactly one frame. All wheel hardware belongs to the desk.
// The two independently counted bills sum exactly to all 50 columns of the A0295 library row.
const sources = {
  A0295: { slug: 'kids-desk-for-crafting-drawing-with-storage', wholeAge: 12 },
  A0169: { slug: 'toddler-play-table-with-chair', wholeAge: 18 },
};
const componentDefinitions = [
  {
    id: 'A0295', key: 'A0295-stool', name: '方形矮凳', feature: '椅凳', dimensions: [45, 45, 25], page: 11,
    note: '原厂图纸第 11–13 页单独搭这张 25 cm 高的矮凳。凳面用一块整板，两个侧面各用一块半板。',
    quantities: { 2: 6, 5: 2, 9: 4, 12: 7, 16: 1, 17: 2 },
  },
  {
    id: 'A0295', key: 'A0295-desk', name: '带收纳架的手工桌', feature: '桌子', dimensions: [138, 65, 145], page: 2,
    note: '原厂图纸第 2–10 页搭桌体和上方收纳架。桌体进深 65 cm，桌前还要为进出和放凳留位置。',
    quantities: { 0: 4, 1: 10, 2: 6, 3: 1, 4: 11, 5: 8, 6: 1, 9: 13, 12: 53, 16: 7, 17: 7, 20: 2, 21: 1, 22: 1 },
  },
  // https://quadroworld.com/files/qdf/A0169.qdf
  // SHA-256 65673bff7d1aaf7f2b03ec29f2b320442adf720fd9e40c33da9e65ff176bc46e
  // The desk is the 19-connector frame. The 10-connector chair accounts for the
  // remaining {1:2, 2:2, 5:6, 9:6, 12:7, 16:1}, reconciling all 50 columns.
  {
    id: 'A0169', key: 'A0169-table', name: '双板面小游戏桌', feature: '桌子', dimensions: [85, 85, 85], page: 1,
    note: '原厂图纸第 1–3 页右侧是桌体。两块整板拼成平桌面，另外四块板装在侧面。85 cm 的总高度量到上方围杆。',
    quantities: { 1: 5, 2: 2, 4: 2, 5: 8, 6: 2, 12: 26, 16: 6 },
  },
];

// These components participate only in the combination planner, outside the catalog counts.
export const COMBO_COMPONENTS = componentDefinitions.map(({ id, key, name, feature, dimensions, page, note, quantities }) => {
  const bom = partNames.map((_, index) => quantities[index] ?? 0);
  const structuralCount = bom.reduce((sum, count) => sum + count, 0);
  const goals = feature === '桌子' ? ['桌面活动'] : [];
  return {
    id, key, code: key, name, kind: 'official', sourceType: 'official', componentOf: id,
    bom, structuralCount, features: [feature], tags: [feature], goals, activityCount: goals.length,
    dimensions, dimensionSource: 'manufacturer', ages: [], minMonths: null, maxMonths: null, ageSource: null,
    ageNote: `QUADRO 为完整 ${id} 标注 ${sources[id].wholeAge} 个月起，未单独标注这个构件的起始月龄。`,
    kits: {}, externalEquipment: [], complexity: structuralCount >= 75 ? '进阶' : '简易', assemblyMinutes: null,
    url: `https://quadroworld.com/en/designs/${id.toLowerCase()}/${sources[id].slug}`,
    instructions: `https://quadroworld.com/files/designs/${id}.pdf#page=${page}`, image: null, designFile: null,
    note, focus: note, extra: '', officialName: '',
  };
});

export const FURNITURE_OPTIONS = [
  { key: 'A0295-stool', kind: 'seat', label: '单独一张方形矮凳', note: '45 × 45 × 25 cm，用 22 件登记零件。图纸第 11–13 页给出完整凳子，单件月龄未标。' },
  { key: 'M36', kind: 'seat', label: '开放底座小靠背椅', note: '社区作者图纸中的单椅，40 × 40 × 60 cm。座面和靠背各用一块整板，社区标为 12 个月起。' },
  { key: 'M34', kind: 'seat', label: '横杆靠背小椅', note: '社区图纸用一块整板作座面，后面是开放横杆。整椅 40 × 40 × 60 cm，社区标为 12 个月起。' },
  { key: 'M35', kind: 'seat', label: '框底靠背小椅', note: '社区图纸在椅脚间围了一圈底框，座面和靠背各用一块整板。整椅 40 × 40 × 60 cm，社区标为 12 个月起。' },
  { key: 'M37', kind: 'seat', label: '双扶手靠背小椅', note: '社区图纸显示一张带两侧扶手的椅子，40 × 40 × 60 cm。社区标为 12 个月起。' },
  { key: 'M382', kind: 'seat', label: '三面围起的小方座', note: '社区作者将它列为椅子，图纸有低座面、侧栏和靠板。40 × 40 × 40 cm，社区标为 6 个月起。' },
  { key: 'A0160', kind: 'seat', label: '厨房座椅', note: '官方单椅图纸用一套 Beginner。整椅 65 × 45 × 85 cm，官方标为 18 个月起。' },

  { key: 'A0169-table', kind: 'table', label: '单独一张双板面小游戏桌', note: '桌面由两块整板并排拼成，桌体含侧框占 85 × 85 cm。只用 51 件登记零件，图纸第 1–3 页右侧为桌体。单桌月龄未标。' },
  { key: 'A0295-desk', kind: 'table', label: '单独一张带架手工桌', note: '原厂图纸第 2–10 页搭成桌体，用 125 件登记零件。138 × 65 × 145 cm，单件月龄未标。' },

  { key: 'M503', kind: 'set', label: '连体矮桌和座位', note: '社区目录将它列为桌椅。作者图纸把桌面和矮座连成一体，整件 80 × 80 × 40 cm，社区标为 12 个月起。' },
  { key: 'M265', kind: 'set', label: '带置物架的长桌与矮凳', note: '社区原图画有长桌、置物层架和独立矮凳。整组按同一份清单扣件，桌前另留拉凳的位置。' },
  { key: 'A0295', kind: 'set', label: '带架书桌和方形矮凳', note: '原厂图纸第 14 页展示整组。桌体深 65 cm，独立矮凳高 25 cm。整组用 147 件登记零件，官方标为 12 个月起。' },
  { key: 'A0294', kind: 'set', label: '大手工桌和带靠背的小凳', note: '原厂整组为一套 Evolution，桌体 165 × 125 × 98 cm，独立小凳 45 × 45 × 55 cm。官方标为 12 个月起。' },
  { key: 'A0169', kind: 'set', label: '转角游戏桌和小椅', note: '一套 Adventure 的原厂方案。图纸分别搭出桌与椅，整套清单覆盖两件，官方标为 18 个月起。' },
  { key: 'B0074', kind: 'set', label: '沙水桌、靠椅与脚踏', note: '官方标为 12 个月起，除一套 Evolution 外还要求一件 XS 池内衬。参考库零件清单漏列了内衬，须另外核实。' },
];
