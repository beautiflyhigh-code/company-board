import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { LIMITS } from '../config'
import { compressImage, kindOf } from '../lib/media'
import { uploadToStorage, removeFromStorage } from '../lib/storage'
import { STORY_MAX_VIDEO_SEC } from '../lib/stories'
import { friendlyError } from '../lib/format'

// 고른 사진·동영상을 미리 보고 짧은 글을 붙여 소식으로 올리는 화면
export default function StoryComposer({ file, onClose, onPosted }) {
  const { user } = useAuth()
  const kind = kindOf(file)
  const preview = useMemo(() => URL.createObjectURL(file), [file])
  const [caption, setCaption] = useState('')
  const [duration, setDuration] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(() => {
    if (kind === 'file') return '사진이나 동영상만 소식으로 올릴 수 있습니다.'
    if (kind === 'video' && file.size > LIMITS.maxFileBytes) return '동영상은 50MB 이하만 올릴 수 있습니다.'
    return null
  })

  useEffect(() => () => URL.revokeObjectURL(preview), [preview])

  const tooLong = kind === 'video' && duration !== null && duration > STORY_MAX_VIDEO_SEC + 0.5
  const blocked = kind === 'file' || (kind === 'video' && file.size > LIMITS.maxFileBytes) || tooLong

  const share = async () => {
    if (blocked || busy) return
    setBusy(true)
    setError(null)
    let path = null
    try {
      const c = kind === 'image' ? await compressImage(file) : { blob: file, type: file.type, name: file.name }
      path = await uploadToStorage(user.id, c.blob, c.name, c.type)
      const { error: insErr } = await supabase.from('stories').insert({
        author_id: user.id, kind, storage_path: path, caption: caption.trim() || null,
      })
      if (insErr) throw insErr
      onPosted()
    } catch (err) {
      if (path) await removeFromStorage([path])
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <div className="story-overlay" role="dialog" aria-label="소식 올리기">
      <div className="story-stage">
        <div className="story-top composer">
          <button className="story-icon" onClick={onClose} disabled={busy} aria-label="닫기">✕</button>
          <strong>내 소식 올리기</strong>
          <span />
        </div>
        <div className="story-media">
          {kind === 'image' && <img src={preview} alt="" />}
          {kind === 'video' && (
            <video src={preview} autoPlay muted loop playsInline
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)} />
          )}
        </div>
        <div className="story-compose-bottom">
          <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200}
            placeholder="한마디 남기기 (선택)" disabled={busy} />
          {tooLong && <p className="story-error">동영상은 {STORY_MAX_VIDEO_SEC}초 이하만 올릴 수 있습니다. (지금 {Math.round(duration)}초)</p>}
          {error && <p className="story-error">{error}</p>}
          <button className="btn primary" onClick={share} disabled={blocked || busy}>
            {busy ? '올리는 중…' : '소식 공유'}
          </button>
          <p className="story-hint">24시간 동안 동료들에게 보이고 자동으로 사라집니다.</p>
        </div>
      </div>
    </div>
  )
}
