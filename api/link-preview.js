// Vercel 서버리스 함수: 링크의 제목·설명·대표 이미지를 가져옵니다.
// 로그인한 회원만 쓸 수 있고, 사내망·로컬 주소로의 요청은 막습니다.
import dns from 'node:dns/promises'
import net from 'node:net'

const MAX_BYTES = 512 * 1024

function isPrivateIp(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
  }
  const v = ip.toLowerCase()
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7))
  return v === '::' || v === '::1' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80')
}

async function assertPublicUrl(raw) {
  const u = new URL(raw)
  if (!['http:', 'https:'].includes(u.protocol)) throw new Error('bad protocol')
  const addrs = await dns.lookup(u.hostname, { all: true })
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new Error('blocked host')
}

async function readLimited(res) {
  const reader = res.body.getReader()
  const chunks = []
  let total = 0
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    total += value.length
  }
  reader.cancel().catch(() => {})
  const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)))
  const ctype = res.headers.get('content-type') || ''
  let charset = (ctype.match(/charset=([\w-]+)/i) || [])[1]
  if (!charset) charset = (buf.toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1]
  try { return new TextDecoder(charset || 'utf-8').decode(buf) } catch { return new TextDecoder().decode(buf) }
}

const decode = (s) => (s || '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .trim()

function parseMeta(html, baseUrl) {
  const meta = {}
  for (const tag of html.match(/<meta\s[^>]*>/gi) || []) {
    const key = (tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i) || [])[1]
    const content = (tag.match(/content\s*=\s*["']([^"']*)["']/i) || [])[1]
    if (key && content !== undefined && !(key.toLowerCase() in meta)) meta[key.toLowerCase()] = decode(content)
  }
  const title = meta['og:title'] || meta['twitter:title'] || decode((html.match(/<title[^>]*>([^<]*)<\/title>/i) || [])[1])
  let image = meta['og:image'] || meta['twitter:image'] || null
  if (image) { try { image = new URL(image, baseUrl).href } catch { image = null } }
  if (image && !/^https?:/i.test(image)) image = null
  return {
    title: title?.slice(0, 200) || null,
    description: (meta['og:description'] || meta['description'] || '').slice(0, 300) || null,
    image,
    siteName: meta['og:site_name'] || null,
  }
}

export default async function handler(req, res) {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  const auth = req.headers.authorization || ''
  if (!supabaseUrl || !anonKey || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'unauthorized' })

  const who = await fetch(`${supabaseUrl}/auth/v1/user`, { headers: { Authorization: auth, apikey: anonKey } })
  if (!who.ok) return res.status(401).json({ error: 'unauthorized' })

  let target = String(req.query.url || '')
  try {
    let response
    for (let hop = 0; hop < 4; hop++) {
      await assertPublicUrl(target)
      response = await fetch(target, {
        redirect: 'manual',
        signal: AbortSignal.timeout(5000),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; CompanyBoardLinkPreview/1.0)', accept: 'text/html' },
      })
      const loc = response.headers.get('location')
      if (response.status >= 300 && response.status < 400 && loc) { target = new URL(loc, target).href; continue }
      break
    }
    if (!response?.ok || !(response.headers.get('content-type') || '').includes('html')) {
      return res.status(200).json({ url: target })
    }
    const html = await readLimited(response)
    res.setHeader('Cache-Control', 'private, max-age=3600')
    return res.status(200).json({ url: target, ...parseMeta(html, target) })
  } catch {
    return res.status(200).json({ url: target })
  }
}
