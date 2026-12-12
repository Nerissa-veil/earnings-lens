// 公告审核页：上传 → 看影响 → 决定
import { $, view, esc, usd, pct, t, ind, icon, option, errorBox, state, api, render, holdingsEditor, bindHoldings, TICKERS, NAMES } from './core.js'
import { readFile, fromText, prepare, detect } from './docs.js'

const SAMPLE_TEXT = 'AMD reported third quarter 2025 revenue of $9.2 billion, up 36% from $6.8 billion a year ago.\nNet income was $1.2 billion and diluted earnings per share was $0.75, compared with $771 million and $0.47 a year ago.\nData Center segment revenue was $4.3 billion, up 22% year over year.\nClient and Gaming segment revenue was $4.0 billion, up 73% year over year.\nEmbedded segment revenue was $857 million, down 8% year over year.\nNo revenue was recorded from MI308 sales to China in the quarter because of US export controls.\nFor the fourth quarter of 2025, AMD expects revenue of approximately $9.6 billion, plus or minus $300 million.\nThe company will host a conference call for analysts.'
const SAMPLE_URL = 'https://ir.amd.com/news-events/press-releases/detail/1265/amd-reports-third-quarter-2025-financial-results'
const httpUrl = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : '' } catch { return '' } }
const secUrl = ticker => `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${ticker}&type=8-K&count=20`
// 让浏览器打开官网后直接跳到这句话（Chrome、Edge 支持）
const jump = (url, text) => url.split('#')[0] + '#:~:text=' + encodeURIComponent(text.split(' ').slice(0, 8).join(' ')).replace(/-/g, '%2D')
const FILE_ERROR = {
  size: () => t('文件超过 20 MB，请换小一点的。', 'The file is larger than 20 MB.'),
  type: () => t('请上传 PDF、网页（.htm）或文本（.txt）文件。', 'Please upload a PDF, HTML or TXT file.'),
  locked: () => t('这个 PDF 有密码，请先解锁。', 'This PDF is password protected.'),
  empty: () => t('没读到文字。它可能是扫描图片，请改用粘贴文字。', 'No text found. It may be a scan; paste the text instead.'),
  unreadable: () => t('这个文件打不开，请换一个。', 'The file could not be read.'),
}

function highlight(text, word) {
  const i = word ? text.toLowerCase().indexOf(word.toLowerCase()) : -1
  if (i < 0) return esc(text)
  const end = i + word.length
  return esc(text.slice(0, i)) + `<mark>${esc(text.slice(i, end))}</mark>` + highlight(text.slice(end), word)
}

export function reviewPage() {
  const names = [t('放入公告', 'Add filing'), t('查看影响', 'See impact'), t('审核决定', 'Decide')]
  const cls = i => state.stage === 4 || state.stage > i + 1 ? 'done' : state.stage === i + 1 ? 'on' : ''
  view.innerHTML = `<div class="pagehead"><div><h1>${t('公告影响审核', 'Filing impact review')}</h1>
      <p>${t('把一份公告变成三个答案：说了什么、跟客户有没有关系、万一下跌会怎样。', 'Turn a filing into three answers: what it says, whether it matters to the client, and what a fall would cost.')}</p></div>
      ${state.stage === 1 ? `<button class="line" id="sample">${icon('spark')}${t('试试示例', 'Try an example')}</button>` : ''}</div>
    <ol class="steps">${names.map((n, i) => `<li class="${cls(i)}"><i>${cls(i) === 'done' ? icon('check') : i + 1}</i><span>${n}</span></li>`).join('')}</ol>`
    + (state.stage === 1 ? inputStage() : resultStage())
  state.stage === 1 ? bindInput() : bindResult()
}

