// 各页面共用的小工具
export const $ = s => document.querySelector(s)
export const view = $('#view')
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const usd = n => Number(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' }).replace(/\.00$/, '')
export const pct = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + '%'

export let lang = localStorage.getItem('lang') ?? 'zh'
export const t = (zh, en) => (lang === 'zh' ? zh : en)
export function switchLang() { lang = t('en', 'zh'); localStorage.setItem('lang', lang) }

export const INDUSTRY = { Semiconductors: '芯片', Banking: '银行', Energy: '能源', Healthcare: '医疗', Software: '软件', Cash: '现金' }
export const ind = n => esc(t(INDUSTRY[n] ?? n, n))
export const NAMES = { AMD: 'Advanced Micro Devices', BAC: 'Bank of America', CRM: 'Salesforce', CVX: 'Chevron', JNJ: 'Johnson & Johnson', JPM: 'JPMorgan Chase', MSFT: 'Microsoft', NVDA: 'NVIDIA', PFE: 'Pfizer', XOM: 'Exxon Mobil' }
export const TICKERS = Object.keys(NAMES)
const SAMPLE_CSV = 'ticker,quantity,currency\nAMD,50,USD\nMSFT,20,USD\nBAC,100,USD\nCASH,2000,USD'

const PATHS = {
  review: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5', portfolio: 'M12 3v9h9A9 9 0 1 1 12 3zM16 3.6A9 9 0 0 1 20.4 8H16z',
  records: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 1.5-2M4 12l1 1 1.5-2M4 18l1 1 1.5-2', settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', forecast: 'M3 20h18M4 15l5-5 4 3 7-8M15 5h5v5',
  upload: 'M12 16V4M7 9l5-5 5 5M4 16v4h16v-4', doc: 'M7 3h7l4 4v14H7zM14 3v4h4', list: 'M4 6h16M4 12h16M4 18h10', link: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  check: 'M4 12.5l5.5 5.5L20 7', back: 'M9 6l-5 5 5 5M4 11h10a6 6 0 0 1 0 8h-2', arrow: 'M5 12h14M13 6l6 6-6 6', spark: 'M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z',
  quote: 'M5 6h14v10h-8l-4 4v-4H5z', pin: 'M12 21s7-6.5 7-11.5a7 7 0 0 0-14 0C5 14.500 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', up: 'M12 20V5M6 11l6-6 6 6', down: 'M12 4v15M6 13l6 6 6-6', mix: 'M4 9h16M4 15h16',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  warn: 'M12 4l9 16H3zM12 10v4M12 17v.5',
}
export const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[n]}"/></svg>`

export const state = {
  form: { ticker: 'AMD', quarter: '', published: '', keyword: 'revenue', url: '', decline: 8 },
  mode: 'file', paste: '', doc: null, detected: false, reading: false,
  holdings: localStorage.getItem('holdings') ?? SAMPLE_CSV,
  stage: 1, result: null, shown: null, decision: null, error: '', busy: false, comment: '',
  scenario: { industry: 'Semiconductors', decline: 8, threshold: 35 },
}

export async function api(path, body) {
  let res, data
  try {
    res = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    data = await res.json()
  } catch { throw Error(t('连接不上本机服务，请确认程序都已启动。', 'Cannot reach the local services. Check that they are running.')) }
  if (!res.ok) throw Object.assign(Error(typeof data.detail === 'string' ? data.detail : data.message ?? t('输入内容有误，请检查。', 'Please check the inputs.')), { status: res.status })
  return data
}

export const option = (v, sel, label = esc(v)) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${label}</option>`
export const errorBox = m => m ? `<div class="note err" role="alert">${icon('warn')}${esc(m)}</div>` : ''
export const title = (h, p) => `<div class="pagehead"><div><h1>${h}</h1><p>${p}</p></div></div>`
export const ofPortfolio = n => t(`占组合 ${pct(n)}`, `${pct(n)} of portfolio`)

export function holdingsEditor(open) {
  return `<details${open ? ' open' : ''}><summary>${t('客户持仓', 'Client holdings')} <span>${t('已填好示例', 'sample loaded')}</span></summary>
    <textarea id="holdings" class="short mono" spellcheck="false" aria-label="${t('股票、数量、货币', 'Ticker, quantity, currency')}">${esc(state.holdings)}</textarea>
    <div class="actions"><button type="button" class="line" id="pickCsv">${icon('upload')}${t('上传持仓 CSV', 'Upload CSV')}</button>
    <button type="button" class="link" id="resetCsv">${t('恢复示例', 'Restore sample')}</button>
    <input hidden type="file" id="csvFile" accept=".csv,text/csv"></div></details>`
}
export function bindHoldings(after = () => {}) {
  const set = v => { state.holdings = v; localStorage.setItem('holdings', v); $('#holdings').value = v; after() }
  $('#holdings').onchange = e => set(e.target.value)
  $('#pickCsv').onclick = () => $('#csvFile').click()
  $('#resetCsv').onclick = () => set(SAMPLE_CSV)
  $('#csvFile').onchange = async e => { const f = e.target.files[0]; if (f) set((await f.text()).replace(/^﻿/, '')) }
}

let draw = () => {}
export const onRender = f => { draw = f }
export const render = () => draw()

/** 折线图：一条线，鼠标移上去显示当天数值 */
export function lineChart(el, series) {
  const W = el.clientWidth, H = 190, L = 68, R = 16, T = 14, B = 30
  const vs = series.map(s => s.value), lo = Math.min(...vs), hi = Math.max(...vs), pad = (hi - lo || hi * 0.02 || 1) * 0.15
  const x = i => L + i * (W - L - R) / Math.max(1, series.length - 1), y = v => T + (hi + pad - v) / (hi - lo + 2 * pad) * (H - T - B)
  const ticks = [lo, (lo + hi) / 2, hi]
  el.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="${t('组合总值走势', 'Portfolio value over time')}">
    ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="gridline"/><text x="${L - 10}" y="${y(v) + 4}" text-anchor="end">${'$' + Math.round(v).toLocaleString('en-US')}</text>`).join('')}
    <text x="${L}" y="${H - 6}">${esc(series[0].date.slice(5))}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">${esc(series.at(-1).date.slice(5))}</text>
    <polyline class="line-mark" points="${series.map((s, i) => `${x(i)},${y(s.value)}`).join(' ')}"/>
    <line class="cross" y1="${T}" y2="${H - B}" visibility="hidden"/><circle class="dot" r="5" cx="${x(series.length - 1)}" cy="${y(vs.at(-1))}"/></svg><div class="tip" hidden></div>`
  const tip = el.querySelector('.tip'), cross = el.querySelector('.cross'), dot = el.querySelector('.dot')
  const put = (i, on) => {
    dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(vs[i]))
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', on ? 'visible' : 'hidden')
    tip.hidden = !on
    tip.innerHTML = `<b>${usd(vs[i])}</b> ${esc(series[i].date)}`
    tip.style.left = Math.min(Math.max(x(i) - 75, 0), W - 160) + 'px'
  }
  el.onpointermove = e => put(Math.max(0, Math.min(series.length - 1, Math.round((e.clientX - el.getBoundingClientRect().left - L) / ((W - L - R) / Math.max(1, series.length - 1))))), true)
  el.onpointerleave = () => put(series.length - 1, false)
}
