import { Link, useSearchParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { POST_SELECT } from '../lib/posts'
import PostList from '../components/PostList'
import StoriesBar from '../components/StoriesBar'

export default function Feed() {
  const { categories, profile } = useAuth()
  const [params, setParams] = useSearchParams()
  const categoryId = params.get('c')

  const buildQuery = (from, to) => {
    let q = supabase
      .from('posts')
      .select(POST_SELECT)
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to)
    if (categoryId) q = q.eq('category_id', categoryId)
    return q
  }

  return (
    <>
      {!profile.department && (
        <Link to="/me?edit=1" className="banner">👋 프로필에 부서와 사진을 등록해 주세요 →</Link>
      )}
      <StoriesBar />
      <div className="tabs" role="tablist">
        <button className={!categoryId ? 'on' : ''} onClick={() => setParams({})}>전체</button>
        {categories.map((c) => (
          <button key={c.id} className={String(c.id) === categoryId ? 'on' : ''}
            onClick={() => setParams({ c: c.id })}>{c.name}</button>
        ))}
      </div>
      <PostList buildQuery={buildQuery} deps={[categoryId]}
        empty={<>아직 게시물이 없습니다.<br /><Link to="/new">첫 글을 올려 보세요</Link></>} />
    </>
  )
}
