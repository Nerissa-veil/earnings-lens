// 设置页：填写 AI 密钥
import { $, view, esc, t, icon, title, errorBox, api } from './core.js'

const REASON = {
  key: () => t('密钥不对，没有保存。请检查有没有复制完整。', 'The key was rejected and not saved. Check that you copied all of it.'),
  model: () => t('密钥有效，但这个账户用不了下面的模型，没有保存。', 'The key works, but this account cannot use the model below. Not saved.'),
  down: () => t('连不上硅基流动，没有保存。请检查网络后再试。', 'SiliconFlow could not be reached. Not saved.'),
}

export async function settingsPage(message = '', error = '') {
  let s
  try { s = await api('/api/ai-key') } catch (e) { error = e.message }
  if (location.hash !== '#settings') return
  view.innerHTML = title(t('设置', 'Settings'), t('接通 AI，让它帮你读公告。', 'Connect AI to read filings for you.')) + `
    <section class="card narrow"><h2>${icon('spark')}${t('AI 密钥', 'AI key')}</h2>
      ${message ? `<div class="note ok">${icon('check')}${esc(message)}</div>` : ''}${errorBox(error)}
      <p class="state ${s?.saved ? 'on' : ''}">${s?.saved ? t('已接通', 'Connected') : t('还没填密钥', 'No key yet')}</p>
      <form id="keyForm" autocomplete="off">
        <label>${t('硅基流动的密钥', 'SiliconFlow API key')}<input id="key" type="password" required minlength="10" maxlength="300" autocomplete="new-password" spellcheck="false" placeholder="${s?.saved ? t('已保存，要换就粘贴新的', 'Saved. Paste a new one to replace it') : 'sk-'}"></label>
        <div class="actions"><button id="save">${t('保存并测试', 'Save and test')}</button>${s?.saved ? `<button type="button" class="link" id="forget">${t('删除密钥', 'Delete key')}</button>` : ''}
        <a class="ext" href="https://cloud.siliconflow.cn/account/ak" target="_blank" rel="noreferrer">${icon('link')}${t('去拿密钥', 'Get a key')}</a></div>
      </form>
      <p class="small muted">${t('使用的模型', 'Model')}：${esc(s?.model ?? '–')}</p>
      <p class="small muted">${t('密钥加密存在这台电脑上，保存后页面不会再显示它。AI 只会收到公告文字，看不到客户持仓。', 'The key is encrypted on this computer and never shown again. AI receives the filing text only, never client holdings.')}</p>
    </section>`
  $('#keyForm').onsubmit = async e => {
    e.preventDefault()
    const key = $('#key').value.trim(), b = $('#save')
    $('#key').value = ''
    b.disabled = true
    b.innerHTML = `<span class="spin"></span>${t('正在测试…', 'Testing…')}`
    try {
      const r = await api('/api/ai-key', { key })
      r.ok ? settingsPage(t('密钥可用，已保存。现在去分析公告，就会看到 AI 总结。', 'The key works and is saved. AI summaries are now on.')) : settingsPage('', (REASON[r.code] ?? REASON.down)())
    } catch (err) { settingsPage('', err.message) }
  }
  if ($('#forget')) $('#forget').onclick = async () => {
    if (!confirm(t('确定删除已保存的密钥吗？', 'Delete the saved key?'))) return
    try { await api('/api/ai-key', { key: '' }); settingsPage(t('密钥已删除。', 'Key deleted.')) } catch (err) { settingsPage('', err.message) }
  }
}