function source() {
  const d = state.doc
  if (state.reading) return `<div class="drop busy"><span class="spin"></span><b>${t('正在读取文件…', 'Reading the file…')}</b></div>`
  if (d?.name) return `<div class="file"><span class="fileicon">${esc(d.kind)}</span><div><b>${esc(d.name)}</b>
      <span>${d.pages ? t(`${d.pages} 页，`, `${d.pages} pages, `) : ''}${t(`读到 ${d.blocks.length} 段文字`, `${d.blocks.length} passages`)}</span></div>
      <button type="button" class="line" id="removeFile">${t('换一个', 'Replace')}</button></div>
    <div class="peek">${d.blocks.slice(0, 5).map(b => `<p>${esc(b.text)}</p>`).join('')}</div>`
  return `<div class="seg" role="tablist"><button type="button" role="tab" aria-selected="${state.mode === 'file'}" data-mode="file">${t('上传文件', 'Upload file')}</button><button type="button" role="tab" aria-selected="${state.mode === 'paste'}" data-mode="paste">${t('粘贴文字', 'Paste text')}</button></div>`
    + (state.mode === 'file'
      ? `<button type="button" class="drop" id="drop"><span class="dropicon">${icon('upload')}</span><b>${t('把公告文件拖到这里，或点击选择', 'Drop a filing here, or click to choose')}</b><span>${t('支持 PDF、网页 .htm、文本 .txt，最大 20 MB', 'PDF, HTML or TXT, up to 20 MB')}</span></button>`
      : `<textarea id="paste" aria-label="${t('公告原文', 'Filing text')}" placeholder="${t('把公告文字粘贴到这里', 'Paste the filing text here')}">${esc(state.paste)}</textarea>`)
}

function inputStage() {
  const f = state.form, off = state.busy ? 'disabled' : ''
  return `${errorBox(state.error)}<form id="filing" class="split">
    <section class="card"><h2>${icon('doc')}${t('公告', 'Filing')}</h2><div id="source">${source()}</div>
      <input hidden type="file" id="file" accept=".pdf,.htm,.html,.txt,.md"></section>
    <section class="card"><h2>${icon('list')}${t('核对信息', 'Check details')}</h2>
      ${state.detected ? `<p class="hint">${icon('spark')}${t('已从文件自动识别，请核对。', 'Filled in from the file. Please check.')}</p>` : ''}
      <div class="fields">
        <label>${t('公司', 'Company')}<select name="ticker">${TICKERS.map(x => option(x, f.ticker, `${x} · ${esc(NAMES[x])}`)).join('')}</select></label>
        <label>${t('季度', 'Fiscal quarter')}<input name="quarter" required pattern="[0-9]{4}-Q[1-4]" placeholder="2025-Q3" value="${esc(f.quarter)}"></label>
        <label>${t('发布日期', 'Published on')}<input name="published" type="date" required value="${esc(f.published)}"></label>
        <label>${t('要找的关键词', 'Keyword to find')}<input name="keyword" required maxlength="100" value="${esc(f.keyword)}"></label>
      </div>
      <label>${t('官网原文网址', 'Official source URL')} <span>${t('可不填', 'optional')}</span><input name="url" type="url" placeholder="https://" value="${esc(f.url)}"></label>
      <a class="ext" id="sec" href="${secUrl(f.ticker)}" target="_blank" rel="noreferrer">${icon('link')}${t('去美国证监会官网找公告', 'Find filings on SEC EDGAR')}</a>
      <label>${t('假设该行业下跌', 'Assumed sector decline')} <b class="val" id="dv">${f.decline}%</b><input name="decline" type="range" min="0" max="50" value="${f.decline}"></label>
      ${holdingsEditor()}
      <button class="big" ${off}>${state.busy ? `<span class="spin"></span>${t('正在分析…', 'Analysing…')}` : t('开始分析', 'Analyse impact') + icon('arrow')}</button>
    </section></form>`
}

async function load(file) {
  if (!file || state.reading) return
  const turn = state.turn = (state.turn ?? 0) + 1
  state.reading = true; state.error = ''; render()
  try {
    const doc = await readFile(file)
    if (turn !== state.turn) return
    if (state.doc?.blob) URL.revokeObjectURL(state.doc.blob)
    const found = detect(doc.blocks)
    Object.assign(state, { doc, detected: Object.keys(found).length > 0, form: { ...state.form, quarter: '', published: '', url: '', ...found } })
  } catch (e) { state.error = (FILE_ERROR[e.message] ?? FILE_ERROR.unreadable)() }
  state.reading = false; render()
}

