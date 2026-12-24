import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { cleanupMyExpiredStories, loadStoryGroups } from '../lib/stories'
import Avatar from './Avatar'
import StoryComposer from './StoryComposer'
import StoryViewer from './StoryViewer'

// 피드 맨 위의 동그란 소식 줄
export default function StoriesBar() {
  const { user, profile } = useAuth()
  const [groups, setGroups] = useState(null)
  const [failed, setFailed] = useState(false)
  const [viewing, setViewing] = useState(null) // 보고 있는 그룹 순번
  const [picked, setPicked] = useState(null)   // 올리려고 고른 파일
  const fileRef = useRef(null)

  const reload = useCallback(async () => {
    try {
      setGroups(await loadStoryGroups(user.id))
      setFailed(false)
    } catch {
      setFailed(true) // 표가 아직 없으면(SQL 미실행) 조용히 숨김
    }
  }, [user.id])

  useEffect(() => {
    reload()
    cleanupMyExpiredStories(user.id).catch(() => {})
  }, [reload, user.id])

  if (failed) return null

  const mine = groups?.find((g) => g.isMine)
  const others = (groups || []).filter((g) => !g.isMine)
  const ordered = mine ? [mine, ...others] : others

  const openMine = () => {
    if (mine) setViewing(0)
    else fileRef.current?.click()
  }

  return (
    <>
      <div className="stories-bar" aria-label="24시간 소식">
        <div className="story-bubble">
          <button className={`story-ring ${mine ? (mine.allSeen ? 'seen' : '') : 'none'}`} onClick={openMine}>
            <Avatar profile={profile} size={60} />
          </button>
          <button className="story-add" onClick={() => fileRef.current?.click()} aria-label="소식 올리기">+</button>
          <span>내 소식</span>
        </div>
        {others.map((g, i) => (
          <div className="story-bubble" key={g.authorId}>
            <button className={`story-ring ${g.allSeen ? 'seen' : ''}`} onClick={() => setViewing(mine ? i + 1 : i)}>
              <Avatar profile={g.author} size={60} />
            </button>
            <span>{g.author?.display_name}</span>
          </div>
        ))}
        {groups && !others.length && <p className="stories-empty">동료의 소식이 올라오면 여기에 보입니다</p>}
        <input ref={fileRef} type="file" accept="image/*,video/*" hidden
          onChange={(e) => { if (e.target.files[0]) setPicked(e.target.files[0]); e.target.value = '' }} />
      </div>

      {picked && (
        <StoryComposer file={picked} onClose={() => setPicked(null)}
          onPosted={() => { setPicked(null); reload() }} />
      )}
      {viewing !== null && ordered[viewing] && (
        <StoryViewer groups={ordered} startIndex={viewing}
          onClose={() => { setViewing(null); reload() }} />
      )}
    </>
  )
}
