import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { deletePost } from '../lib/posts'
import { timeAgo, friendlyError } from '../lib/format'
import Avatar from './Avatar'
import MediaCarousel from './MediaCarousel'
import Attachments from './Attachments'
import LinkPreview from './LinkPreview'
import RichText from './RichText'
import { HeartIcon, CommentIcon, BookmarkIcon, MoreIcon, PinIcon } from './Icons'

export default function PostCard({ post, onChange, onDelete, full = false }) {
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [expanded, setExpanded] = useState(full)
  const [menu, setMenu] = useState(false)
  const [likeBurst, setLikeBurst] = useState(false)

  const media = post.attachments.filter((a) => a.kind !== 'file')
  const files = post.attachments.filter((a) => a.kind === 'file')
  const isMine = post.author_id === user.id
  const longBody = (post.body || '').length > 140 || (post.body || '').split('\n').length > 3

  const toggleLike = async () => {
    const liked = !post.likedByMe
    onChange({ ...post, likedByMe: liked, likeCount: post.likeCount + (liked ? 1 : -1) })
    if (liked) { setLikeBurst(true); setTimeout(() => setLikeBurst(false), 600) }
    const q = liked
      ? supabase.from('post_likes').insert({ post_id: post.id, user_id: user.id })
      : supabase.from('post_likes').delete().eq('post_id', post.id).eq('user_id', user.id)
    const { error } = await q
    if (error) onChange(post)
  }

  const toggleSave = async () => {
    const saved = !post.savedByMe
    onChange({ ...post, savedByMe: saved })
    const q = saved
      ? supabase.from('bookmarks').insert({ post_id: post.id, user_id: user.id })
      : supabase.from('bookmarks').delete().eq('post_id', post.id).eq('user_id', user.id)
    const { error } = await q
    if (error) onChange(post)
  }

  const togglePin = async () => {
    setMenu(false)
    const { error } = await supabase.from('posts').update({ is_pinned: !post.is_pinned }).eq('id', post.id)
    if (error) return alert(friendlyError(error))
    onChange({ ...post, is_pinned: !post.is_pinned })
  }

  const remove = async () => {
    setMenu(false)
    if (!confirm('이 게시물을 삭제할까요? 첨부파일과 댓글도 함께 삭제됩니다.')) return
    try {
      await deletePost(post)
      onDelete?.(post)
    } catch (e) { alert(friendlyError(e)) }
  }

  const copyLink = async () => {
    setMenu(false)
    await navigator.clipboard?.writeText(`${window.location.origin}/post/${post.id}`)
  }

  return (
    <article className={`post ${post.is_pinned ? 'pinned' : ''}`}>
      <header className="post-head">
        <Link to={`/u/${post.author_id}`} className="post-author">
          <Avatar profile={post.author} size={34} />
          <div>
            <strong>{post.author?.display_name}</strong>
            <small>
              {post.author?.department && <>{post.author.department} · </>}
              {timeAgo(post.created_at)}
              {post.edited_at && <span className="edited"> · 수정됨</span>}
            </small>
          </div>
        </Link>
        <div className="post-badges">
          {post.is_pinned && <span className="badge pin"><PinIcon /> 공지</span>}
          {post.category && <Link className="badge" to={`/?c=${post.category.id}`}>{post.category.name}</Link>}
        </div>
        <div className="menu-wrap">
          <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="더 보기"><MoreIcon /></button>
          {menu && (
            <>
              <div className="menu-backdrop" onClick={() => setMenu(false)} />
              <div className="menu">
                {isMine && <button onClick={() => navigate(`/post/${post.id}/edit`)}>수정</button>}
                <button onClick={copyLink}>링크 복사</button>
                {isAdmin && <button onClick={togglePin}>{post.is_pinned ? '공지 고정 해제' : '공지로 상단 고정'}</button>}
                {(isMine || isAdmin) && <button className="danger" onClick={remove}>삭제</button>}
              </div>
            </>
          )}
        </div>
      </header>

      {media.length > 0 && (
        <div className="post-media" onDoubleClick={() => !post.likedByMe && toggleLike()}>
          <MediaCarousel items={media} />
          {likeBurst && <span className="like-burst"><HeartIcon filled /></span>}
        </div>
      )}

      <div className="post-actions">
        <button className={`icon-btn ${post.likedByMe ? 'liked' : ''}`} onClick={toggleLike} aria-label="좋아요">
          <HeartIcon filled={post.likedByMe} />
        </button>
        <button className="icon-btn" onClick={() => navigate(`/post/${post.id}`)} aria-label="댓글">
          <CommentIcon />
        </button>
        <span className="spacer" />
        <button className="icon-btn" onClick={toggleSave} aria-label="저장">
          <BookmarkIcon filled={post.savedByMe} />
        </button>
      </div>

      <div className="post-body">
        {post.likeCount > 0 && <p className="like-count">좋아요 {post.likeCount}개</p>}
        {post.body && (
          <p className={`text ${!expanded && longBody ? 'clamped' : ''}`}>
            <RichText text={post.body} />
          </p>
        )}
        {!expanded && longBody && <button className="more" onClick={() => setExpanded(true)}>더 보기</button>}
        <LinkPreview url={post.link_url} preview={post.link_preview} />
        <Attachments files={files} />
        {!full && post.commentCount > 0 && (
          <Link className="comment-link" to={`/post/${post.id}`}>댓글 {post.commentCount}개 모두 보기</Link>
        )}
        {!full && post.commentCount === 0 && (
          <Link className="comment-link" to={`/post/${post.id}`}>댓글 달기…</Link>
        )}
      </div>
    </article>
  )
}
