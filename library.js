import { models as curated } from './catalog.js';
import { verifiedFacts } from './official-facts.js';
import { loadPartsLibrary } from './parts.js';
import { snapshotRows } from './parts-snapshot.js';
import { features as featureCatalog } from './parts-data.js';
import { communityLabels } from './community-labels.js';
import { officialNames } from './model-names.js';
import { legacyEditorial, officialVisualEditorial } from './editorial-legacy.js';

const prior = new Map(curated.map(model => [model.id, model]));
// Some official sheets describe separate pieces, each with its own footprint or age.
const multiPiece = new Set(['A0135', 'A0145', 'A0146', 'A0148', 'A0153', 'A0294', 'A0295']);
const mixedAges = new Set(['A0135', 'A0146', 'A0148']);

const featured = {
  B0024: { extra: '官方配套表另列一体式滑梯（Integrated Slide）。请先确认家里有这件附件，参考目录的用料表未计入滑梯本体。' },
  B0124: {
    name: '连续坡道与低平台', features: ['坡道', '滑道', '平台'], goals: ['攀爬跨步', '滑行'],
    focus: '官方列出的配套是两套 Adventure。把三种套装拆开盘点后也能凑齐它的管、板和接头。几处低平台接在坡道之间，可停下来再换方向。与 B0127 相比，本体只长 5 cm，但多用 42 件已登记零件，官方搭建估时多一小时。'
  },
  M243: {
    focus: '斜顶小塔、坡面和横向连台把活动区拉成长条。和方形的 M410 相比，本体长 40 cm、窄 40 cm，清单少 41 件。参考库列为球池设计，围合方式和另备的球要从作者图纸核对。'
  },
  M410: {
    focus: '长坡通往中央带顶平台，侧面有围合区和轮件。与 M243 相比，这款更适合用近方形的空地比较摆法。搭前核对轮件在原图中的用途、池区开口和成人能接近的方向。'
  },
  A0078: { extra: '原方案为泳池专用塔，只能在符合对应说明的泳池环境中评估。家庭室内地面不适用于这个设计。' },
  A0149: { extra: 'Evolution Home 和模型页标为 24 个月起，Classic 图册标为 48 个月起。页面取较高值，搭前请核对手头图册。' },
  B0062: {
    name: '双屋顶坡道基地', features: ['坡道', '平台', '小屋'],
    goals: ['攀爬跨步', '角色游戏'],
    focus: '一侧是带顶的平台和坡道，另一侧是地面的游戏区。想把上下坡和躲藏放进同一套造型时，可以与 B0070 比较。两款官方起始月龄相同，这款的本体更长、更宽，官方估时也多两小时。'
  },
  B0070: {
    name: '双斜顶游戏屋', features: ['小屋', '攀爬架', '平台'], goals: ['角色游戏', '攀爬跨步'],
    focus: '两组斜顶把空间分成有遮蔽的一头和开放的一头。可先观察孩子在地面怎样进出、转身，再看是否主动尝试上攀。与 B0062 相比，本体短 31 cm、窄 60 cm，官方搭建估时约两小时。'
  },
  B0071: {
    name: '双端攀爬架与平台', features: ['攀爬架', '梯架', '坡道', '平台'], goals: ['攀爬跨步'],
    focus: '两端各有一组倾斜结构，中段的平台把它们串在一起。搭前先找出两端各自的进入和退出方向，再决定成人在哪一侧陪同。官方起始月龄为 18 个月。'
  },
  B0072: {
    name: '开放船舱游戏艇', features: ['游戏船', '小屋'], goals: ['角色游戏'],
    focus: '开放船舱和有顶的一端提供两处游戏位置。适合比较孩子更喜欢进出船舱，还是留在原处玩假装驾驶。本体宽 165 cm，摆放时也要量从侧面接近的空间。'
  },
  B0073: {
    name: '长斜面攀爬塔', features: ['坡道', '塔架', '平台'], goals: ['攀爬跨步'],
    focus: '斜面与立塔相接，换向的位置集中在斜面顶端。比较这款和 B0071 时，可以看孩子喜欢沿同一路线重复，还是在多个入口之间选择。官方均为 18 个月起。'
  },
  B0074: {
    name: '沙水桌、靠椅与脚踏', features: ['桌子', '椅凳'], goals: ['桌面活动'],
    extra: '官方要求 XS 池内衬，须按图纸另行核对。', focus: '这是沙水桌和椅子组合。先核对 XS 池内衬，再决定是否把它列为沙水游戏候选。摆放时要给坐入、离座和成人照看留出位置。'
  },
  B0075: {
    features: ['坡道', '游戏船', '平台'], goals: ['攀爬跨步', '角色游戏'],
    focus: '宽船身把上坡和船舱扮演放在同一套造型里。先用图纸确认坡口朝向和能否从两侧接近；官方给出的起始月龄为 18 个月。'
  },
  B0076: {
    features: ['楼梯', '滑道', '塔架'], goals: ['攀爬跨步', '滑行'],
    focus: '阶梯与滑道提供不同的上、下路线。看图时分别找到楼梯起点、平台转向处和滑道出口，确认成人能够看到三处。'
  },
  B0085: {
    features: ['坡道', '塔架', '平台'], goals: ['攀爬跨步'],
    focus: '长坡道从小塔的一端伸出。量房时把坡脚朝向一起标出，比较它和多阶滑道塔 B0076 的进入方式。官方将这款列为 24 个月起。'
  },
  B0086: {
    name: '带踏步的开放学习塔', features: ['踏台', '学习塔'], goals: ['攀爬跨步'],
    focus: '65 × 45 cm 的本体容纳了踏步和站立平台。比较进出方式、开口方向和厨房周边环境时，注意其官方起始月龄为 18 个月。'
  }
};

