// The 35/15 cm tubes span 40/20 cm between joint centres. A straight frame
// extends a further 2.5 cm beyond the joint centre at each end. The model's
// listed outline (including any ramp) is compared without rounding it down.
export const MAX_GRID = 20; // Covers the 765 cm maximum in the complete reference catalogue.
export const outerSpan = units => units * 40 + 5;
export const enclosingGrid = cm => Math.max(0.5, Math.ceil((cm - 5) / 20) / 2);
export const emptyPlacement = () => ({ length: null, width: null, walls: 0 });
export const placementActive = p => p.length != null || p.width != null || p.walls > 0;
export const wallNames = ['不限', '一面朝墙', '两面朝相邻墙'];

function gridLimit(value) {
  if (value == null) return null;
  if (!['string', 'number'].includes(typeof value) || String(value).trim() === '') throw new Error('格数需为半格或整格。');
  const n = Number(value);
  if (!Number.isInteger(2 * n) || n < 0.5 || n > MAX_GRID) throw new Error('格数需在 0.5 至 20 格之间，以半格递增。');
  return n;
}

export function readPlacement(value) {
  if (value === undefined) return emptyPlacement();
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('占地与靠墙条件格式无效。');
  const walls = value.walls === undefined ? 0 : value.walls;
  if (![0, 1, 2, '0', '1', '2'].includes(walls)) throw new Error('靠墙条件需为不限、一面或两面相邻墙。');
  return { length: gridLimit(value.length), width: gridLimit(value.width), walls: Number(walls) };
}

export function placementFromParams(params) {
  return readPlacement({ length: params.get('gridL'), width: params.get('gridW'), walls: params.get('walls') ?? 0 });
}

export function placementSummary(p) {
  const limits = [];
  if (p.length != null) limits.push('长 ≤ ' + p.length + ' 格');
  if (p.width != null) limits.push('宽 ≤ ' + p.width + ' 格');
  if (p.walls) limits.push(wallNames[p.walls]);
  return limits.join(' · ') || '不限';
}

