import { features, kitContents, partNames, referenceSite, sourceDigest, sourceRevision } from './parts-data.js'

export { partNames, referenceSite, sourceRepository, sourceRevision } from './parts-data.js'

// Documented selection logic in the source finder. An exception affects search results only.
const ignoredParts = new Set([19, 24, 25, 26, 27, 28, 31, 35, 36, 37])
const panelParts = new Set([18, 41])
const fullPanel = 16

export function inventoryFromKits(kits) {
  const inventory = Array(partNames.length).fill(0)
  for (const [kit, contents] of Object.entries(kitContents)) {
    const count = Number(kits?.[kit] ?? 0)
    if (!Number.isSafeInteger(count) || count < 0 || count > 99) throw new RangeError('套装数量需为 0 至 99 的整数。')
    for (const [index, amount] of Object.entries(contents)) inventory[index] += count * amount
  }
  return inventory
}

// The reference requires enough ordinary full-size panels to cover ALL three model counts,
// even if the family already has some perforated/transparent panels. Do not double-allocate panels.
function canGroupPanels(bom, inventory) {
  return inventory[fullPanel] >= bom[fullPanel] + bom[18] + bom[41]
}

export function fitsReference(bom, inventory) {
  const groupedPanels = canGroupPanels(bom, inventory)
  for (let i = 0; i < bom.length; i++) {
    if (bom[i] > inventory[i] && !ignoredParts.has(i) && !(groupedPanels && panelParts.has(i))) return false
  }
  return true
}

export function fitsStrict(bom, inventory) {
  return bom.every((required, i) => required <= inventory[i])
}

export function assessParts(model, inventory) {
  const groupedPanels = canGroupPanels(model.bom, inventory)
  const lines = [], missing = [], exceptions = [], referenceMissing = []
  let missingTotal = 0, referenceMissingTotal = 0
  model.bom.forEach((required, index) => {
    if (!required) return
    const owned = inventory[index]
    const shortage = Math.max(0, required - owned)
    let rule = 'exact', action = shortage ? '需补齐该规格。' : '现有数量足够。'
    if (shortage && ignoredParts.has(index)) {
      rule = 'ignored'
      action = '参考站跳过这一类缺件。搭建前按原图确认规格并补齐。'
    } else if (shortage && groupedPanels && panelParts.has(index)) {
      rule = 'panel'
      action = '参考站计入整板替代。按原图核对开孔、安装和用途，确认前保留为缺件。'
    }
    const line = { index, name: partNames[index], required, owned, shortage, rule, action }
    lines.push(line)
    if (!shortage) return
    missing.push(line)
    missingTotal += shortage
    if (rule === 'exact') {
      referenceMissing.push(line)
      referenceMissingTotal += shortage
    } else {
      exceptions.push(line)
    }
  })
  return { referenceFits: referenceMissingTotal === 0, strictFits: missingTotal === 0, missingTotal, referenceMissingTotal, lines, missing, exceptions, referenceMissing }
}

// IDs retired from the current official model database. Checked against its sitemap and PDF URLs.
const retiredWithPdf = new Set(['C0063', 'C0064', 'C0065', 'C0066', 'C0067', 'C0068', 'C0163', 'C0164'])
const retiredWithoutPdf = new Set([
  'A0272', 'A0273', 'A0274', 'A0275', 'A0276', 'A0277', 'A0278', 'A0279', 'A0280', 'A0281',
  'A0282', 'A0283', 'A0284', 'A0285', 'A0286', 'A0287', 'A0288', 'A0289', 'A0290', 'A0291',
  'A0292', 'A0293', 'A0297', 'A0298', 'A0299', 'A0300', 'A0301', 'A0302', 'A0303', 'A0304',
  'A0305', 'A0306', 'B0131', 'B0132', 'B0137', 'B0141', 'C0165', 'C0167', 'C0168', 'C0169', 'C0170',
])

function modelLinks(id, kind) {
  const base = `${referenceSite}quadro/`
  if (kind === 'official') {
    const archived = retiredWithoutPdf.has(id) || retiredWithPdf.has(id)
    const image = `${base}webimg/${id}-brand.webp`
    const pdfId = id === 'C0072' ? 'c0072' : id
    const instructions = retiredWithoutPdf.has(id) ? null : `https://quadroworld.com/files/designs/${pdfId}.pdf`
    return {
      archived, image, instructions,
      url: archived ? (instructions || image) : `https://quadroworld.com/en/designs/${id.toLowerCase()}`,
      urlLabel: archived ? (instructions ? '官方归档图纸' : '参考站结构图') : '官方模型页',
      designFile: archived ? `${base}web_qdf/${id}.qdf` : null,
    }
  }
  if (kind === 'software') {
    const designFile = `${base}alt/${id}.qdf`
    return { image: `${base}alt/${id}.webp`, url: designFile, urlLabel: '软件模型文件（QDF）', instructions: null, designFile }
  }
  const serial = Number(id.slice(1))
  const image = `${base}${serial === 610 || serial === 611 ? '' : 'diy_img/'}${id}.webp`
  // Upstream publishes no PDF for M538–M612. Its gallery and QDF inventory differ.
  const instructions = serial >= 538 && serial <= 612 ? null : `${base}diy_pdf/${id}.pdf`
  return { image, url: instructions || image, urlLabel: instructions ? '社区图纸' : '参考站结构图', instructions, designFile: null }
}

