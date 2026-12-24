import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { compressImage } from '../lib/media'
import { uploadToStorage, removeFromStorage, useSignedUrl } from '../lib/storage'
import { friendlyError } from '../lib/format'
import Avatar from '../components/Avatar'
import { FileIcon } from '../components/Icons'

function Tile({ post }) {
  const media = post.attachments.find((a) => a.kind === 'image') || post.attachments.find((a) => a.kind === 'video')
  const url = useSignedUrl(media?.kind === 'image' ? media.storage_path : null)
  const multi = post.attachments.filter((a) => a.kind !== 'file').length > 1
  return (
    <Link to={`/post/${post.id}`} className="tile">
      {url ? <img src={url} alt="" loading="lazy" />
        : media?.kind === 'video' ? <div className="tile-text">▶ 동영상</div>
        : post.attachments.length ? <div className="tile-text"><FileIcon /> {post.attachments[0].file_name}</div>
        : <div className="tile-text">{post.body.slice(0, 60)}</div>}
      {multi && <span className="tile-multi">❐</span>}
    </Link>
  )
}

function EditForm({ profile, onDone }) {
  const { user, refreshProfile, refreshMembers } = useAuth()
  const [name, setName] = useState(profile.display_name)
  const [dept, setDept] = useState(profile.department || '')
  const [file, setFile] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      let avatar_path = profile.avatar_path
      if (file) {
        const c = await compressImage(file)
        avatar_path = await uploadToStorage(user.id, c.blob, c.name, c.type)
      }
      const { error } = await supabase.from('profiles')
        .update({ display_name: name.trim(), department: dept.trim() || null, avatar_path })
        .eq('id', user.id)
      if (error) throw error
      if (file && profile.avatar_path) await removeFromStorage([profile.avatar_path])
      await Promise.all([refreshProfile(), refreshMembers()])
      onDone()
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form edit-profile" onSubmit={save}>
      <label className="field"><span>이름 (멘션에 쓰이므로 띄어쓰기 없이)</span>
        <input required maxLength={20} value={name} onChange={(e) => setName(e.target.value.replace(/\s/g, ''))} />
      </label>
      <label className="field"><span>부서</span>
        <input maxLength={30} value={dept} onChange={(e) => setDept(e.target.value)} placeholder="예: 마케팅팀" />
      </label>
      <label className="field"><span>프로필 사진</span>
        <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0] || null)} />
      </label>
      {error && <p className="notice error">{error}</p>}
      <div className="row">
        <button type="button" className="btn ghost" onClick={onDone}>취소</button>
        <button className="btn primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button>
      </div>
    </form>
  )
}

export default function Profile() {
  const params = useParams()
  const [search, setSearch] = useSearchParams()
  const { user, profile: me, allMembers, signOut } = useAuth()
  const id = params.id || user.id
  const isMe = id === user.id
  const person = isMe ? me : allMembers.find((m) => m.id === id)
  const [posts, setPosts] = useState(null)
  const editing = isMe && search.get('edit') === '1'

  useEffect(() => {
    let alive = true
    supabase.from('posts')
      .select('id, body, created_at, attachments:post_attachments(kind, storage_path, file_name, sort_order)')
      .eq('author_id', id).order('created_at', { ascending: false }).limit(60)
      .then(({ data }) => {
        if (!alive) return
        setPosts((data || []).map((p) => ({ ...p, attachments: [...p.attachments].sort((a, b) => a.sort_order - b.sort_order) })))
      })
    return () => { alive = false }
  }, [id])

  if (!person) return <p className="empty">회원 정보를 찾을 수 없습니다.</p>

  return (
    <div className="profile">
      <div className="profile-head">
        <Avatar profile={person} size={84} />
        <div className="profile-info">
          <h2>{person.display_name}</h2>
          <p className="muted">{person.department || '부서 미등록'}{person.role === 'admin' && ' · 관리자'}</p>
          <p><strong>{posts?.length ?? '–'}</strong> 게시물</p>
        </div>
      </div>
      {isMe && !editing && (
        <div className="row">
          <button className="btn ghost grow" onClick={() => setSearch({ edit: '1' })}>프로필 편집</button>
          <button className="btn ghost" onClick={signOut}>로그아웃</button>
        </div>
      )}
      {editing && <EditForm profile={me} onDone={() => setSearch({})} />}

      <div className="grid">
        {posts?.map((p) => <Tile key={p.id} post={p} />)}
      </div>
      {posts?.length === 0 && <p className="empty">아직 올린 게시물이 없습니다.</p>}
    </div>
  )
}
