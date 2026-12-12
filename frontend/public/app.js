import { $, view, esc, usd, pct, lang, t, switchLang, INDUSTRY, ind, icon, option, errorBox, title, ofPortfolio, state, api, holdingsEditor, bindHoldings, onRender, lineChart } from './core.js'
import { reviewPage } from './review.js'
import { settingsPage } from './settings.js'

/* ---------- 2. 持仓风险 ---------- */
let token = 0 // 防止慢的旧请求覆盖新页面
async function portfolioPage() {
  const mine = ++token, c = state.scenario
  let r, error = ''
  try { r = await api('/api/analyze', { csv_text: state.holdings, ...c }) } catch (e) { error = e.message }
  if (mine !== token || page() !== 'portfolio') return
  const alerts = r?.groups.filter(g => g.alert) ?? []
  view.innerHTML = title(t('持仓风险', 'Portfolio risk'), t('客户的钱分布在哪些行业？有没有太集中？', 'Where the client is invested, and whether it is too concentrated.')) + errorBox(error) + (r ? `
    <div class="stats three"><div class="stat dark"><span>${t(`如果${ind(r.industry)}行业跌 ${pct(r.decline)}，会亏`, `Loss if ${ind(r.industry)} falls ${pct(r.decline)}`)}</span><b>${usd(r.loss)}</b><small>${ofPortfolio(r.loss_pct)}</small></div>
      <div class="stat"><span>${t('组合总值', 'Portfolio value')}</span><b>${usd(r.total)}</b><small>${t(`${r.positions.length} 项资产`, `${r.positions.length} positions`)}</small></div>
      <div class="stat"><span>${t('过于集中的行业', 'Concentrated sectors')}</span><b>${alerts.length}</b><small>${alerts.map(g => ind(g.name)).join(t('、', ', '))}</small></div></div>
    <div class="split" style="margin-top:20px"><section class="card"><h2>${t('行业分布', 'Sector exposure')}</h2>${r.groups.map(g => `<div class="bar"><div class="between"><span>${ind(g.name)} ${g.alert ? `<span class="tag hot">${icon('warn')}${t('超过警戒线', 'Above limit')}</span>` : ''}</span><b>${pct(g.weight)}</b></div><div class="track"><i class="${g.alert ? 'hot' : ''}" style="width:${g.weight}%"></i><u style="left:${r.threshold}%"></u></div></div>`).join('')}<p class="muted small" style="margin:0">${t('黑色竖线是警戒线', 'The black line marks the alert limit')} (${pct(r.threshold)})</p></section>
    <section class="card"><h2>${t('换个假设试试', 'Try a scenario')}</h2><form id="scn">
      <label>${t('哪个行业下跌', 'Sector that falls')}<select name="industry">${Object.keys(INDUSTRY).filter(k => k !== 'Cash').map(k => option(k, c.industry, ind(k))).join('')}</select></label>
      <label style="margin-top:14px">${t('跌多少', 'Decline')} <b class="val">${c.decline}%</b><input name="decline" type="range" min="0" max="50" value="${c.decline}"></label>
      <label style="margin-top:14px">${t('集中度警戒线', 'Concentration limit')} <b class="val">${c.threshold}%</b><input name="threshold" type="range" min="5" max="100" step="5" value="${c.threshold}"></label></form></section></div>
    <section class="card"><h2>${t('总值变化（模拟价格）', 'Portfolio value (synthetic prices)')}</h2><div class="chart" id="chart"></div>
      <div class="mini"><span>${t('期间涨跌', 'Return')} <b>${pct(r.history.return_pct)}</b></span><span>${t('每日波动', 'Daily volatility')} <b>${pct(r.history.daily_volatility_pct)}</b></span><span>${t('最大回落', 'Max drawdown')} <b>${pct(r.history.max_drawdown_pct)}</b></span></div></section>
    <section class="card"><h2>${t('持仓明细', 'Holdings')}</h2><div class="scroll"><table><thead><tr><th>${t('股票', 'Asset')}</th><th>${t('行业', 'Sector')}</th><th class="r">${t('数量', 'Quantity')}</th><th class="r">${t('单价', 'Price')}</th><th class="r">${t('市值', 'Value')}</th><th class="r">${t('占比', 'Weight')}</th></tr></thead><tbody>${r.positions.map(p => `<tr><td><b>${esc(p.ticker)}</b> <span class="muted">${esc(p.name)}</span></td><td>${ind(p.industry)}</td><td class="r">${p.quantity.toLocaleString('en-US')}</td><td class="r">${usd(p.price)}</td><td class="r">${usd(p.value)}</td><td class="r">${pct(p.weight)}</td></tr>`).join('')}</tbody></table></div></section>` : '')
    + `<section class="card">${holdingsEditor(!r)}</section>`
  bindHoldings(() => portfolioPage())
  if ($('#chart')) lineChart($('#chart'), r.history.series)
  if ($('#scn')) {
    $('#scn').oninput = e => { const s = e.target.closest('label').querySelector('.val'); if (s) s.textContent = e.target.value + '%' }
    $('#scn').onchange = e => { const { name, value } = e.target; state.scenario[name] = name === 'industry' ? value : Number(value); portfolioPage() }
  }
}

