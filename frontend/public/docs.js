// 把上传的文件变成一段段文字，并记住每段在第几页。文件只在本机浏览器里读取。
const MAX_MB = 20

const tidy = s => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim()
export const fromText = text => text.split(/\r?\n/).map(s => ({ text: tidy(s) })).filter(b => b.text)

function decode(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer) } catch { return new TextDecoder('windows-1252').decode(buffer) }
}

function fromHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,noscript,svg,head,ix\\:header,nav,header,footer,aside,button').forEach(n => n.remove())
  // 公司官网另存的网页带菜单和广告：有正文区域就只读正文
  const main = doc.querySelector('main, [role=main], article')
  const root = main && main.textContent.trim().length > 2000 ? main : doc.body
  // 源代码里的换行不算分段
  const walk = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walk.nextNode()) walk.currentNode.data = walk.currentNode.data.replace(/\s+/g, ' ')
  doc.querySelectorAll('br').forEach(n => n.replaceWith('\n'))
  // 表格一行算一段，其他块级标签各算一段
  doc.querySelectorAll('td,th').forEach(n => n.append(' '))
  doc.querySelectorAll('tr,h1,h2,h3,h4,h5,h6,li,p,div:not(td div)').forEach(n => { if (!n.closest('td,th')) n.append('\n') })
  doc.querySelectorAll('tr,h1,h2,h3,h4,h5,h6,li,p,div').forEach(n => { if (!n.closest('td,th')) n.prepend('\n') })
  doc.querySelectorAll('td,th').forEach(n => { n.textContent = n.textContent.replace(/\s+/g, ' ') + ' ' })
  doc.querySelectorAll('tr').forEach(n => { n.textContent = '\n' + n.textContent.replace(/\s+/g, ' ') + '\n' })
  return fromText(root.textContent)
}

async function fromPdf(buffer) {
  const pdfjs = await import('/vendor/pdf.min.mjs')
  pdfjs.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs'
  const task = pdfjs.getDocument({ data: buffer, isEvalSupported: false })
  let pdf
  try { pdf = await task.promise } catch (e) { throw Error(e.name === 'PasswordException' ? 'locked' : 'unreadable') }
  const blocks = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const { items } = await (await pdf.getPage(n)).getTextContent()
    // 先按高度拼成行
    const lines = []
    for (const it of items) {
      if (!it.str.trim()) continue
      const [x, y] = [it.transform[4], it.transform[5]], h = it.height || 10, last = lines.at(-1)
      if (last && Math.abs(last.y - y) < h * 0.5) {
        const gap = x - last.right
        if (gap > h * 1.5) last.columns = true // 隔得很开，多半是表格
        last.text += (gap > h * 0.15 ? ' ' : '') + it.str
        last.right = x + it.width
      } else lines.push({ text: it.str, y, h, right: x + it.width })
    }
    // 再把被换行切断的句子接回去
    const edge = Math.max(0, ...lines.map(l => l.right))
    let prev
    for (const l of lines) {
      const joins = prev && !prev.columns && !l.columns && prev.right > edge * 0.8 && prev.y > l.y && prev.y - l.y < l.h * 2 && Math.abs(prev.h - l.h) < 1 && blocks.at(-1).text.length < 900
      if (joins) blocks.at(-1).text += ' ' + l.text
      else blocks.push({ text: l.text, page: n })
      prev = l
    }
  }
  const pages = pdf.numPages
  await task.destroy()
  for (const b of blocks) b.text = tidy(b.text)
  return { blocks: blocks.filter(b => b.text), pages }
}

/** 读取一个文件，出错时抛出简短代号：size / type / locked / unreadable / empty */
export async function readFile(file) {
  if (file.size > MAX_MB * 1048576) throw Error('size')
  const ext = file.name.toLowerCase().split('.').pop()
  const buffer = await file.arrayBuffer()
  let doc
  if (ext === 'pdf') doc = { ...(await fromPdf(buffer)), blob: URL.createObjectURL(new Blob([file], { type: 'application/pdf' })) }
  else if (ext === 'htm' || ext === 'html') doc = { blocks: fromHtml(decode(buffer)) }
  else if (ext === 'txt' || ext === 'md') doc = { blocks: fromText(decode(buffer)) }
  else throw Error('type')
  if (doc.blocks.reduce((n, b) => n + b.text.length, 0) < 20) throw Error('empty')
  return { name: file.name, kind: ext, ...doc }
}

