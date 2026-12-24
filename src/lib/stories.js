import { supabase } from '../supabase'
import { removeFromStorage } from './storage'

export const STORY_IMAGE_MS = 5000      // 사진 한 장 보여 주는 시간
export const STORY_MAX_VIDEO_SEC = 60   // 동영상 길이 제한

// 만료 전 소식을 작성자별로 묶어서 돌려줍니다.
// 순서: 내 소식 → 안 본 소식이 있는 사람 → 모두 본 사람 (각각 최근 순)
export async function loadStoryGroups(userId) {
  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('stories')
    .select('id, author_id, kind, storage_path, caption, created_at, expires_at, author:profiles!stories_author_id_fkey(id, display_name, department, avatar_path)')
    .gt('expires_at', now)
    .order('created_at', { ascending: true })
  if (error) throw error

  const ids = data.map((s) => s.id)
  let seen = new Set()
  if (ids.length) {
    const { data: views } = await supabase.from('story_views').select('story_id')
      .eq('viewer_id', userId).in('story_id', ids)
    seen = new Set((views || []).map((v) => v.story_id))
  }

  const byAuthor = new Map()
  for (const s of data) {
    const story = { ...s, seen: s.author_id === userId || seen.has(s.id) }
    if (!byAuthor.has(s.author_id)) byAuthor.set(s.author_id, { author: s.author, authorId: s.author_id, stories: [] })
    byAuthor.get(s.author_id).stories.push(story)
  }
  const groups = [...byAuthor.values()].map((g) => ({
    ...g,
    isMine: g.authorId === userId,
    allSeen: g.stories.every((s) => s.seen),
    latest: g.stories[g.stories.length - 1].created_at,
  }))
  const rank = (g) => (g.isMine ? 0 : g.allSeen ? 2 : 1)
  groups.sort((a, b) => rank(a) - rank(b) || (a.latest < b.latest ? 1 : -1))
  return groups
}

export async function markStoryViewed(storyId, userId) {
  await supabase.from('story_views')
    .upsert({ story_id: storyId, viewer_id: userId }, { onConflict: 'story_id,viewer_id', ignoreDuplicates: true })
}

export async function loadStoryViewers(storyId) {
  const { data } = await supabase.from('story_views')
    .select('viewed_at, viewer:profiles!story_views_viewer_id_fkey(id, display_name, department, avatar_path)')
    .eq('story_id', storyId)
    .order('viewed_at', { ascending: false })
  return data || []
}

export async function deleteStory(story) {
  await removeFromStorage([story.storage_path])
  const { error } = await supabase.from('stories').delete().eq('id', story.id)
  if (error) throw error
}

// 24시간이 지난 내 소식의 파일과 기록을 정리합니다. (접속할 때 조용히 실행)
export async function cleanupMyExpiredStories(userId) {
  const { data } = await supabase.from('stories').select('id, storage_path')
    .eq('author_id', userId).lte('expires_at', new Date().toISOString())
  if (!data?.length) return
  await removeFromStorage(data.map((s) => s.storage_path))
  await supabase.from('stories').delete().in('id', data.map((s) => s.id))
}
