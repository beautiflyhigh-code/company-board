import { useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import Avatar from './Avatar'

// "@" 를 입력하면 동료 이름 목록이 뜨는 입력칸
export default function MentionTextarea({ value, onChange, inputRef, rows = 3, ...rest }) {
  const { members, profile } = useAuth()
  const [query, setQuery] = useState(null)
  const [active, setActive] = useState(0)
  const ownRef = useRef(null)
  const ref = inputRef || ownRef

  const candidates = query === null ? [] : members
    .filter((m) => m.id !== profile?.id && m.display_name.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 6)

  const detect = (text, caret) => {
    const m = text.slice(0, caret).match(/(^|\s)@([^\s@]*)$/)
    setQuery(m ? m[2] : null)
    setActive(0)
  }

  const pick = (member) => {
    const el = ref.current
    const caret = el.selectionStart
    const before = value.slice(0, caret).replace(/@([^\s@]*)$/, `@${member.display_name} `)
    const next = before + value.slice(caret)
    onChange(next)
    setQuery(null)
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(before.length, before.length)
    })
  }

  const onKeyDown = (e) => {
    if (!candidates.length) return rest.onKeyDown?.(e)
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % candidates.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + candidates.length) % candidates.length) }
    else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pick(candidates[active]) }
    else if (e.key === 'Escape') setQuery(null)
    else rest.onKeyDown?.(e)
  }

  return (
    <div className="mention-box">
      <textarea
        {...rest}
        ref={ref}
        rows={rows}
        value={value}
        onChange={(e) => { onChange(e.target.value); detect(e.target.value, e.target.selectionStart) }}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
      />
      {candidates.length > 0 && (
        <ul className="mention-list">
          {candidates.map((m, i) => (
            <li key={m.id}>
              <button type="button" className={i === active ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(m) }}>
                <Avatar profile={m} size={24} />
                <span>{m.display_name}</span>
                {m.department && <small>{m.department}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
