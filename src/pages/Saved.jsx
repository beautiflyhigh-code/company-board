import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { POST_SELECT } from '../lib/posts'
import PostList from '../components/PostList'

export default function Saved() {
  const { user } = useAuth()

  const buildQuery = async (from, to) => {
    const marks = await supabase.from('bookmarks').select('post_id')
      .eq('user_id', user.id).order('created_at', { ascending: false }).range(from, to)
    if (marks.error) return marks
    const ids = marks.data.map((m) => m.post_id)
    if (!ids.length) return { data: [], error: null }
    const posts = await supabase.from('posts').select(POST_SELECT).in('id', ids)
    if (posts.error) return posts
    const byId = new Map(posts.data.map((p) => [p.id, p]))
    return { data: ids.map((id) => byId.get(id)).filter(Boolean), error: null }
  }

  return (
    <>
      <h2 className="page-title">저장한 게시물</h2>
      <PostList buildQuery={buildQuery} empty="저장한 게시물이 없습니다. 게시물의 🔖 를 눌러 저장하세요." />
    </>
  )
}