function bindInput() {
  const form = $('#filing')
  const save = () => {
    const d = Object.fromEntries(new FormData(form))
    state.form = { ...state.form, ...d, decline: Number(d.decline) }
    if ($('#paste')) state.paste = $('#paste').value
  }
  form.oninput = () => { save(); $('#dv').textContent = state.form.decline + '%'; $('#sec').href = secUrl(state.form.ticker) }
  $('#sample').onclick = () => {
    Object.assign(state, { mode: 'paste', doc: null, paste: SAMPLE_TEXT, error: '', detected: false,
      form: { ticker: 'AMD', quarter: '2025-Q3', published: '2025-11-04', keyword: 'revenue', url: SAMPLE_URL, decline: 8 } })
    render()
  }
  for (const b of form.querySelectorAll('[data-mode]')) b.onclick = () => { save(); state.mode = b.dataset.mode; render() }
  $('#file').onchange = e => { save(); load(e.target.files[0]) }
  if ($('#drop')) {
    const z = $('#drop')
    z.onclick = () => $('#file').click()
    z.ondragover = e => { e.preventDefault(); z.classList.add('over') }
    z.ondragleave = () => z.classList.remove('over')
    z.ondrop = e => { e.preventDefault(); save(); load(e.dataTransfer.files[0]) }
  }
  if ($('#removeFile')) $('#removeFile').onclick = () => {
    save()
    if (state.doc.blob) URL.revokeObjectURL(state.doc.blob)
    state.doc = null; state.detected = false; render()
  }
  bindHoldings()
  form.onsubmit = async e => {
    e.preventDefault(); save()
    state.holdings = $('#holdings').value
    const f = state.form, doc = state.doc ?? { blocks: fromText(state.mode === 'paste' ? state.paste : '') }
    state.error = !doc.blocks.length ? t('请先上传公告，或粘贴公告文字。', 'Add a filing first: upload a file or paste the text.')
      : f.url && !httpUrl(f.url) ? t('官网网址要以 https:// 开头。', 'The source URL must start with https://.') : ''
    if (state.error) { render(); scrollTo(0, 0); return }
    state.busy = true; render()
    try {
      const sent = prepare(doc.blocks, f.keyword)
      const r = await api('/api/filing', { ticker: f.ticker, quarter: f.quarter, published: f.published, keyword: f.keyword, decline: f.decline, filing_text: sent.text, holdings: state.holdings })
      if (!r.ok) throw Error(r.message)
      r.evidence = r.evidence.map(q => ({ ...q, block: sent.map[q.line - 1] }))
      Object.assign(state, { result: r, shown: doc, trimmed: sent.trimmed, stage: 2, decision: null, comment: '', focus: undefined, ai: null })
      askAi()
    } catch (err) { state.error = err.message }
    state.busy = false; render(); scrollTo(0, 0)
  }
}

function composition(x, f) {
  const direct = x.direct_weight_pct, other = x.other_industry_weight_pct, rest = Math.max(0, 100 - x.industry_weight_pct)
  const rows = [['a', f.ticker, direct], ['b', t('同行业其他股票', 'Same sector'), other], ['c', t('其他资产', 'Other assets'), rest]].filter(r => r[2] > 0)
  return `<div class="compo" role="img" aria-label="${rows.map(r => `${esc(r[1])} ${pct(r[2])}`).join(', ')}">${rows.map(r => `<i class="${r[0]}" style="flex:${r[2]}" title="${esc(r[1])} ${pct(r[2])}"></i>`).join('')}</div>
    <div class="legend">${rows.map(r => `<span><i class="${r[0]}"></i>${esc(r[1])} <b>${pct(r[2])}</b></span>`).join('')}</div>`
}

// 请 AI 读公告。只发公告文字，不发客户持仓。
async function askAi() {
  const asked = state.result, f = state.form
  let used = 0
  const passages = state.shown.blocks.map(b => b.text).filter(x => (used += x.length) < 60000)
  state.ai = null; paintAi()
  let ai
  try { ai = await api('/api/ai', { ticker: f.ticker, quarter: f.quarter, passages }) } catch (e) { ai = { ok: false, code: e.status === 404 ? 'flow' : 'down' } }
  if (state.result !== asked) return
  ai.cut ||= passages.length < state.shown.blocks.length
  state.ai = ai
  paintAi()
  if (ai.ok && state.focus === undefined && $('#pages')) showBlock(ai.points[0].block)
}