/** FinSentinel 一次最多收 48KB / 1000 行。超过时只送含关键词的段落，并记住它们原来的位置。 */
export function prepare(blocks, keyword) {
  const size = s => new TextEncoder().encode(s).length + 1
  let lines = blocks.flatMap((b, block) => (b.text.match(/.{1,1000}(?:\s|$)|.{1,1000}/g) ?? []).map(s => ({ text: s.trim(), block }))).filter(l => l.text)
  const trimmed = lines.length > 1000 || lines.reduce((n, l) => n + size(l.text), 0) > 48000
  if (trimmed) {
    const hits = lines.filter(l => l.text.toLowerCase().includes(keyword.toLowerCase()))
    let used = 0
    lines = (hits.length ? hits : lines).filter((l, i) => i < 1000 && (used += size(l.text)) < 48000)
  }
  return { text: lines.map(l => l.text).join('\n'), map: lines.map(l => l.block), trimmed }
}

const NAMES = { AMD: /\bAMD\b|Advanced Micro Devices/g, NVDA: /\bNVIDIA\b/gi, JPM: /JPMorgan/gi, BAC: /Bank of America/gi, XOM: /Exxon\s?Mobil/gi, CVX: /\bChevron\b/g, JNJ: /Johnson (?:&|and) Johnson/gi, PFE: /\bPfizer\b/g, MSFT: /\bMicrosoft\b/g, CRM: /\bSalesforce\b/g }
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December'

/** 从文字里猜公司、季度、日期；猜不到就不填。 */
export function detect(blocks) {
  const text = blocks.map(b => b.text).join('\n').slice(0, 60000)
  const ranked = Object.entries(NAMES).map(([k, re]) => [k, (text.match(re) ?? []).length]).sort((a, b) => b[1] - a[1])
  const head = text.slice(0, 5000)
  // 优先看“截至几月几日的季度”，按自然年算，避免把微软这种财年季度当成自然年
  const end = head.match(new RegExp(`quarter ended (${MONTHS}) (\\d{1,2}),? (20\\d\\d)`, 'i'))
  const endMonth = end && MONTHS.toLowerCase().split('|').indexOf(end[1].toLowerCase()) + 1 - (Number(end[2]) <= 7 ? 1 : 0)
  const short = head.match(/\b([1-4])Q(\d\d)\b/) // 银行常写 3Q26
  const q = end ? (endMonth > 0 ? [, String(Math.ceil(endMonth / 3)), end[3]] : [, '4', String(end[3] - 1)])
    : head.match(/\b(first|second|third|fourth)[ -]quarter(?: of)?(?: fiscal(?: year)?)? ?(20\d\d)/i) ?? head.match(/\bQ([1-4])(?: FY)? ?(20\d\d)/i) ?? (short && [, short[1], '20' + short[2]])
  // 发布日期只认抬头那种写法（日期前后有破折号），或者就在开头；认不出就空着，不乱猜
  const date = `\\b(${MONTHS})\\.? (\\d{1,2}), (20\\d\\d)`
  const d = head.match(new RegExp(`[\u2014\u2013-]\\s*${date}`)) ?? head.match(new RegExp(`${date}\\s*[\u2014\u2013-]`)) ?? head.slice(0, 600).match(new RegExp(date))
  const word = { first: 1, second: 2, third: 3, fourth: 4 }
  return {
    ...(ranked[0][1] ? { ticker: ranked[0][0] } : {}),
    ...(q ? { quarter: `${q[2]}-Q${word[q[1].toLowerCase()] ?? q[1]}` } : {}),
    ...(d ? { published: `${d[3]}-${String(MONTHS.split('|').indexOf(d[1]) + 1).padStart(2, '0')}-${d[2].padStart(2, '0')}` } : {}),
  }
}
