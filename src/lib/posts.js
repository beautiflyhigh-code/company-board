import { supabase } from '../supabase'
import { removeFromStorage } from './storage'

export const POST_SELECT = `
  id, body, link_url, link_preview, is_pinned, created_at, edited_at, author_id, category_id,
  author:profiles!posts_author_id_fkey(id, display_name, department, avatar_path),
  category:categories(id, name),
  attachments:post_attachments(id, kind, storage_path, file_name, mime_type, size_bytes, width, height, sort_order),
  likes:post_likes(count),
  comments(count)
`

// 내가 좋아요·저장했는지 붙여서 화면용 모양으로 바꿉니다.
export async function decoratePosts(rows, userId) {
  if (!rows?.length) return []
  const ids = rows.map((r) => r.id)
  const [liked, saved] = await Promise.all([
    supabase.from('post_likes').select('post_id').eq('user_id', userId).in('post_id', ids),
    supabase.from('bookmarks').select('post_id').eq('user_id', userId).in('post_id', ids),
  ])
  const likedSet = new Set((liked.data || []).map((r) => r.post_id))
  const savedSet = new Set((saved.data || []).map((r) => r.post_id))
  return rows.map((r) => ({
    ...r,
    attachments: [...(r.attachments || [])].sort((a, b) => a.sort_order - b.sort_order),
    likeCount: r.likes?.[0]?.count ?? 0,
    commentCount: r.comments?.[0]?.count ?? 0,
    likedByMe: likedSet.has(r.id),
    savedByMe: savedSet.has(r.id),
  }))
}

export async function deletePost(post) {
  await removeFromStorage((post.attachments || []).map((a) => a.storage_path))
  const { error } = await supabase.from('posts').delete().eq('id', post.id)
  if (error) throw error
}

export async function fetchLinkPreview(url) {
  try {
    const { data } = await supabase.auth.getSession()
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, {
      headers: { Authorization: `Bearer ${data.session?.access_token}` },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) return null
    const json = await res.json()
    return json.title ? json : null
  } catch {
    return null // 로컬 개발(npm run dev)에서는 /api 가 없어 미리보기 없이 링크만 저장
  }
}
