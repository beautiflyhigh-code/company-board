export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const APP_NAME = import.meta.env.VITE_APP_NAME || '사내 게시판'

export const LIMITS = {
  imageMaxEdge: 1600,            // 사진은 긴 변 1600px 로 줄여서 저장
  imageQuality: 0.82,
  maxFileBytes: 50 * 1024 * 1024, // 파일당 50MB (Supabase 무료 요금제 한도)
  maxFilesPerPost: 10,
  pageSize: 10,
}

export const MEDIA_BUCKET = 'media'