function enrich(row) {
  const { id } = row;
  const original = prior.get(id);
  const verified = verifiedFacts[id];
  const detail = featured[id] ?? {};
  const visual = legacyEditorial[id] ?? officialVisualEditorial[id];
  const diy = communityLabels[id];
  const sourceType = { official: 'official', community: 'community', software: 'legacy' }[row.kind];
  const checkWhole = multiPiece.has(id);
  const count = row.bom.reduce((sum, number) => sum + number, 0);
  const features = [...new Set([...(detail.features ?? visual?.features ?? diy?.[1] ?? []), ...(row.tags ?? [])])];
  const featureGoals = featureCatalog.filter(([tag]) => features.includes(tag)).flatMap(([, , actions]) => actions);
  // Use the reviewed activities when available. A footstool supplied with a table,
  // for example, is not a second play activity simply because it has a step.
  const goals = detail.goals ?? [...new Set([...(visual?.goals ?? original?.goals ?? []), ...featureGoals])];
  const knownMin = id === 'A0149' ? 48 : original?.minMonths ?? verified?.[0] ?? row.minMonths;
  const minMonths = row.ages?.length > 1 || mixedAges.has(id) ? null : knownMin;
  const ageSource = minMonths == null ? null : original || verified ? 'manufacturer' : 'community';
  const dimensions = checkWhole ? null : original?.dimensions ?? verified?.[1] ?? row.dimensions;
  const url = row.archived ? row.url : original?.url ?? (verified ? 'https://quadroworld.com/en/designs/' + id.toLowerCase() + '/' + verified[4] : row.url);
  const priorNote = id === 'C0095' ? '多处扶手、小踏步和长滑道组合成游戏塔，原厂给出的配套方案为 Beginner 两套加 Adventure 一套。' : original?.note;
  const note = detail.focus ?? visual?.note ?? (checkWhole ? '这个编号包含分开的构件。按实际摆法量整组长宽，逐个核对适用要求。' : (priorNote ?? ''));
  return {
    ...row, sourceType, id, key: row.key ?? id, kits: id === 'B0124' ? { adventure: 2 } : original?.kits ?? {},
    name: detail.name ?? original?.name ?? diy?.[0] ?? visual?.name ?? officialNames[id] ?? row.name,
    officialName: original?.officialName ?? verified?.[3] ?? '', features, goals,
    minMonths, maxMonths: null, ageSource, dimensions, dimensionSource: original || verified ? 'manufacturer' : 'community',
    assemblyMinutes: original?.assemblyMinutes ?? verified?.[2] ?? row.assemblyMinutes ?? null,
    ageNote: minMonths == null ? '该设计的整组起始月龄仍需核对。'
      : (ageSource === 'manufacturer' ? '已核对官方模型的起始月龄。' : '月龄来自参考目录，请对照原图纸、设计者说明和孩子的实际动作。'),
    url, instructions: row.archived ? row.instructions : original?.instructions ?? (verified ? 'https://quadroworld.com/files/designs/' + id + '.pdf' : row.instructions),
    image: original?.image ?? row.image, note, focus: detail.focus ?? '', extra: detail.extra ?? '',
    structuralCount: count, complexity: count >= 150 ? '复杂' : count >= 75 ? '进阶' : '简易',
    activityCount: goals.length,
  };
}

export const models = snapshotRows.map(enrich);
export async function loadLibrary() {
  return (await loadPartsLibrary()).map(enrich);
}
