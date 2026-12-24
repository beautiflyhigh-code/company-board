import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { timeAgo } from '../lib/format'
import Avatar from '../components/Avatar'

const TEXT = {
  comment: '님이 회원님의 게시물에 댓글을 남겼습니다.',
  reply: '님이 회원님의 댓글에 답글을 남겼습니다.',
  mention: '님이 회원님을 언급했습니다.',
  like: '님이 회원님의 게시물을 좋아합니다.',
}

export default function Notifications() {
  const { user, setUnread, unread } = useAuth()
  const [items, setItems] = useState(null)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data } = await supabase.from('notifications')
        .select('id, type, is_read, created_at, post_id, comment_id, actor:profiles!notifications_actor_id_fkey(id, display_name, avatar_path), post:posts(id, body), comment:comments(id, body)')
        .eq('recipient_id', user.id)
        .order('created_at', { ascending: false })
        .limit(60)
      if (!alive) return
      setItems(data || [])
      await supabase.from('notifications').update({ is_read: true }).eq('recipient_id', user.id).eq('is_read', false)
      setUnread(0)
    })()
    return () => { alive = false }
    // 새 알림이 오면(unread 증가) 목록을 다시 불러옵니다.
  }, [user.id, setUnread, unread > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  if (items === null) return <div className="spinner" />

  return (
    <>
      <h2 className="page-title">알림</h2>
      {items.length === 0 && <p className="empty">아직 알림이 없습니다.</p>}
      <ul className="noti-list">
        {items.map((n) => (
          <li key={n.id} className={n.is_read ? '' : 'unread'}>
            <Link to={n.post_id ? `/post/${n.post_id}` : '#'}>
              <Avatar profile={n.actor} size={40} />
              <div>
                <p><strong>{n.actor?.display_name}</strong>{TEXT[n.type]}</p>
                {(n.comment?.body || n.post?.body) && (
                  <p className="muted small snippet">“{(n.comment?.body || n.post?.body).slice(0, 60)}”</p>
                )}
                <small className="muted">{timeAgo(n.created_at)}</small>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