// Shared hydration keeps the bundled inventory query and full live catalog equivalent.
export function partsModel({ id, key = id, bom, dimensions, ages, tags }) {
  const kind = id.startsWith('MALT') ? 'software' : id.startsWith('M') ? 'community' : 'official'
  const label = { software: '软件图库模型', community: '社区搭建模型', official: '官方编号模型' }[kind]
  const name = tags.length ? `${tags.slice(0, 3).join(' · ')}` : `${label} ${id}`
  const goals = [...new Set(features.filter(([feature]) => tags.includes(feature)).flatMap(([, , activities]) => activities))]
  const minMonths = ages.length === 1 ? ages[0] : null
  let ageNote = '参考资料未提供可用于筛选的起始月龄。'
  if (minMonths != null) ageNote = `参考站登记的起始月龄为 ${minMonths} 个月。请对照原图说明核实。`
  else if (ages.length > 1) ageNote = `参考站分别列出 ${ages.join('、')} 个月，需逐个结构核对。`
  const externalEquipment = tags.filter(tag => ['秋千', '蹦床'].includes(tag))
  return { key, id, kind, name, dimensions, ages, minMonths, ageNote, goals, tags, bom, externalEquipment, ...modelLinks(id, kind) }
}

function parseDimensions(value) {
  // A comma can separate independent structures. A single rectangle would be misleading.
  const match = /^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:cm)?$/i.exec(value?.trim() || '')
  if (!match) return null
  const dimensions = match.slice(1).map(Number)
  return dimensions.every(x => x > 0) ? dimensions : null
}

function parseAges(value) {
  // A zero in this source labels items such as a cabinet and cannot authorize infant play.
  if (!/^\d+(?:\.\d+)?(?:\s*,\s*\d+(?:\.\d+)?)*$/.test(value || '')) return []
  const months = value.split(',').map(years => Number(years) * 12)
  return months.every(x => Number.isInteger(x) && x > 0) ? months : []
}

function identifyTags(descriptions) {
  return features.filter(([, phrase]) => phrase.test(descriptions)).map(([tag]) => tag)
    .filter(tag => tag !== '桌子' || !/changing table|wickeltisch|尿布台/i.test(descriptions))
}

// Parse only the literal rows in the pinned public data file; never evaluate remote JavaScript.
export function parsePartsLibrary(source) {
  const models = [], occurrences = new Map()
  const rowPattern = /^\[\s*['"]([a-z0-9]+)['"]\s*,\s*(['"])(.*?)\2\s*,\s*((?:\d+\s*,\s*)*\d+)\s*,?\s*\]\s*,?$/i
  for (const raw of source.split('\n')) {
    const line = raw.trim()
    if (!line.startsWith('[')) continue
    const match = rowPattern.exec(line)
    if (!match) throw new Error('参考数据行格式有变。')
    const id = match[1].toUpperCase()
    if (!/^(?:[ABC]\d{4}|M(?:ALT)?\d+)$/.test(id)) throw new Error('参考数据含未知编号。')
    const fields = match[3].split('$')
    if (fields[0]?.toUpperCase() !== id) throw new Error('参考数据编号不一致。')
    const counts = match[4].split(',').map(Number)
    if (![42, 49, 50].includes(counts.length) || !counts.every(Number.isSafeInteger)) throw new Error('参考数据的零件列不完整。')
    const bom = [...counts, ...Array(partNames.length - counts.length).fill(0)]
    const occurrence = (occurrences.get(id) || 0) + 1
    occurrences.set(id, occurrence)
    const key = occurrence === 1 ? id : `${id}-${occurrence}`
    models.push(partsModel({ id, key, bom, dimensions: parseDimensions(fields[5]), ages: parseAges(fields[4]), tags: identifyTags(fields.slice(1, 4).join(' ')) }))
  }
  if (models.length !== 1376 || occurrences.size !== 1375) throw new Error('本版参考库的记录数不符。')
  return models
}

const catalogUrls = [
  `https://raw.githubusercontent.com/mynthquadro/mynthquadro.github.io/${sourceRevision}/quadro/models.js`,
  `https://cdn.jsdelivr.net/gh/mynthquadro/mynthquadro.github.io@${sourceRevision}/quadro/models.js`,
]

async function getVerifiedLibrary() {
  for (const url of catalogUrls) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 9000)
    try {
      const response = await fetch(url, { signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'force-cache' })
      if (!response.ok) continue
      const bytes = await response.arrayBuffer()
      const sum = await crypto.subtle.digest('SHA-256', bytes)
      const hash = [...new Uint8Array(sum)].map(x => x.toString(16).padStart(2, '0')).join('')
      if (hash === sourceDigest) return parsePartsLibrary(new TextDecoder().decode(bytes))
    } catch { /* The other pinned mirror or the bundled subset can still be used. */ }
    finally { clearTimeout(timeout) }
  }
  throw new Error('未能载入完整参考库，可继续使用已收录的三套库存方案。')
}

let libraryPromise
export function loadPartsLibrary() {
  if (!libraryPromise) libraryPromise = getVerifiedLibrary().catch(error => { libraryPromise = undefined; throw error })
  return libraryPromise
}