function paintAi() {
  const box = $('#ai')
  if (!box) return
  box.innerHTML = aiCard()
  const key = $('#keywords')
  if (key && state.ai) key.open = !state.ai.ok
  if ($('#retry')) $('#retry').onclick = askAi
}

const where = block => {
  const { shown, form } = state, page = shown.blocks[block]?.page, official = httpUrl(form.url)
  return text => `<div class="links"><button type="button" class="link" data-block="${block}">${icon('pin')}${page ? t(`第 ${page} 页，看上下文`, `Page ${page}, in context`) : t('看上下文', 'See in context')}</button>
    ${shown.blob ? `<a href="${shown.blob}#page=${page}" target="_blank">${icon('doc')}${t('打开 PDF', 'Open PDF')}</a>` : ''}
    ${official ? `<a href="${esc(jump(official, text))}" target="_blank" rel="noreferrer">${icon('link')}${t('官网原文', 'Official source')}</a>` : ''}</div>`
}

function aiCard() {
  const ai = state.ai, head = `<h2><i class="no">1</i>${t('这份公告说了什么？', 'What does the filing say?')}</h2>`
  if (!ai) return head + `<div class="wait"><span class="spin"></span>${t('AI 正在读公告，大约十几秒…', 'AI is reading the filing…')}</div>`
  if (!ai.ok) {
    if (ai.code === 'off') return head + `<div class="note warn">${icon('spark')}<span><b>${t('AI 还没接上。', 'AI is not connected yet.')}</b> ${t('现在先看下面的关键词结果。', 'Keyword results are below.')}</span></div><a class="btn" href="#settings">${icon('gear')}${t('填写 AI 密钥', 'Connect AI')}</a>`
    const why = { key: t('密钥不对，请到设置里重新填。', 'The API key was rejected. Enter it again in settings.'), balance: t('AI 账户余额不足，或这个密钥没有权限。', 'The AI account is out of credit or lacks access.'), model: t('这个 AI 模型用不了，可能已经下线。', 'The AI model is not available.'), flow: t('n8n 里的 AI 流程没有启用。', 'The AI workflow is not published in n8n.'), busy: t('AI 太忙，请稍后再试。', 'The AI service is busy.'),
      unverified: t('AI 给的内容在原文里核对不上，已全部丢弃。', 'The AI’s quotes did not match the filing, so they were discarded.'), format: t('AI 的回答格式不对。', 'The AI reply could not be read.'), empty: t('AI 在这段文字里没找到值得报告的要点，文字可能太短。', 'The AI found nothing worth reporting; the text may be too short.') }[ai.code] ?? t('暂时连不上 AI。', 'The AI service could not be reached.')
    return head + `<div class="note warn">${icon('warn')}<span>${why}</span></div><button class="line" id="retry">${t('再试一次', 'Try again')}</button>${['key', 'balance', 'model'].includes(ai.code) ? ` <a class="ext" href="#settings">${icon('link')}${t('去设置里检查', 'Open settings')}</a>` : ''}`
  }
  const tone = { good: ['good', 'up', t('偏好消息', 'Mostly good news')], bad: ['bad', 'down', t('偏坏消息', 'Mostly bad news')], mixed: ['mixed', 'mix', t('有好有坏', 'Mixed')], unclear: ['mixed', 'mix', t('看不出好坏', 'Unclear')] }[ai.tone]
  const list = points => `<ol class="points">${points.map(p => `<li><b>${esc(t(p.zh, p.en))}</b><q>${esc(p.quote)}</q><div class="proof"><span class="ok">${icon('check')}${t('原文已核对', 'Quote verified')}</span>${where(p.block)(p.quote)}</div></li>`).join('')}</ol>`
  return head + `<div class="headline"><span class="tone ${tone[0]}">${icon(tone[1])}${tone[2]}</span><p>${esc(t(ai.headline_zh, ai.headline_en))}</p></div>
    <h3 class="sub">${t('重点', 'Key facts')}</h3>${list(ai.points)}
    <h3 class="sub risk">${icon('warn')}${t('坏消息和风险', 'Bad news and risks')}</h3>${ai.risks?.length ? list(ai.risks) : `<p class="muted">${ai.risks_dropped ? t('AI 提到了坏消息，但在原文里核对不上，已删除。请自己看一遍原文。', 'The AI’s risk quotes did not match the filing and were removed. Please read the source.') : t('AI 没找到。这不代表没有，请自己看一遍原文。', 'The AI found none. That does not mean there are none; please check the source.')}</p>`}
    <p class="small muted">${t('由 AI 总结，可能有误。原文句子由程序核对过，中文解释请你对照。', 'Summarised by AI and may be wrong. Quotes are checked by code; please check the explanations.')}${ai.dropped ? ' ' + t(`有 ${ai.dropped} 条核对不上，已删除。`, `${ai.dropped} unmatched point(s) removed.`) : ''}${ai.cut ? ' ' + t('公告太长，AI 只读了前面一部分。', 'The filing is long; only the first part was read.') : ''}</p>`
}

