import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useSignedUrl } from '../lib/storage'
import { STORY_IMAGE_MS, deleteStory, loadStoryViewers, markStoryViewed } from '../lib/stories'
import { friendlyError, timeAgo } from '../lib/format'
import Avatar from './Avatar'

// 전체 화면 소식 보기: 사진 5초, 동영상은 끝까지, 다 보면 다음 사람으로
export default function StoryViewer({ groups, startIndex, onClose }) {
  const { user, isAdmin } = useAuth()
  const [gi, setGi] = useState(startIndex)
  const [si, setSi] = useState(() => {
    const first = groups[startIndex].stories.findIndex((s) => !s.seen)
    return first === -1 ? 0 : first
  })
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [viewers, setViewers] = useState(null) // 본 사람 목록 (내 소식일 때)
  const [deleted, setDeleted] = useState(() => new Set())
  const videoRef = useRef(null)
  const pressTimer = useRef(null)
  const longPress = useRef(false)

  const group = groups[gi]
  const stories = group.stories.filter((s) => !deleted.has(s.id))
  const story = stories[Math.min(si, stories.length - 1)]
  const url = useSignedUrl(story?.storage_path)
  const isMine = group.authorId === user.id
  const holding = paused || viewers !== null

  const next = () => {
    if (si < stories.length - 1) { setSi(si + 1); return }
    if (gi < groups.length - 1) {
      const g = groups[gi + 1]
      const first = g.stories.findIndex((s) => !s.seen)
      setGi(gi + 1)
      setSi(first === -1 ? 0 : first)
      return
    }
    onClose()
  }
  const prev = () => {
    if (si > 0) { setSi(si - 1); return }
    if (gi > 0) { setGi(gi - 1); setSi(groups[gi - 1].stories.length - 1); return }
    setProgress(0)
  }

  // 한 장 바뀔 때마다 진행 막대 초기화 + 본 기록
  useEffect(() => {
    setProgress(0)
    if (story && !isMine && !story.seen) {
      story.seen = true
      markStoryViewed(story.id, user.id).catch(() => {})
    }
  }, [story?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // 사진은 타이머로 진행
  useEffect(() => {
    if (!story || story.kind !== 'image' || !url || holding) return
    const step = 50
    const t = setInterval(() => {
      setProgress((p) => {
        const n = p + step / STORY_IMAGE_MS
        return n >= 1 ? 1 : n
      })
    }, step)
    return () => clearInterval(t)
  }, [story?.id, url, holding]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (progress >= 1 && story?.kind === 'image') next() }, [progress]) // eslint-disable-line react-hooks/exhaustive-deps

  // 동영상은 일시정지만 따라감
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (holding) v.pause()
    else v.play().catch(() => {})
  }, [holding, url])

  // 키보드: ← → Esc
  useEffect(() => {
    const onKey = (e) => {
      if (viewers !== null) { if (e.key === 'Escape') setViewers(null); return }
      if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') prev()
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // 누르고 있으면 멈춤, 짧게 누르면 왼쪽 1/3은 이전·나머지는 다음
  const onDown = () => {
    longPress.current = false
    pressTimer.current = setTimeout(() => { longPress.current = true; setPaused(true) }, 200)
  }
  const onUp = (e) => {
    clearTimeout(pressTimer.current)
    if (longPress.current) { setPaused(false); return }
    const rect = e.currentTarget.getBoundingClientRect()
    if (e.clientX - rect.left < rect.width / 3) prev()
    else next()
  }

  const openViewers = async () => {
    setViewers([])
    setViewers(await loadStoryViewers(story.id))
  }

  const remove = async () => {
    if (!confirm('이 소식을 삭제할까요?')) return
    try {
      await deleteStory(story)
      const left = stories.length - 1
      setDeleted((d) => new Set(d).add(story.id))
      if (left === 0) onClose()
      else if (si >= left) setSi(left - 1)
    } catch (err) {
      alert(friendlyError(err))
    }
  }

  if (!story) return null

  return (
    <div className="story-overlay" role="dialog" aria-label={`${group.author?.display_name}님의 소식`}>
      <div className="story-stage">
        <div className="story-bars">
          {stories.map((s, i) => (
            <span key={s.id}><i style={{ width: `${(i < si ? 1 : i > si ? 0 : progress) * 100}%` }} /></span>
          ))}
        </div>
        <div className="story-top">
          <div className="story-who">
            <Avatar profile={group.author} size={32} />
            <strong>{group.author?.display_name}</strong>
            <span>{timeAgo(story.created_at)}</span>
          </div>
          <div className="story-actions">
            {(isMine || isAdmin) && <button className="story-icon" onClick={remove} aria-label="삭제">🗑</button>}
            <button className="story-icon" onClick={onClose} aria-label="닫기">✕</button>
          </div>
        </div>

        <div className="story-media" onPointerDown={onDown} onPointerUp={onUp}
          onPointerLeave={() => { clearTimeout(pressTimer.current); if (longPress.current) setPaused(false) }}
          onContextMenu={(e) => e.preventDefault()}>
          {!url ? <div className="spinner" /> : story.kind === 'video' ? (
            <video key={story.id} ref={videoRef} src={url} autoPlay playsInline
              onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration) setProgress(v.currentTime / v.duration) }}
              onEnded={next} />
          ) : (
            <img key={story.id} src={url} alt="" draggable={false} />
          )}
        </div>

        {story.caption && <p className="story-caption">{story.caption}</p>}

        {isMine && (
          <button className="story-viewers-btn" onClick={openViewers}>👁 본 사람 보기</button>
        )}

        {viewers !== null && (
          <div className="story-sheet" onClick={() => setViewers(null)}>
            <div className="story-sheet-body" onClick={(e) => e.stopPropagation()}>
              <h3>본 사람 {viewers.length}명</h3>
              {viewers.length === 0 ? <p className="muted">아직 본 사람이 없습니다.</p> : (
                <ul>
                  {viewers.map((v) => (
                    <li key={v.viewer.id}>
                      <Avatar profile={v.viewer} size={36} />
                      <div><strong>{v.viewer.display_name}</strong><small>{v.viewer.department || ''}</small></div>
                      <small className="muted">{timeAgo(v.viewed_at)}</small>
                    </li>
                  ))}
                </ul>
              )}
              <button className="btn ghost" onClick={() => setViewers(null)}>닫기</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
