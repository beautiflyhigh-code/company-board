import { LIMITS } from '../config'
import { compressImage, kindOf } from './media'
import { uploadToStorage } from './storage'

// 파일 고르기 목록에 추가할 수 있는지 검사합니다. (글쓰기·수정 화면 공용)
// 반환: { picks: 추가된 항목들, error: 안내 문구 또는 null }
export function preparePicks(fileList, currentCount) {
  const picks = []
  let error = null
  for (const file of fileList) {
    if (currentCount + picks.length >= LIMITS.maxFilesPerPost) {
      error = `사진·파일은 글 하나에 ${LIMITS.maxFilesPerPost}개까지 올릴 수 있습니다.`
      break
    }
    const kind = kindOf(file)
    if (kind !== 'image' && file.size > LIMITS.maxFileBytes) {
      error = `"${file.name}" 은(는) 50MB를 넘어서 올릴 수 없습니다.`
      continue
    }
    picks.push({ file, kind, preview: kind === 'file' ? null : URL.createObjectURL(file) })
  }
  return { picks, error }
}

// 고른 파일들을 저장소에 올리고 post_attachments 에 넣을 행을 돌려줍니다.
// 중간에 실패하면 이미 올린 경로(uploaded)는 호출한 쪽에서 지우도록 함께 넘깁니다.
export async function uploadPicks(userId, picks, startOrder, onProgress, uploaded = []) {
  for (let i = 0; i < picks.length; i++) {
    onProgress?.(`파일 올리는 중 ${i + 1}/${picks.length}`)
    const { file, kind } = picks[i]
    const c = kind === 'image' ? await compressImage(file) : { blob: file, type: file.type, name: file.name }
    if (c.blob.size > LIMITS.maxFileBytes) throw new Error(`"${file.name}" 은(는) 줄여도 50MB를 넘습니다.`)
    const path = await uploadToStorage(userId, c.blob, c.name, c.type)
    uploaded.push({
      kind,
      storage_path: path,
      file_name: kind === 'file' ? file.name : c.name,
      mime_type: c.type || null,
      size_bytes: c.blob.size,
      width: c.width || null,
      height: c.height || null,
      sort_order: startOrder + i,
    })
  }
  return uploaded
}
