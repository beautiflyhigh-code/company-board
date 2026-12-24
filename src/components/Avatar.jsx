import { useSignedUrl } from '../lib/storage'

const COLORS = ['#f58529', '#dd2a7b', '#8134af', '#515bd4', '#1f9d55', '#0ea5e9']

export default function Avatar({ profile, size = 32 }) {
  const url = useSignedUrl(profile?.avatar_path)
  const name = profile?.display_name || '?'
  const color = COLORS[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length]
  const style = { width: size, height: size, fontSize: size * 0.42 }
  if (url) return <img className="avatar" src={url} alt="" style={style} />
  return (
    <span className="avatar avatar-fallback" style={{ ...style, background: color }}>
      {name.slice(0, 1)}
    </span>
  )
}
