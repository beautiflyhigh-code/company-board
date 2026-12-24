import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { removeFromStorage } from '../lib/storage'
import { preparePicks, uploadPicks } from '../lib/upload'
import { fetchLinkPreview } from '../lib/posts'
import { findMentionedMembers } from '../lib/mentions'
import { extractFirstUrl, formatBytes, friendlyError } from '../lib/format'
import MentionTextarea from '../components/MentionTextarea'
import { ImageIcon, FileIcon } from '../components/Icons'

const DOC_ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.hwp,.hwpx,.txt,.zip'

export default function NewPost() {
  const { user, isAdmin, categories, members } = useAuth()
  const navigate = useNavigate()
  const writable = categories.filter((c) => isAdmin || !c.admin_only)
  const [categoryId, setCategoryId] = useState('')
  const [body, setBody] = useState('')
  const [files, setFiles] = useState([]) // { file, kind, preview }
  const [pin, setPin] = useState(false)
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!categoryId && writable.length) setCategoryId(String(writable.find((c) => c.name === '자유')?.id || writable[0].id))
  }, [writable, categoryId])

  // 미리보기 URL 은 화면을 떠날 때 한꺼번에 정리
  const previews = useRef([])
  useEffect(() => () => previews.current.forEach((u) => URL.revokeObjectURL(u)), [])

  const addFiles = (list) => {
    const { picks, error } = preparePicks(list, files.length)
    picks.forEach((p) => p.preview && previews.current.push(p.preview))
    setError(error)
    setFiles((prev) => [...prev, ...picks])
  }

  const removeFile = (i) => setFiles((list) => list.filter((_, idx) => idx !== i))
  const linkUrl = useMemo(() => extractFirstUrl(body), [body])
  const canSubmit = (body.trim() || files.length) && progress === null

  const submit = async (e) => {
    e.preventDefault()
    if (!canSubmit) return
    setError(null)
    const uploaded = []
    try {
      // 1) 파일 먼저 올리기 (사진은 줄여서)
      await uploadPicks(user.id, files, 0, setProgress, uploaded)

      // 2) 링크 미리보기
      setProgress('게시하는 중…')
      const preview = linkUrl ? await fetchLinkPreview(linkUrl) : null

      // 3) 글 저장
      const { data: post, error: postErr } = await supabase.from('posts').insert({
        author_id: user.id,
        category_id: categoryId ? Number(categoryId) : null,
        body: body.trim(),
        link_url: linkUrl,
        link_preview: preview,
        is_pinned: isAdmin && pin,
      }).select('id').single()
      if (postErr) throw postErr

      if (uploaded.length) {
        const { error: attErr } = await supabase.from('post_attachments')
          .insert(uploaded.map((u) => ({ ...u, post_id: post.id })))
        if (attErr) {
          await supabase.from('posts').delete().eq('id', post.id)
          throw attErr
        }
      }

      // 4) 멘션 알림
      const mentioned = findMentionedMembers(body, members).filter((m) => m.id !== user.id)
      if (mentioned.length) {
        await supabase.from('mentions').insert(mentioned.map((m) => ({ post_id: post.id, user_id: m.id })))
      }

      navigate('/', { replace: true })
    } catch (err) {
      await removeFromStorage(uploaded.map((u) => u.storage_path))
      setError(friendlyError(err))
      setProgress(null)
    }
  }

  return (
    <form className="compose" onSubmit={submit}>
      <div className="compose-head">
        <button type="button" className="btn ghost" onClick={() => navigate(-1)}>취소</button>
        <h2>새 게시물</h2>
        <button className="btn primary" disabled={!canSubmit}>공유</button>
      </div>

      <label className="field">
        <span>카테고리</span>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
          {writable.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>

      <MentionTextarea value={body} onChange={setBody} rows={6}
        placeholder="무슨 소식을 나눌까요? @이름 으로 동료를 부를 수 있어요." />

      {linkUrl && <p className="muted small">🔗 링크 미리보기가 붙습니다: {linkUrl}</p>}

      {files.length > 0 && (
        <ul className="pick-list">
          {files.map((f, i) => (
            <li key={i}>
              {f.kind === 'image' && <img src={f.preview} alt="" />}
              {f.kind === 'video' && <video src={f.preview} muted />}
              {f.kind === 'file' && <div className="pick-file"><FileIcon /><span>{f.file.name}</span></div>}
              <small>{formatBytes(f.file.size)}</small>
              <button type="button" onClick={() => removeFile(i)} aria-label="빼기">✕</button>
            </li>
          ))}
        </ul>
      )}

      <div className="compose-tools">
        <label className="tool">
          <ImageIcon /> 사진·동영상
          <input type="file" accept="image/*,video/*" multiple hidden
            onChange={(e) => { addFiles([...e.target.files]); e.target.value = '' }} />
        </label>
        <label className="tool">
          <FileIcon /> 문서 파일
          <input type="file" accept={DOC_ACCEPT} multiple hidden
            onChange={(e) => { addFiles([...e.target.files]); e.target.value = '' }} />
        </label>
        {isAdmin && (
          <label className="tool check">
            <input type="checkbox" checked={pin} onChange={(e) => setPin(e.target.checked)} /> 공지로 상단 고정
          </label>
        )}
      </div>
      <p className="muted small">사진은 자동으로 줄여서 저장하고, 동영상·문서는 파일당 50MB까지 올릴 수 있습니다.</p>

      {progress && <p className="notice">{progress}</p>}
      {error && <p className="notice error">{error}</p>}
    </form>
  )
}