function resultStage() {
  const { result: r, form: f, shown } = state
  const x = r.exposure, s = x.industry_scenario, ok = x.status === 'ok' && s
  const official = httpUrl(f.url)
  const answers = !ok ? `<div class="note warn">${icon('warn')}${t('这份持仓暂时算不出影响。', 'The impact could not be calculated for this portfolio.')}</div>` : `<div class="split even">
    <section class="card"><h2><i class="no">2</i>${t('跟客户有关吗？', 'Does it affect the client?')}</h2>
      <p class="big-answer">${x.held ? t(`有。客户持有 ${esc(f.ticker)}，占 <b>${pct(x.direct_weight_pct)}</b>`, `Yes. The client holds ${esc(f.ticker)}, <b>${pct(x.direct_weight_pct)}</b> of the portfolio`)
        : x.industry_weight_pct > 0 ? t(`没有直接关系。客户没买 ${esc(f.ticker)}，但${ind(x.industry)}行业占 <b>${pct(x.industry_weight_pct)}</b>`, `Not directly. No ${esc(f.ticker)}, but ${ind(x.industry)} is <b>${pct(x.industry_weight_pct)}</b> of the portfolio`)
          : t(`没有。客户没买 ${esc(f.ticker)}，也没买同行业股票`, `No. The client holds neither ${esc(f.ticker)} nor its sector`)}</p>${composition(x, f)}</section>
    <section class="card"><h2><i class="no">3</i>${t('万一下跌，会亏多少？', 'What would a fall cost?')}</h2>
      <p class="big-answer">${t('约', 'About')} <b>${usd(s.loss_usd)}</b>${t(`，占组合 ${pct(s.loss_pct_of_portfolio)}`, `, ${pct(s.loss_pct_of_portfolio)} of the portfolio`)}</p>
      <p class="assume">${t(`这是<b>假设</b>${ind(x.industry)}行业跌 ${pct(s.decline_pct)} 的结果，不是预测。跌幅是你填的，跟公告内容无关。`, `This <b>assumes</b> ${ind(x.industry)} falls ${pct(s.decline_pct)}. You chose that number; it is not a forecast and does not come from the filing.`)}</p></section></div>`
  const quotes = r.evidence.length
    ? r.evidence.map(q => `<div class="quote"><p>${highlight(q.text, f.keyword)}</p>${where(q.block)(q.text)}</div>`).join('')
    : `<div class="note warn">${t(`公告里没有找到“${esc(f.keyword)}”。`, `“${esc(f.keyword)}” was not found.`)}</div>`
  const more = r.evidence_count > r.evidence.length ? `<p class="small muted">${t(`共 ${r.evidence_count} 处，这里显示 ${r.evidence.length} 处，其余在原文里标黄。`, `${r.evidence_count} matches; ${r.evidence.length} shown here, the rest are marked in the source.`)}</p>` : ''
  const off = state.busy ? 'disabled' : ''
  const decide = state.decision
    ? `<div class="note ${state.decision === 'approve' ? 'ok' : 'err'}">${icon(state.decision === 'approve' ? 'check' : 'back')}${state.decision === 'approve' ? t('已通过，并保存到审核记录。', 'Approved and saved to the review log.') : t('已退回，并保存到审核记录。', 'Returned and saved to the review log.')}</div>
       <div class="actions"><button id="again">${t('审核下一份', 'Review another')}</button><a href="#records">${t('查看审核记录', 'Open review log')}</a></div>`
    : `<label>${t('审核意见', 'Comment')} <span>${t('退回时必填', 'required when returning')}</span><textarea id="comment" class="short">${esc(state.comment)}</textarea></label>${errorBox(state.error)}
       <div class="actions"><button class="approve" id="yes" ${off}>${icon('check')}${t('通过', 'Approve')}</button><button class="return" id="no" ${off}>${icon('back')}${t('退回', 'Return')}</button><button class="link" id="back" ${off}>${t('修改公告', 'Edit filing')}</button></div>`
  return `<section class="card ai" id="ai">${aiCard()}</section>${answers}<div class="split result"><div>
      <section class="card"><h2><i class="no">4</i>${t('你的决定', 'Your decision')}</h2>
        ${state.decision ? '' : `<p class="muted">${t('通过：分析没问题，可以用。退回：有问题，要重做。', 'Approve if the analysis is right. Return it if something is wrong.')}</p>`}${decide}</section>
      <section class="card"><details id="keywords" ${state.ai && !state.ai.ok ? 'open' : ''}><summary>${t(`关键词“${esc(f.keyword)}”出现在 ${r.evidence_count} 段`, `“${esc(f.keyword)}” appears in ${r.evidence_count} passages`)}</summary><div class="quotes">${quotes}${more}</div></details></section></div>
    <section class="card paper"><div class="between"><h2>${icon('doc')}${t('公告原文', 'Source document')}</h2>${official ? `<a class="ext" href="${esc(official)}" target="_blank" rel="noreferrer">${icon('link')}${t('官网', 'Official site')}</a>` : ''}</div>
      <div class="pages" id="pages" tabindex="0">${shown.blocks.map((b, i) => (b.page && b.page !== shown.blocks[i - 1]?.page ? `<h4>${t(`第 ${b.page} 页`, `Page ${b.page}`)}</h4>` : '') + `<p data-i="${i}">${highlight(b.text, f.keyword)}</p>`).join('')}</div></section></div>
    ${state.trimmed ? `<p class="small muted">${t('文件较长，只把含关键词的段落送去分析。', 'Long file: only passages containing the keyword were analysed.')}</p>` : ''}
    <p class="small muted">${t('股价是演示用的模拟价，不是投资建议。AI 只看公告文字，看不到客户持仓。', 'Prices are synthetic. Not investment advice. AI sees the filing text only, never client holdings.')}</p>`
}