/* ---------- 3. 市场预测 ---------- */
async function forecastPage() {
  const mine = ++token
  let d, error = ''
  try { d = await api('/api/forecast') } catch (e) { error = e.message }
  if (mine !== token || page() !== 'forecast') return
  const o = d?.overall, p = n => pct(n * 100)
  const worse = d && o.model_brier >= o.baseline_brier
  view.innerHTML = title(t('市场预测实验', 'Market forecast experiment'), t('FinSentinel 用机器学习预测美股大盘（SPY）5 个交易日后是涨还是跌。', 'FinSentinel’s model estimates whether the S&P 500 ETF (SPY) will rise over 5 trading days.')) + errorBox(error) + (d ? `
    <div class="note warn">${icon('warn')}<b>${worse ? t('结论：目前还没有比简单猜测更好，不能用来做决定。', 'Finding: not better than a simple guess yet, so it should not drive decisions.') : t('实验结果，仅供参考。', 'Experimental result, for reference only.')}</b></div>
    <section class="card"><h2>${t('和简单猜测相比', 'Against a simple baseline')}</h2><div class="scroll"><table><thead><tr><th></th><th class="r">${t('模型', 'Model')}</th><th class="r">${t('简单猜测', 'Baseline')}</th></tr></thead><tbody>
      <tr><td>${t('猜对的比例（越高越好）', 'Accuracy (higher is better)')}</td><td class="r">${p(o.model_accuracy)}</td><td class="r">${p(o.baseline_accuracy)}</td></tr>
      <tr><td>${t('概率误差 Brier（越低越好）', 'Brier score (lower is better)')}</td><td class="r">${o.model_brier.toFixed(4)}</td><td class="r">${o.baseline_brier.toFixed(4)}</td></tr></tbody></table></div>
      <p class="muted small" style="margin:14px 0 0">${t(`用 ${o.n} 次历史预测检验；“简单猜测”只看过去上涨的比例。`, `Tested on ${o.n} past forecasts. The baseline only uses the past share of rises.`)}</p></section>
    <section class="card"><h2>${t('最近一次预测', 'Latest forecast')}</h2><p>${t(`${esc(d.pending.date)} 预测：到 ${esc(d.pending.maturity)}，上涨概率 ${p(d.pending.model)}。`, `From ${esc(d.pending.date)}: ${p(d.pending.model)} chance of a rise by ${esc(d.pending.maturity)}.`)}</p><p class="muted small" style="margin:0">${t('这是历史数据，截止', 'Historical data, up to')} ${esc(d.cutoff)}</p></section>` : '')
}

