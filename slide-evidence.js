// Positive evidence is model-specific. QUADRO's current English model titles were checked via
// its product indexes at https://quadroworld.com/en/designs. An incline labeled only “ramp”
// was reviewed separately; neither activity tags nor the presence of generic panels establish a slide.
function ids(list) {
  return new Set(list.trim().split(/\s+/))
}

const manufacturerSlides = ids(`
A0083 A0086 A0139 A0144 A0151 A0153 A0155 A0156 A0158 A0178 A0186 A0258 A0259 A0260 A0262
A0264 A0267 A0316 B0002 B0003 B0020 B0021 B0022 B0023 B0024 B0025 B0030 B0031 B0032 B0034
B0035 B0036 B0037 B0038 B0039 B0041 B0042 B0043 B0044 B0045 B0046 B0047 B0048 B0055 B0056
B0061 B0064 B0065 B0066 B0067 B0076 B0083 B0084 B0094 B0095 B0096 B0097 B0098 B0099 B0124
B0127 B0147 C0001 C0002 C0003 C0004 C0005 C0006 C0007 C0008 C0009 C0012 C0013 C0016 C0017
C0018 C0019 C0020 C0023 C0024 C0025 C0026 C0027 C0028 C0029 C0030 C0032 C0033 C0034 C0035
C0036 C0037 C0038 C0039 C0040 C0041 C0043 C0044 C0045 C0046 C0047 C0048 C0049 C0050 C0051
C0052 C0053 C0054 C0055 C0056 C0057 C0058 C0059 C0060 C0061 C0062 C0069 C0070 C0071 C0073
C0074 C0075 C0076 C0078 C0079 C0080 C0081 C0082 C0083 C0085 C0086 C0087 C0088 C0092 C0094
C0095 C0096 C0097 C0098 C0099 C0101 C0102 C0103 C0104 C0106 C0107 C0108 C0135 C0136 C0137
C0148 C0150 C0151 C0152 C0153 C0156 C0158 C0159 C0160 C0162 C0172 C0174 C0177 C0179 C0180
`)

const communitySlides = ids(`
M106 M161 M162 M237
`)

// Source-gallery previews of the 381 pooled-inventory matches were reviewed individually.
// A negative ID means the complete visible play layout was identifiable (including roof-only
// inclines or seat backs). IDs with a possible descending surface were deliberately left open.
const openFrame = ids(`
A0002 A0003 A0006 A0012 A0013 A0026 A0034 A0084 A0085 A0091 A0101 A0132 A0168 A0170 A0276
A0306 M19 M20 M143 M144 M353 M377 M446 M459 MALT134 MALT135
`)

const house = ids(`
A0001 A0007 A0008 A0009 A0010 A0011 A0014 A0017 A0021 A0022 A0024 A0027 A0030 A0031 A0066
A0067 A0068 A0069 A0071 A0072 A0079 A0080 A0081 A0088 A0089 A0094 A0096 A0097 A0100 A0102
A0104 A0105 A0111 A0137 A0142 A0152 A0165 A0255 A0272 A0273 A0278 A0280 A0283 A0285 A0286
A0287 A0291 A0298 A0301 A0303 A0304 A0305 B0009 B0010 B0018 B0019 B0029 B0070 B0138 C0105
C0139 MALT049 MALT133 MALT137 MALT138 MALT154
`)

const furniture = ids(`
A0028 A0032 A0033 A0037 A0038 A0041 A0042 A0063 A0064 A0065 A0070 A0074 A0075 A0076 A0077
A0095 A0098 A0103 A0125 A0135 A0167 A0169 A0185 A0197 A0198 A0199 A0200 A0201 A0202 A0203
A0204 A0205 A0206 A0207 A0208 A0209 A0210 A0211 A0254 A0275 A0281 A0294 A0295 A0296 A0297
A0299 B0089 M21 M28 M33 M34 M35 M36 M37 M38 M39 M40 M41 M42 M45 M107 M265 M382 M503 MALT044
MALT090 MALT132 MALT220
`)

const platforms = ids(`
A0023 A0029 A0035 A0036 A0040 A0073 A0078 A0107 A0159 A0160 A0161 A0162 A0163 A0164 A0174
A0175 A0176 A0177 A0181 A0182 A0183 A0184 A0187 A0188 A0189 A0192 A0193 A0194 A0195 A0196
A0212 A0214 A0215 A0292 A0293 A0300 A0323 A0324 A0325 A0326 B0001 B0011 B0026 B0051 B0052
B0074 B0086 B0087 B0088 M13 M126 M219 M233 M246 M460 MALT136
`)

const vehicle = ids(`
A0015 A0016 A0018 A0019 A0082 A0092 A0093 A0112 A0141 A0145 A0146 A0148 A0256 A0265 A0266
A0279 A0289 B0005 B0013 MALT225 MALT229 MALT231
`)

