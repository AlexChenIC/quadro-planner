// Column identities used by 攀爬架宝库, commit 26db5b6. Quantities describe one kit.
// This catalog covers tracked parts. Tube/panel screws, keys, and third-party accessories are separate.
export const partNames = Object.freeze([
  '五向立体接头', '四向立体接头', '三向立体接头', '平面十字接头', '平面 T 形接头',
  '平面直角接头', '平面直通接头', '45° 斜接头', '10 cm 直管', '15 cm 直管',
  '20 cm 直管', '25 cm 直管', '35 cm 直管', '35 cm 三孔弯管（135°）', '75 cm 直管',
  '弧管', '40 × 40 cm 整板', '40 × 20 cm 半板', '40 × 40 cm 孔板', '围布',
  '多用轮', '多用轮轴承', '多用轮转向锁', '轮胎带', '篷顶布',
  '双管连接件', '铝型材', '铝型材接头', '宝宝球池篷布', '脚轮',
  '脚轮转接件', '布袋', '直滑道主体', '滑道出口板', '弯滑道主体',
  '小泳池内衬', '大泳池内衬', '加大泳池内衬', '越野轮', '越野轮固定件',
  '六向立体接头', '透明亚克力板', '轴承接头', '单向销孔接头', '11 cm 直管',
  '17 cm 直管', '活动铰链接头', '开口管夹', '铰链销', '三向销孔接头',
])

// Only nonzero columns are needed. The index is the position in partNames.
export const kitContents = Object.freeze({
  adventure: { 1: 8, 2: 4, 4: 4, 5: 14, 6: 2, 7: 4, 9: 10, 12: 34, 16: 8, 25: 2 },
  beginner: { 1: 4, 2: 6, 4: 5, 5: 5, 6: 1, 7: 4, 9: 8, 12: 19, 16: 1 },
  evolution: {
    0: 4, 1: 10, 2: 12, 3: 1, 4: 11, 5: 12, 6: 4, 7: 4, 9: 18, 11: 4,
    12: 60, 16: 8, 17: 9, 20: 2, 21: 2, 22: 2, 23: 2, 25: 2, 29: 2, 30: 2,
  },
})

export const sourceRevision = '26db5b6a59611ada7cd4ce1f3e6f931183022924'
export const referenceSite = 'https://mynthquadro.github.io/'
export const sourceRepository = `https://github.com/mynthquadro/mynthquadro.github.io/tree/${sourceRevision}`
export const sourceDigest = '855daddaeea1debd66ccdf494aa54cc4611f7f013c1b0a732bd144a2c98735c9'

// Features are inferred from the source titles, independently of part counts. Neither a feature
// nor a suggested activity certifies a design's suitability for any given child.
export const features = [
  ['蹦床', /trampolin|蹦床/i, []], ['秋千', /swing|schaukel|秋千/i, []],
  ['攀爬墙', /climbing wall|kletterwand|攀爬墙|攀岩墙/i, ['攀爬跨步']],
  ['平衡桥', /balance bridge|平衡桥/i, ['攀爬跨步']],
  ['球池', /ball\s*(?:pool|pit|cage)|b[aä]llebad|球池|球坑/i, ['球类游戏']],
  ['双杠', /parallel bars?|双杠/i, []], ['单杠', /horizontal\s*bar|单杠/i, []],
  ['扶走栏', /walk(?:ing)? (?:aid|helper)|standing aid|扶站|学步栏/i, ['扶站扶走']],
  ['学习塔', /learning tower|lernturm|学习塔/i, ['扶站扶走']],
  ['踏台', /step (?:stool|trainer)|steptrainer|step platform|踏板|踏脚|踏台/i, ['攀爬跨步']],
  ['楼梯', /stair|treppe|阶梯|楼梯/i, ['攀爬跨步']], ['梯架', /ladder|斜梯|爬梯/i, ['攀爬跨步']],
  ['隧道', /tunnel|隧道|钻洞/i, ['爬行钻洞']], ['爬行区', /crawl|krabbel|爬行/i, ['爬行钻洞']],
  ['迷宫', /labyrinth|maze|迷宫/i, ['爬行钻洞']], ['滑道', /slide|rutsch|滑梯|滑道/i, ['滑行']],
  ['坡道', /ramp|斜坡|坡道/i, ['攀爬跨步']], ['攀爬架', /climb|kletter|攀爬/i, ['攀爬跨步']],
  ['金字塔', /pyramid|金字塔/i, ['攀爬跨步']], ['球门', /\bgoal\b|球门/i, ['球类游戏']],
  ['推行车', /buggy|rickshaw|push cart|推车|人力车/i, ['乘骑推行']],
  ['游戏船', /\b(?:boat|ship)\b|船/i, ['角色游戏']], ['飞机', /airplane|aeroplane|飞机/i, ['角色游戏']],
  ['城堡', /castle|schloss|城堡/i, ['角色游戏']], ['小屋', /house|cottage|小屋|房屋|房子/i, ['角色游戏']],
  ['庭院亭', /pavilion|凉亭/i, ['角色游戏']], ['书画架', /easel|画架/i, ['桌面活动']],
  ['护理台', /changing table|wickeltisch|尿布台/i, []], ['桌子', /\b(?:table|desk)\b|桌/i, ['桌面活动']],
  ['椅凳', /\b(?:chair|seat|stool)\b|椅子|凳子/i, []], ['收纳架', /cabinet|收纳架|柜子/i, []],
  ['平台', /platform|plattform|平台/i, []], ['桥', /\bbridge\b|廊桥/i, ['攀爬跨步']],
  ['塔架', /\btower\b|塔架|塔台/i, []], ['方架', /cube|立方体/i, []], ['泳池', /泳池|pool liner|swimming pool/i, []],
]
