import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { decoratePosts } from '../lib/posts'
import { friendlyError } from '../lib/format'
import { LIMITS } from '../config'
import PostCard from './PostCard'

// buildQuery(from, to) 가 Supabase 쿼리를 돌려주면 무한 스크롤로 불러옵니다.
export default function PostList({ buildQuery, deps = [], empty = '아직 게시물이 없습니다.' }) {
  const { user } = useAuth()
  const [posts, setPosts] = useState([])
  const [loading, setLoading] = useState(true)
  const [done, setDone] = useState(false)
  const [error, setError] = useState(null)
  const sentinel = useRef(null)
  const pageRef = useRef(0)
  const busyRef = useRef(false)
  const genRef = useRef(0)

  const load = useCallback(async (reset) => {
    if (busyRef.current && !reset) return
    busyRef.current = true
    const gen = reset ? ++genRef.current : genRef.current
    if (reset) { pageRef.current = 0; setDone(false); setPosts([]) }
    setLoading(true)
    const from = pageRef.current * LIMITS.pageSize
    const { data, error } = await buildQuery(from, from + LIMITS.pageSize - 1)
    if (gen !== genRef.current) return
    if (error) { setError(friendlyError(error)); setLoading(false); busyRef.current = false; return }
    const decorated = await decoratePosts(data, user.id)
    if (gen !== genRef.current) return
    setPosts((prev) => {
      const seen = new Set(prev.map((p) => p.id))
      return [...prev, ...decorated.filter((p) => !seen.has(p.id))]
    })
    pageRef.current += 1
    if (data.length < LIMITS.pageSize) setDone(true)
    setLoading(false)
    busyRef.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, ...deps])

  useEffect(() => { busyRef.current = false; load(true) }, [load])

  useEffect(() => {
    const el = sentinel.current
    if (!el || done) return
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !busyRef.current) load(false)
    }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [load, done, posts.length])

  const update = (p) => setPosts((list) => list.map((x) => (x.id === p.id ? p : x)))
  const remove = (p) => setPosts((list) => list.filter((x) => x.id !== p.id))

  return (
    <div className="post-list">
      {posts.map((p) => <PostCard key={p.id} post={p} onChange={update} onDelete={remove} />)}
      {error && <p className="notice error">{error}</p>}
      {!loading && !error && posts.length === 0 && <p className="empty">{empty}</p>}
      {loading && <div className="spinner" />}
      {!done && <div ref={sentinel} style={{ height: 1 }} />}
    </div>
  )
}