const easel = ids(`
M46 M47 M48 M56 M57
`)

const reviewedInclines = ids(`
A0004 A0005 A0020 A0025 A0039 A0090 A0099 A0108 A0109 A0136 A0138 A0140 A0143 A0147 A0149
A0150 A0166 A0171 A0172 A0173 A0213 A0257 A0261 A0263 A0277 A0288 A0290 A0302 A0307 A0308
A0309 A0310 A0315 A0317 A0318 B0053 B0054 B0058 B0062 B0072 B0075 B0085 B0145 M100 M111 M117
M118 M119 M12 M121 M122 M127 M134 M135 M136 M137 M138 M139 M146 M150 M158 M159 M166 M167 M168
M17 M170 M173 M179 M18 M183 M194 M195 M196 M197 M200 M212 M220 M234 M239 M242 M243 M244 M249
M29 M296 M32 M347 M348 M410 M421 M422 M424 M425 M43 M447 M5 M59 M68 M93 M99
`)

const noSlideLayouts = [
  [openFrame, '结构图显示开放管架和横杆，活动区内没有从平台向下延伸的滑面。'],
  [house, '结构图显示屋架或围合区；顶板、围板与进出口之间没有连续向下的滑面。'],
  [furniture, '结构图中的面板是座面、台面、搁板或挡板，未形成供滑下的通道。'],
  [platforms, '结构图中台面与开放框格分层布置，上下层之间没有连接的滑面。'],
  [vehicle, '结构图显示车、船或雪橇造型，座板、靠背与底架之间没有下滑通道。'],
  [easel, '结构图中的倾斜面是椅背或画板，下面没有与其相连的滑行出口。'],
]

function evidence(state, reason, url) {
  const label = { yes: '有滑梯', no: '无滑梯', unknown: '待核对滑梯' }[state]
  return { state, label, reason, url: url || null }
}

export function getSlideEvidence(model) {
  const id = String(model?.id || '').toUpperCase()
  const manufacturerUrl = `https://quadroworld.com/en/designs/${id.toLowerCase()}`
  const diagram = model?.image || model?.instructions || model?.url
  if (id === 'B0024') {
    return evidence('yes', '官方列有一件 Integrated Slide 整体滑梯。参考零件表漏列了滑梯本体，搭建前请单独核对这件配件。', manufacturerUrl)
  }
  if ((model?.bom?.[32] || 0) > 0 || (model?.bom?.[34] || 0) > 0) {
    const types = [model.bom[32] > 0 && '直滑道主体', model.bom[34] > 0 && '弯滑道主体'].filter(Boolean)
    return evidence('yes', `这个编号的零件清单列有${types.join('和')}。`, model.instructions || model.url)
  }
  if (manufacturerSlides.has(id)) {
    const reason = id === 'B0124' ? 'QUADRO 把婴儿滑梯和坡道分别写入该型号名称，低平台将几段路线连接起来。' : 'QUADRO 的模型名称明确写有滑梯或滑行坡道；面板拼出的滑梯也计入。'
    return evidence('yes', reason, manufacturerUrl)
  }
  if (id === 'A0282') {
    return evidence('yes', '参考库保留的旧型号名称是 Baby Slide，存档图显示从平台延伸到地面的连续板面。', diagram)
  }
  if (communitySlides.has(id)) {
    return evidence('yes', '社区目录的原始名称明确标有滑梯，设计图也显示攀爬架一侧有连续下行的面板。', model.instructions || diagram)
  }
  if (id === 'B0062') {
    return evidence('unknown', '官方名称和图纸将这段带扶栏的斜面称为坡道（Rampe），未指定滑行用途。', manufacturerUrl)
  }
  if (id === 'M243' || id === 'M410') {
    const surface = id === 'M243' ? '有侧板的短坡面' : '通往高台的三块连续斜板'
    return evidence('unknown', `作者图纸能看到${surface}。社区目录将此方案标为球池，原图未注明斜板供滑行。`, model.instructions || diagram)
  }
  if (id === 'A0014') {
    return evidence('no', '官方爬行站图纸只有屋顶管架、竖向侧板和地面爬行开口，没有连接高低位置的滑面。', 'https://quadroworld.com/files/designs/A0014.pdf')
  }
  for (const [reviewed, reason] of noSlideLayouts) {
    if (reviewed.has(id)) return evidence('no', reason, diagram)
  }
  if (reviewedInclines.has(id)) {
    return evidence('unknown', '原图可见斜杆或倾斜板面，现有资料未确认它的滑行用途。', model.instructions || diagram)
  }
  return evidence('unknown', '现有资料尚不足以判断滑梯；缺少专用滑道部件也可能采用面板拼搭。', model?.instructions || diagram)
}
