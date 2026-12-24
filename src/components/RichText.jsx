import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const TOKEN_RE = /(https?:\/\/[^\s<>"']+|@[^\s@.,!?:;)]+)/g

// 본문의 링크와 @멘션을 눌러볼 수 있게 표시합니다.
export default function RichText({ text }) {
  const { members } = useAuth()
  const byName = new Map(members.map((m) => [m.display_name, m]))
  const parts = (text || '').split(TOKEN_RE)
  return parts.map((part, i) => {
    if (i % 2 === 0) return part
    if (part.startsWith('@')) {
      const m = byName.get(part.slice(1))
      return m
        ? <Link key={i} className="mention" to={`/u/${m.id}`}>{part}</Link>
        : part
    }
    return (
      <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="link">
        {part}
      </a>
    )
  })
}