/* ---------- 4. 审核记录 ---------- */
const kind = d => /approve/i.test(d) ? 'approve' : 'return'
async function recordsPage() {
  const mine = ++token
  let rows = [], error = ''
  try { rows = (await api('/api/records')).rows.reverse() } catch (e) { error = e.message }
  if (mine !== token || page() !== 'records') return
  const yes = rows.filter(r => kind(r.decision) === 'approve').length
  const secs = rows.map(r => (new Date(r.reviewed_at) - new Date(r.submitted_at)) / 1000).filter(s => s >= 0).sort((a, b) => a - b)
  const m = secs.length >> 1, mid = secs.length ? (secs.length % 2 ? secs[m] : (secs[m - 1] + secs[m]) / 2) : null
  const took = mid === null ? '–' : mid < 90 ? Math.round(mid) + t(' 秒', ' s') : (mid / 60).toFixed(1) + t(' 分钟', ' min')
  view.innerHTML = title(t('审核记录', 'Review log'), t('哪份公告、亏多少、怎么决定的，都留在这里。', 'Every filing reviewed, its impact and the decision made.')) + errorBox(error)
    + (rows.length ? `<div class="stats">${[[t('已审核', 'Reviewed'), rows.length], [t('通过', 'Approved'), yes], [t('退回', 'Returned'), rows.length - yes], [t('审核用时中位数', 'Median review time'), took]].map(([a, b]) => `<div class="stat"><span>${a}</span><b>${b}</b></div>`).join('')}</div>
    <section class="card"><div class="between"><h2>${t('全部记录', 'All records')}</h2><button class="line" id="export">${t('导出 CSV', 'Export CSV')}</button></div><div class="scroll" style="margin-top:14px"><table><thead><tr><th>${t('时间', 'Time')}</th><th>${t('公告', 'Filing')}</th><th class="r">${t('情景亏损', 'Loss')}</th><th>${t('决定', 'Decision')}</th><th>${t('意见', 'Comment')}</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(new Date(r.reviewed_at).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-SG', { dateStyle: 'short', timeStyle: 'short' }))}</td><td><b>${esc(r.ticker)}</b> ${esc(r.quarter)}</td><td class="r">${r.loss_usd ? usd(r.loss_usd) : '–'}</td><td><span class="tag ${kind(r.decision)}">${icon(kind(r.decision) === 'approve' ? 'check' : 'back')}${kind(r.decision) === 'approve' ? t('通过', 'Approved') : t('退回', 'Returned')}</span></td><td>${esc(r.comment)}</td></tr>`).join('')}</tbody></table></div></section>`
    : error ? '' : `<section class="card"><p>${t('还没有记录。', 'No records yet.')}</p><a href="#review">${t('去审核第一份公告', 'Review your first filing')}</a></section>`)
  if ($('#export')) $('#export').onclick = () => {
    const keys = ['submitted_at', 'reviewed_at', 'ticker', 'quarter', 'keyword', 'evidence_count', 'evidence', 'held', 'stock_pct', 'industry_pct', 'decline_assumption_pct', 'loss_usd', 'decision', 'comment', 'run_id']
    // 开头加 ' 防止 Excel 把内容当公式执行
    const cell = v => '"' + String(v ?? '').replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""') + '"'
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob(['﻿' + [keys, ...rows.map(r => keys.map(k => r[k]))].map(l => l.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }))
    a.download = 'review-log.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
}

/* ---------- 外框 ---------- */
const PAGES = {
  review: [reviewPage, '公告审核', 'Filing review'], portfolio: [portfolioPage, '持仓风险', 'Portfolio risk'],
  records: [recordsPage, '审核记录', 'Review log'], forecast: [forecastPage, '市场预测', 'Forecast'],
  settings: [() => settingsPage(), '设置', 'Settings'],
}
const page = () => (Object.hasOwn(PAGES, location.hash.slice(1)) ? location.hash.slice(1) : 'review')

function render() {
  document.documentElement.lang = t('zh-CN', 'en')
  $('#brand').innerHTML = `<span class="logo">${icon('review')}</span>` + t('EarningsLens 财报透镜', 'EarningsLens')
  $('#lang').textContent = t('English', '中文')
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, v]) => `<a href="#${k}"${k === page() ? ' aria-current="page"' : ''}>${icon(k)}${t(v[1], v[2])}</a>`).join('')
  $('#foot').textContent = t('分析由 FinSentinel 完成，流程由 n8n 自动执行。演示用途，价格为模拟数据。', 'Analysis by FinSentinel, workflow automated with n8n. Demo only, synthetic prices.')
  PAGES[page()][0]()
}
async function health() {
  const h = await fetch('/api/health').then(r => r.json()).catch(() => ({}))
  const down = [['finsentinel', 'FinSentinel'], ['n8n', 'n8n']].filter(([k]) => !h[k]).map(x => x[1])
  $('#health').className = down.length ? 'bad' : 'ok'
  $('#health').textContent = down.length ? down.join(', ') + t(' 未启动', ' offline') : t('系统正常', 'All systems up')
}
$('#lang').onclick = () => { switchLang(); render(); health() }
addEventListener('hashchange', () => {
  if (page() !== 'review') view.innerHTML = `<p class="muted" role="status">${t('正在加载…', 'Loading…')}</p>`
  render(); scrollTo(0, 0)
})
onRender(render)
render(); health(); setInterval(health, 30000)
