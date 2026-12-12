// 本机网页服务：提供页面，并把请求转给 FinSentinel 和 n8n。无需安装任何依赖。
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { AI_BASE, AI_MODEL, getKey, saveKey, deleteKey, checkKey } from './ai-key.mjs'

const PORT = Number(process.env.PORT ?? 5500)
const FIN = 'http://127.0.0.1:8000'
const N8N = 'http://localhost:5678'
const PUBLIC = path.join(import.meta.dirname, 'public')
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' }
const RESUME = /^http:\/\/localhost:5678\/webhook-waiting\/\w+(\?signature=\w+)?$/

// 浏览器路径 → 真正的服务地址
const ROUTES = {
  'GET /api/forecast': FIN + '/api/forecast',
  'POST /api/analyze': FIN + '/api/analyze',
  'POST /api/filing': N8N + '/webhook/filing-analyze',
  'POST /api/ai': N8N + '/webhook/filing-ai',
  'GET /api/records': N8N + '/webhook/filing-records',
}

const json = (res, status, data) => {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(data))
}

async function readBody(req) {
  let size = 0
  const chunks = []
  for await (const c of req) {
    if ((size += c.length) > 262144) throw Object.assign(Error('Request too large'), { status: 413 })
    chunks.push(c)
  }
  return Buffer.concat(chunks).toString()
}

async function forward(res, url, method, body, headers = {}) {
  let status, text
  try {
    const send = () => fetch(url, {
      method, body, headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
      signal: AbortSignal.timeout(75000),
    })
    // 外网偶尔连不上（比如域名一时解析失败），稍等再试，最多 3 次
    let upstream
    for (let tries = 3; !upstream; tries--) {
      try { upstream = await send() } catch (e) {
        if (tries <= 1 || url.startsWith(FIN) || url.startsWith(N8N) || e.name === 'TimeoutError') throw e
        await new Promise(r => setTimeout(r, 1500))
      }
    }
    status = upstream.status
    text = await upstream.text()
  } catch {
    return json(res, 502, { detail: (url.startsWith(FIN) ? 'FinSentinel' : url.startsWith(N8N) ? 'n8n' : 'AI') + ' is not reachable' })
  }
  try { JSON.parse(text) } catch { return json(res, 502, { detail: 'Unexpected reply from the workflow' }) }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(text)
}

const alive = url => fetch(url, { signal: AbortSignal.timeout(4000) }).then(r => r.ok, () => false)

http.createServer(async (req, res) => {
  try {
    // 只接受本机访问，并拒绝其他网站偷偷发来的请求
    if (![`localhost:${PORT}`, `127.0.0.1:${PORT}`].includes(req.headers.host)) return json(res, 403, { detail: 'Forbidden' })
    if (req.method === 'POST' && !req.headers['content-type']?.startsWith('application/json')) return json(res, 415, { detail: 'JSON only' })
    const origin = req.headers.origin
    if (origin && ![`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`].includes(origin)) return json(res, 403, { detail: 'Forbidden' })
    const { pathname } = new URL(req.url, 'http://localhost')

    if (pathname === '/api/health') {
      const [finsentinel, n8n] = await Promise.all([alive(FIN + '/api/demo'), alive(N8N + '/healthz')])
      return json(res, 200, { finsentinel, n8n })
    }
    if (req.method === 'POST' && pathname === '/api/decision') {
      const { resume_url, decision, comment = '' } = JSON.parse(await readBody(req))
      if (!RESUME.test(resume_url) || !['approve', 'return'].includes(decision)) return json(res, 400, { detail: 'Invalid decision' })
      if (decision === 'return' && !String(comment).trim()) return json(res, 400, { detail: 'A reason is required' })
      return await forward(res, resume_url, 'POST', JSON.stringify({ decision, comment: String(comment).slice(0, 2000) }))
    }
    // AI 密钥：只能存和删，永远不会发回给网页
    if (pathname === '/api/ai-key' && req.method === 'GET') return json(res, 200, { saved: Boolean(getKey()), model: AI_MODEL })
    if (pathname === '/api/ai-key' && req.method === 'POST') {
      const key = String(JSON.parse(await readBody(req)).key ?? '').trim()
      if (!key) { await deleteKey(); return json(res, 200, { ok: true }) }
      if (!/^[\x21-\x7e]{10,300}$/.test(key)) return json(res, 200, { ok: false, code: 'key' })
      const code = await checkKey(key)
      if (code === 'ok') await saveKey(key)
      return json(res, 200, { ok: code === 'ok', code })
    }
    if (pathname === '/api/ai' && !getKey()) return json(res, 200, { ok: false, code: 'off' })
    // n8n 通过这里问 AI：密钥在这一步才加上，所以 n8n 的运行记录里没有密钥
    if (req.method === 'POST' && pathname === '/ai-proxy/chat/completions') {
      if (!getKey()) return json(res, 401, { detail: 'No key' })
      const { messages } = JSON.parse(await readBody(req))
      return await forward(res, AI_BASE + '/chat/completions', 'POST', JSON.stringify({ model: AI_MODEL, messages, temperature: 0, max_tokens: 2000, stream: false }), { Authorization: 'Bearer ' + getKey() })
    }
    const target = ROUTES[`${req.method} ${pathname}`]
    if (target) return await forward(res, target, req.method, req.method === 'POST' ? await readBody(req) : undefined)

    const file = path.join(PUBLIC, pathname === '/' ? 'index.html' : decodeURIComponent(pathname))
    if (req.method !== 'GET' || !file.startsWith(PUBLIC + path.sep)) return json(res, 404, { detail: 'Not found' })
    const content = await readFile(file)
    res.writeHead(200, {
      'Content-Type': (TYPES[path.extname(file)] ?? 'application/octet-stream') + '; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:",
    })
    res.end(content)
  } catch (e) {
    if (!res.headersSent) json(res, e.status ?? (e.code === 'ENOENT' ? 404 : e instanceof SyntaxError ? 400 : 500), { detail: e.status ? e.message : 'Request failed' })
  }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`))