function showBlock(i) {
  const box = $('#pages'), p = box.querySelector(`[data-i="${i}"]`)
  if (!p) return
  box.querySelector('.hit')?.classList.remove('hit')
  p.classList.add('hit')
  box.scrollTop = p.offsetTop - box.clientHeight / 3
}

function bindResult() {
  const reset = () => { Object.assign(state, { stage: 1, result: null, decision: null, error: '' }); render(); scrollTo(0, 0) }
  const first = state.focus ?? state.ai?.points?.[0]?.block ?? state.result.evidence[0]?.block
  if (first !== undefined) showBlock(first)
  if ($('#retry')) $('#retry').onclick = askAi
  view.onclick = e => {
    const b = e.target.closest('[data-block]')
    if (!b) return
    state.focus = Number(b.dataset.block)
    showBlock(state.focus)
    $('.paper').scrollIntoView({ block: 'nearest' })
  }
  const leave = () => { state.focus = undefined; reset() }
  if ($('#back')) $('#back').onclick = leave
  if ($('#again')) $('#again').onclick = () => {
    if (state.doc?.blob) URL.revokeObjectURL(state.doc.blob)
    Object.assign(state, { doc: null, paste: '', mode: 'file', detected: false })
    Object.assign(state.form, { quarter: '', published: '', url: '' })
    leave()
  }
  if (!$('#yes')) return
  $('#comment').oninput = e => { state.comment = e.target.value }
  const send = decision => async () => {
    if (decision === 'return' && !state.comment.trim()) { state.error = t('请先写退回原因。', 'Please give a reason for returning it.'); render(); $('#comment').focus(); return }
    state.busy = true; state.error = ''; render()
    try {
      await api('/api/decision', { resume_url: state.result.resume_url, decision, comment: state.comment })
      state.decision = decision; state.stage = 4
    } catch (err) { state.error = err.message }
    state.busy = false; render()
  }
  $('#yes').onclick = send('approve'); $('#no').onclick = send('return')
}
