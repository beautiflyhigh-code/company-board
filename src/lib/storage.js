import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { MEDIA_BUCKET } from '../config'

// 비공개 버킷이라 파일마다 1시간짜리 서명 URL 을 받아서 씁니다.
// 같은 순간에 요청된 경로들은 한 번에 묶어서 요청합니다.
const TTL = 3600
const cache = new Map()   // path -> { url, exp }
const waiting = new Map() // path -> [resolve]
let queue = new Set()
let timer = null

async function flush() {
  const paths = [...queue]
  queue = new Set()
  timer = null
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(paths, TTL)
  const exp = Date.now() + TTL * 1000
  const byPath = new Map((data || []).map((d) => [d.path, d.signedUrl]))
  for (const p of paths) {
    const url = error ? null : byPath.get(p) || null
    if (url) cache.set(p, { url, exp })
    for (const resolve of waiting.get(p) || []) resolve(url)
    waiting.delete(p)
  }
}

export function getSignedUrl(path) {
  if (!path) return Promise.resolve(null)
  const hit = cache.get(path)
  if (hit && hit.exp > Date.now() + 60_000) return Promise.resolve(hit.url)
  return new Promise((resolve) => {
    if (!waiting.has(path)) waiting.set(path, [])
    waiting.get(path).push(resolve)
    queue.add(path)
    if (!timer) timer = setTimeout(flush, 15)
  })
}

export function useSignedUrl(path) {
  const [url, setUrl] = useState(() => cache.get(path)?.url || null)
  useEffect(() => {
    let alive = true
    getSignedUrl(path).then((u) => alive && setUrl(u))
    return () => { alive = false }
  }, [path])
  return url
}

export async function downloadFile(path, fileName) {
  const { data, error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .createSignedUrl(path, 60, { download: fileName })
  if (error) throw error
  window.location.href = data.signedUrl
}

export async function uploadToStorage(userId, blob, originalName, contentType) {
  const ext = (originalName.split('.').pop() || 'bin').toLowerCase().replace(/[^a-z0-9]/g, '')
  const path = `${userId}/${crypto.randomUUID()}.${ext || 'bin'}`
  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, blob, { contentType: contentType || blob.type || undefined, upsert: false })
  if (error) throw error
  return path
}

export async function removeFromStorage(paths) {
  if (!paths.length) return
  await supabase.storage.from(MEDIA_BUCKET).remove(paths)
}