// Each entry is an individual reading of the linked model drawing, based on the
// position of entries, ramps, seats or exterior panels. Two means adjacent
// faces in a single orientation. It does not imply zero clearance or anchorage.
const layouts = {
  A0027: [1, '低台外侧有长围板，可用它标定朝墙的一面。带开口的一侧供孩子进出。'],
  A0032: [1, '长桌边可沿墙方向布置，配椅从开放边进出。按拉开椅子后的实际摆位量宽。'],
  A0065: [2, '长凳呈折角。可把外折角朝相邻墙面，内折角两条座位前沿都留作落座通道。'],
  A0066: [1, '可从有侧板的高桌端部规划一道墙，桌子前后的使用位置留在开放区。'],
  A0067: [1, '从吧台的端部考虑墙面，保留顶棚下前、后两侧的站位。'],
  A0070: [1, '选择大桌的一条固定外边朝墙，小椅和坐入位置保留在另一边。'],
  A0071: [1, '尖顶吧台可先从端框一侧规划墙面，长向两侧保留给取放物品和角色游戏。'],
  A0075: [2, '桌面呈 L 形，两条外边可规划到墙角方向。保留内角的进出位置和座前空间。'],
  A0261: [2, '厂家将此款列为墙角设计。按图让隧道两端和坡道出口通向活动区域。', 'https://quadroworld.com/en/designs/a0261/beautiful-corner-wall-design-with-semi-enclosed-area-tunnel-ramp'],
  A0255: [2, '围合区的两条相邻围边可朝向墙角，围栏缺口及其外侧入口朝房间。'],
  A0165: [2, '球池的相邻围板可朝向墙角，入口和成人照看的位置留在开放侧。'],
  A0136: [1, '坡脚和低踏板分处塔旁，沿高塔背侧规划一面墙，两处上下点朝外。'],
  A0138: [1, '低屋、围板与坡道横向相接，沿结构背侧排布，给坡脚与屋口留出活动面。'],
  A0139: [1, '滑道和阶梯各占一条路线。选主平台背侧朝墙，滑出口与最低一级踏步都朝开放区。'],
  A0147: [1, '长条模型可沿一面墙的方向排布，两端的低平台和坡口留出通道。'],
  A0150: [1, '舞台后部为直框，正面小坡和侧面的低台宜朝向活动区。'],
  A0152: [1, '小屋与连桥沿一条长轴布置，选一条长侧边朝墙，桥端和小屋出入口保持畅通。'],
  A0166: [1, '选塔身带侧板的一边朝墙，短坡的低端和相邻的低台朝外。'],
  A0186: [1, '可从有整块侧板的塔侧规划墙面，滑道低端和可钻入的开口朝外。'],
  A0185: [1, '小座位的竖板侧可朝墙。让较低的踏面及上座的方向朝活动区。'],
  A0196: [1, '平台外的踏板是接近位置，规划一面墙时留出踏板这一端和成人站位。'],
  A0197: [1, '从桌面上方长横杆的一侧规划墙面，座位和收纳袋仍应能从开放侧使用。'],
  A0198: [1, '可沿桌子的侧板方向规划一道墙，让低座与收纳袋朝房间。'],
  A0199: [2, '从转角桌的外折边规划两面墙，配凳和取用游戏袋的方向留在内角一侧。'],
  A0200: [1, '收纳塔和转角座椅由不同框架组成。可沿一面墙的方向排列，留出拿取物品和入座处。'],
  A0201: [1, '从桌面后方长横杆的一侧规划墙面，小凳的进出和侧边的收纳袋各需留空。'],
  A0202: [1, '置物桌可从架子背侧规划墙面。配椅留在开放侧，量进深时包括座位。'],
  A0203: [2, '架体呈折角。按原图将外折边朝向相邻墙面，给内侧的桌面与座位留出通道。'],
  A0204: [2, '从转角置物架外侧规划墙角，配座和取用搁板的位置均留在架子内侧。'],
  A0205: [1, '多人长桌两边都有活动位。可选一个桌端朝墙，长边保持可进入。'],
  A0206: [2, '可从置物架背面和书桌侧端规划两面墙，前方的矮座留有进出位置。'],
  A0207: [1, '沿长桌后方横杆的一面规划墙面，正面的两个操作位置仍可并排使用。'],
  A0208: [1, '长桌与置物架形成转折，先从架体背侧规划一道墙，留下桌边和架前的活动位置。'],
  A0210: [1, '可沿高架背侧规划一道墙，量另一侧空间时把宽凳和坐入位置一起计入。'],
  A0211: [1, '创作桌带侧边操作位，从另一端规划墙面，保留前方和侧方的操作区域。'],
  A0213: [1, '塔侧有竖板，正面是带扶杆的小坡。规划时让坡口和平台侧边朝房间。'],
  A0214: [1, '从塔身带竖板的一侧规划墙面，低平台与外侧的上下位置留在房间一侧。'],
  A0287: [1, '双开间屋身有半墙，可从有板的一条边规划墙面，其余开放面用于进出和照看。'],
  A0295: [2, '书架背侧和桌端可朝向墙角，独立矮凳留在桌前。整组进深按实际凳位复量。'],
  A0296: [1, '从顶棚桌体的侧框规划一道墙，保留桌边和小凳的进出位置。'],
  A0297: [1, '可沿长桌后边规划一道墙，配套长凳的座前空间和两端通道另量。'],
  A0308: [1, '斜顶小塔旁是坡道与低区。选塔身外侧朝墙，坡道低端与低区入口朝外。'],
  A0316: [1, '坡道与另一端的斜架都通向顶部。沿与坡道平行的侧面规划一道墙，两端各留出接近位置。'],
  B0055: [2, '可从池屋与滑道相反的一端、以及与转盘相反的长边规划墙角。让滑道出口、转盘和成人照看池内的位置朝开放区。原图另用 S 号池布。'],
  B0056: [1, '沿通道的一条长边规划墙面，两头的通行位置及小滑坡出口均需留空。'],
  B0062: [1, '可从高塔背侧规划一面墙，前方的坡脚和低踏台都要留有接近空间。'],
  B0070: [1, '可选有侧板的屋身一面朝墙，两个斜顶下的开放面仍要能从房间进入。'],
  B0087: [1, '把有低踏步的端部朝向房间，沿与踏步平行的侧栏规划一道墙，同时保留成人接近的位置。'],
  B0124: [1, '坡道串接高低平台。沿路线的侧边规划一面墙，两端坡脚和侧踏台留在活动区。'],
  B0127: [1, '沿长坡路线的侧边规划一面墙，同时保留坡道低端和另一端的踏步入口。'],
  M32: [1, '原作者的实搭图采用一字排开的高塔与球池。可从池后围板规划一道墙，让长坡、矮踏台和池前方都朝房间。'],
  M35: [2, '靠背和一条椅侧可朝向墙角，坐入和起身从座前及另一侧进行。'],
  M36: [2, '从高靠背和一条椅侧规划墙角，座前方留出落座空间。'],
  M37: [2, '可从椅背及一条扶手外侧规划墙角，扶手之间的正面入口朝房间。'],
  M38: [2, '可将靠背和一条扶手的外侧朝向墙角，座面前方保持通畅。'],
  M39: [2, '双座长椅的靠背和一个端部可朝向相邻墙面，两人的座位前沿均需可接近。'],
  M40: [1, '从靠背的一侧规划墙面，椅前通道和旁边小桌的操作边留出空间。'],
  M48: [1, '斜面桌板有固定的操作方向，可从高的一端规划墙面，低的一端留给使用者。'],
  M99: [1, '小舱与低踏台之间有围板。从舱的实板端规划一道墙，把开放门框、踏台和宽坡下端留给进出。'],
  M111: [1, '可从小屋端部的高侧板规划一道墙，坡脚、台阶和屋下的开口仍可从活动区接近。'],
  M118: [1, '低围区接一方平台，坡道从平台外侧伸出。从围区的封板端规划墙面，给坡道和另一侧踏台留出空间。'],
  M122: [1, '长坡的一侧带扶杆，另一侧连着小平台与长方形框。沿长坡外侧规划一道墙，让坡脚和框体的开口朝活动区。'],
  M134: [1, '可沿门廊侧后方规划一道墙，坡脚与另一侧踏台都要朝开放区域。'],
  M135: [1, '选屋身的一个侧面朝墙，保留坡脚和双层踏台两个接近方向。'],
  M136: [1, '可从小屋的实板侧规划墙面，短坡入口与旁边方格的开口朝房间。'],
  M137: [2, '可沿矮舱外侧的围板折角规划两面墙。把短坡低端和进舱开口朝房间，并留出够到舱内的空间。'],
  M139: [1, '高塔外侧可朝一面墙，坡脚和相邻攀爬格应分别留有通道。'],
  M146: [1, '小舱和长横栏排成一列。从横栏的背侧规划墙面，让舱前开口与末端短坡都能从房间进入。'],
  M168: [1, '沿小屋的一条长侧边规划墙面，让两端入口和坡脚保持畅通。'],
  M170: [1, '可沿宽坡的一条长边规划墙面。坡脚及顶棚平台的另一侧保持可接近。'],
  M173: [1, '从屋身侧面规划一道墙，把前坡和旁边低踏级留在开放区。'],
  M179: [1, '沿塔身和矮围区的背侧规划墙面。坡道入口与围区开口均应朝外。'],
  M194: [1, '沿长坡的一侧规划墙面，给坡脚及另一端的低踏台分别留出空间。'],
  M233: [1, '选小屋的一条侧边朝墙，把前方的短梯和下层开口留给进出。'],
  M239: [1, '宽坡和带转盘的侧框占了两个方向。可从高框背侧规划一道墙，坡脚和转盘的操作位置留在开放区。'],
  M243: [1, '塔下坡口和侧边围池各需留出接近位置。沿塔和围区的后侧规划一道墙，池内仍应能从房间直接照看到。'],
  M244: [1, '可沿小屋和围区的背侧规划一面墙，坡道低端与矮围区保持可接近。'],
  M249: [1, '选尖顶小架的一条侧边朝墙，长坡低端及通往上方平台的一侧朝外。'],
  M265: [2, '可把桌后置物架与桌端朝向相邻两墙，矮座从桌前进出。按实际凳位再量一次整组。'],
  M296: [1, '可从船舱外围板的一侧规划墙面，给斜坡入口和进舱位置留下空间。'],
  M347: [1, '可沿平台后侧规划墙面，宽坡低端与侧围区的开口朝房间。'],
  M410: [1, '可从高塔和围池相连的后侧规划一道墙。长坡低端、前方的转盘和进入围池的位置朝房间开放。'],
  'A0295-stool': [1, '可选凳子的一个侧板朝墙，保留从前方和另一侧落座、起身的位置。'],
  'A0295-desk': [2, '从置物架背面和桌端规划墙角，把座位和取放物品的位置留在桌前。'],
  'A0169-table': [2, '从双板桌面的后边和一条侧边规划墙角，开放的两边留给进出和落座。']
};

