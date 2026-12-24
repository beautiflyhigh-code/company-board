import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { POST_SELECT, decoratePosts, fetchLinkPreview } from '../lib/posts'
import { removeFromStorage, useSignedUrl } from '../lib/storage'
import { findMentionedMembers } from '../lib/mentions'
import { extractFirstUrl, formatBytes, friendlyError } from '../lib/format'
import MentionTextarea from '../components/MentionTextarea'
import { FileIcon } from '../components/Icons'

function Thumb({ item }) {
  const url = useSignedUrl(item.kind === 'file' ? null : item.storage_path)
  if (item.kind === 'file')
    return <div className="pick-file"><FileIcon /><span>{item.file_name}</span></div>
  if (!url) return null
  return item.kind === 'video' ? <video src={url} muted /> : <img src={url} alt="" />
}

export default function EditPost() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isAdmin, categories, members } = useAuth()
  const [post, setPost] = useState(undefined)
  const [body, setBody] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [removed, setRemoved] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    supabase.from('posts').select(POST_SELECT).eq('id', id).maybeSingle().then(async ({ data }) => {
      if (!alive) return
      if (!data) return setPost(null)
      const [p] = await decoratePosts([data], user.id)
      if (!alive) return
      setPost(p)
      setBody(p.body)
      setCategoryId(p.category_id ? String(p.category_id) : '')
    })
    return () => { alive = false }
  }, [id, user.id])

  if (post === undefined) return <div className="spinner" />
  if (post === null) return <p className="empty">게시물을 찾을 수 없습니다.</p>
  if (post.author_id !== user.id) return <p className="empty">본인이 쓴 글만 수정할 수 있습니다.</p>

  const writable = categories.filter((c) => isAdmin || !c.admin_only || c.id === post.category_id)
  const remaining = post.attachments.filter((a) => !removed.has(a.id))
  const changed = body.trim() !== post.body || String(post.category_id ?? '') !== categoryId || removed.size > 0
  const canSave = changed && (body.trim() || remaining.length) && !busy

  const toggleRemove = (a) => setRemoved((prev) => {
    const next = new Set(prev)
    if (next.has(a.id)) next.delete(a.id)
    else next.add(a.id)
    return next
  })

  const save = async (e) => {
    e.preventDefault()
    if (!canSave) return
    setBusy(true)
    setError(null)
    try {
      const text = body.trim()
      const linkUrl = extractFirstUrl(text)
      let linkPreview = post.link_preview
      if (linkUrl !== post.link_url) linkPreview = linkUrl ? await fetchLinkPreview(linkUrl) : null

      const { error: upErr } = await supabase.from('posts').update({
        body: text,
        category_id: categoryId ? Number(categoryId) : null,
        link_url: linkUrl,
        link_preview: linkPreview,
        edited_at: new Date().toISOString(),
      }).eq('id', post.id)
      if (upErr) throw upErr

      if (removed.size) {
        const gone = post.attachments.filter((a) => removed.has(a.id))
        const { error: delErr } = await supabase.from('post_attachments').delete().in('id', gone.map((a) => a.id))
        if (delErr) throw delErr
        await removeFromStorage(gone.map((a) => a.storage_path))
      }

      // 수정하면서 새로 부른 사람에게만 멘션 알림
      const before = new Set(findMentionedMembers(post.body, members).map((m) => m.id))
      const added = findMentionedMembers(text, members).filter((m) => !before.has(m.id) && m.id !== user.id)
      if (added.length) {
        await supabase.from('mentions').insert(added.map((m) => ({ post_id: post.id, user_id: m.id })))
      }

      navigate(`/post/${post.id}`, { replace: true })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <form className="compose" onSubmit={save}>
      <div className="compose-head">
        <button type="button" className="btn ghost" onClick={() => navigate(-1)}>취소</button>
        <h2>게시물 수정</h2>
        <button className="btn primary" disabled={!canSave}>{busy ? '저장 중…' : '완료'}</button>
      </div>

      <label className="field">
        <span>카테고리</span>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {!categoryId && <option value="">카테고리 없음</option>}
          {writable.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>

      <MentionTextarea value={body} onChange={setBody} rows={6} placeholder="내용을 입력하세요" />

      {post.attachments.length > 0 && (
        <>
          <p className="muted small">빼고 싶은 사진·파일의 ✕ 를 누르세요. 새 파일 추가는 아직 지원하지 않습니다.</p>
          <ul className="pick-list">
            {post.attachments.map((a) => (
              <li key={a.id} className={removed.has(a.id) ? 'removed' : ''}>
                <Thumb item={a} />
                <small>{formatBytes(a.size_bytes)}</small>
                <button type="button" onClick={() => toggleRemove(a)}
                  aria-label={removed.has(a.id) ? '되돌리기' : '빼기'}>
                  {removed.has(a.id) ? '↺' : '✕'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {!body.trim() && remaining.length === 0 && (
        <p className="notice error">내용이나 사진·파일 중 하나는 남아 있어야 합니다.</p>
      )}
      {error && <p className="notice error">{error}</p>}
    </form>
  )
}
