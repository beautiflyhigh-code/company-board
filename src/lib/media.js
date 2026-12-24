import { LIMITS } from '../config'

export function kindOf(file) {
  if (file.type.startsWith('image/')) return 'image'
  if (file.type.startsWith('video/')) return 'video'
  return 'file'
}

// 사진을 긴 변 1600px JPEG 로 줄입니다. GIF·SVG 나 변환 실패 시 원본 그대로.
export async function compressImage(file) {
  const keep = { blob: file, type: file.type, width: null, height: null, name: file.name }
  if (!file.type.startsWith('image/') || /gif|svg/.test(file.type)) return keep
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, LIMITS.imageMaxEdge / Math.max(bmp.width, bmp.height))
    const w = Math.round(bmp.width * scale)
    const h = Math.round(bmp.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bmp, 0, 0, w, h)
    bmp.close?.()
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', LIMITS.imageQuality))
    if (!blob || (scale === 1 && blob.size >= file.size)) return { ...keep, width: w, height: h }
    return { blob, type: 'image/jpeg', width: w, height: h, name: file.name.replace(/\.[^.]+$/, '') + '.jpg' }
  } catch {
    return keep
  }
}