export function wallEvidence(model) {
  const key = model.key || model.id;
  if (!Object.hasOwn(layouts, key)) return null;
  const row = layouts[key];
  return { sides: row[0], note: row[1], source: row[2] || model.instructions || model.url,
    basis: row[2] ? '厂家墙角设计' : '按结构图初选' };
}

export function checkPlacement(model, p) {
  const d = model.dimensions;
  const known = Array.isArray(d) && d.length >= 2 && d.slice(0, 2).every(n => Number.isFinite(n) && n > 0);
  const sized = p.length != null || p.width != null;
  const maxL = p.length == null ? Infinity : outerSpan(p.length);
  const maxW = p.width == null ? Infinity : outerSpan(p.width);
  let rotated = false;
  if (sized && known) {
    const [l, w] = d;
    let fits;
    if (p.width == null) fits = Math.max(l, w) <= maxL;
    else if (p.length == null) fits = Math.min(l, w) <= maxW;
    else {
      fits = l <= maxL && w <= maxW;
      rotated = !fits && w <= maxL && l <= maxW;
      fits ||= rotated;
    }
    if (!fits) return { state: 'outside', label: '超出所选占地', rotated: false };
  }
  const knownSides = p.walls ? wallEvidence(model)?.sides || 0 : 0;
  const wallPending = p.walls > knownSides;
  if (sized && !known || wallPending) {
    const missing = [sized && !known && '本体尺寸', wallPending && (knownSides === 1 ? '第二面朝向' : '墙面朝向')].filter(Boolean).join('、');
    return { state: 'review', label: missing + '待核', rotated };
  }
  return { state: 'match', label: [sized && (rotated ? '转 90° 可放入' : '符合本体上限'), p.walls && wallNames[p.walls] + '候选'].filter(Boolean).join(' · '), rotated };
}
