import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { POST_SELECT, decoratePosts } from '../lib/posts'
import { findMentionedMembers } from '../lib/mentions'
import { timeAgo, friendlyError } from '../lib/format'
import PostCard from '../components/PostCard'
import Avatar from '../components/Avatar'
import RichText from '../components/RichText'
import MentionTextarea from '../components/MentionTextarea'
import { BackIcon, HeartIcon } from '../components/Icons'

function Comment({ c, onReply, onLike, onDelete, canDelete, isReply }) {
  return (
    <div className={`comment ${isReply ? 'reply' : ''}`}>
      <Link to={`/u/${c.author_id}`}><Avatar profile={c.author} size={isReply ? 26 : 32} /></Link>
      <div className="comment-main">
        <p>
          <Link to={`/u/${c.author_id}`} className="comment-author">{c.author?.display_name}</Link>{' '}
          <RichText text={c.body} />
        </p>
        <div className="comment-meta">
          <span>{timeAgo(c.created_at)}</span>
          {c.likeCount > 0 && <span>좋아요 {c.likeCount}개</span>}
          <button onClick={() => onReply(c)}>답글 달기</button>
          {canDelete && <button onClick={() => onDelete(c)}>삭제</button>}
        </div>
      </div>
      <button className={`icon-btn small ${c.likedByMe ? 'liked' : ''}`} onClick={() => onLike(c)} aria-label="댓글 좋아요">
        <HeartIcon filled={c.likedByMe} />
      </button>
    </div>
  )
}

export default function PostDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isAdmin, members } = useAuth()
  const [post, setPost] = useState(undefined)
  const [comments, setComments] = useState([])
  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState(null) // { id, name }
  const [busy, setBusy] = useState(false)
  const inputRef = useRef(null)

  const loadPost = useCallback(async () => {
    const { data } = await supabase.from('posts').select(POST_SELECT).eq('id', id).maybeSingle()
    if (!data) return setPost(null)
    const [p] = await decoratePosts([data], user.id)
    setPost(p)
  }, [id, user.id])

  const loadComments = useCallback(async () => {
    const { data } = await supabase.from('comments')
      .select('id, body, created_at, author_id, parent_id, author:profiles!comments_author_id_fkey(id, display_name, department, avatar_path), likes:comment_likes(count)')
      .eq('post_id', id).order('created_at')
    const rows = data || []
    const ids = rows.map((r) => r.id)
    let liked = new Set()
    if (ids.length) {
      const { data: mine } = await supabase.from('comment_likes').select('comment_id').eq('user_id', user.id).in('comment_id', ids)
      liked = new Set((mine || []).map((m) => m.comment_id))
    }
    setComments(rows.map((r) => ({ ...r, likeCount: r.likes?.[0]?.count ?? 0, likedByMe: liked.has(r.id) })))
  }, [id, user.id])

  useEffect(() => { loadPost(); loadComments() }, [loadPost, loadComments])

  const startReply = (c) => {
    const top = c.parent_id || c.id
    setReplyTo({ id: top, name: c.author?.display_name })
    setText(c.author_id !== user.id ? `@${c.author?.display_name} ` : '')
    inputRef.current?.focus()
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    const { data, error } = await supabase.from('comments')
      .insert({ post_id: Number(id), author_id: user.id, body: text.trim(), parent_id: replyTo?.id || null })
      .select('id').single()
    if (error) { setBusy(false); return alert(friendlyError(error)) }
    const mentioned = findMentionedMembers(text, members).filter((m) => m.id !== user.id)
    if (mentioned.length)
      await supabase.from('mentions').insert(mentioned.map((m) => ({ post_id: Number(id), comment_id: data.id, user_id: m.id })))
    setText('')
    setReplyTo(null)
    setBusy(false)
    await loadComments()
    setPost((p) => p && { ...p, commentCount: p.commentCount + 1 })
  }

  const likeComment = async (c) => {
    const liked = !c.likedByMe
    setComments((list) => list.map((x) => x.id === c.id ? { ...x, likedByMe: liked, likeCount: x.likeCount + (liked ? 1 : -1) } : x))
    const q = liked
      ? supabase.from('comment_likes').insert({ comment_id: c.id, user_id: user.id })
      : supabase.from('comment_likes').delete().eq('comment_id', c.id).eq('user_id', user.id)
    const { error } = await q
    if (error) loadComments()
  }

  const deleteComment = async (c) => {
    if (!confirm('댓글을 삭제할까요?')) return
    const { error } = await supabase.from('comments').delete().eq('id', c.id)
    if (error) return alert(friendlyError(error))
    loadComments()
  }

  if (post === undefined) return <div className="spinner" />
  if (post === null) return <p className="empty">게시물을 찾을 수 없습니다. 삭제되었을 수 있어요.</p>

  const top = comments.filter((c) => !c.parent_id)
  const repliesOf = (cid) => comments.filter((c) => c.parent_id === cid)
  const canDelete = (c) => c.author_id === user.id || isAdmin

  return (
    <div className="detail">
      <button className="back" onClick={() => navigate(-1)}><BackIcon /> 뒤로</button>
      <PostCard post={post} full onChange={setPost} onDelete={() => navigate('/', { replace: true })} />

      <section className="comments">
        <h3>댓글 {comments.length}개</h3>
        {top.length === 0 && <p className="muted small">첫 댓글을 남겨 보세요.</p>}
        {top.map((c) => (
          <div key={c.id}>
            <Comment c={c} onReply={startReply} onLike={likeComment} onDelete={deleteComment} canDelete={canDelete(c)} />
            {repliesOf(c.id).map((r) => (
              <Comment key={r.id} c={r} isReply onReply={startReply} onLike={likeComment} onDelete={deleteComment} canDelete={canDelete(r)} />
            ))}
          </div>
        ))}
      </section>

      <form className="comment-form" onSubmit={submit}>
        {replyTo && (
          <div className="replying">
            {replyTo.name}님에게 답글 남기는 중
            <button type="button" onClick={() => { setReplyTo(null); setText('') }}>✕</button>
          </div>
        )}
        <div className="comment-input">
          <MentionTextarea inputRef={inputRef} value={text} onChange={setText} rows={1}
            placeholder="댓글 달기…"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e) }} />
          <button className="text-btn" disabled={!text.trim() || busy}>게시</button>
        </div>
      </form>
    </div>
  )
}
