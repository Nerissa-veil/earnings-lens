// 保管 AI 密钥：用 Windows 自带的加密（DPAPI）存盘，只有当前 Windows 账号能解开。
// 上线到别的系统时，改用环境变量 AI_API_KEY。
import { spawn } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

const FILE = process.env.AI_KEY_FILE ?? path.join(import.meta.dirname, '..', '.secrets', 'ai-key.txt')
export const AI_BASE = process.env.AI_BASE ?? 'https://api.siliconflow.cn/v1'
export const AI_MODEL = process.env.AI_MODEL ?? 'deepseek-ai/DeepSeek-V3'

// 密钥走标准输入，不会出现在命令行里
const powershell = (script, input) => new Promise((resolve, reject) => {
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true })
  let out = ''
  p.stdout.on('data', d => { out += d })
  p.on('error', reject)
  p.on('close', code => (code === 0 && out.trim() ? resolve(out.trim()) : reject(Error('encryption failed'))))
  p.stdin.end(input)
})
const READ = '$ErrorActionPreference="Stop"; $t=[Console]::In.ReadToEnd().Trim(); '
const encrypt = s => powershell(READ + 'ConvertTo-SecureString $t -AsPlainText -Force | ConvertFrom-SecureString', s)
const decrypt = s => powershell(READ + '[Net.NetworkCredential]::new("", (ConvertTo-SecureString $t)).Password', s)

let key = process.env.AI_API_KEY ?? ''
if (!key) try { key = await decrypt(await readFile(FILE, 'utf8')) } catch { /* 还没填过 */ }

export const getKey = () => key

export async function saveKey(value) {
  const sealed = await encrypt(value)
  await mkdir(path.dirname(FILE), { recursive: true })
  await writeFile(FILE, sealed)
  key = value
}
export async function deleteKey() {
  await rm(FILE, { force: true })
  key = ''
}

/** 查模型列表来验证密钥，这一步不花钱。返回 ok / key / model / down */
export async function checkKey(value) {
  try {
    const res = await fetch(AI_BASE + '/models', { headers: { Authorization: 'Bearer ' + value }, signal: AbortSignal.timeout(20000) })
    if (res.status === 401 || res.status === 403) return 'key'
    if (!res.ok) return 'down'
    return (await res.json()).data?.some(m => m.id === AI_MODEL) ? 'ok' : 'model'
  } catch { return 'down' }
}
