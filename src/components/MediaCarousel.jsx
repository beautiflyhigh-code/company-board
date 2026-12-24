import { useRef, useState } from 'react'
import { useSignedUrl } from '../lib/storage'

function Slide({ item }) {
  const url = useSignedUrl(item.storage_path)
  if (!url) return <div className="slide slide-loading" />
  if (item.kind === 'video')
    return <video className="slide" src={url} controls playsInline preload="metadata" />
  return <img className="slide" src={url} alt={item.file_name} loading="lazy" />
}

export default function MediaCarousel({ items }) {
  const [index, setIndex] = useState(0)
  const track = useRef(null)
  if (!items.length) return null

  const onScroll = () => {
    const el = track.current
    setIndex(Math.round(el.scrollLeft / el.clientWidth))
  }
  const go = (i) => track.current.scrollTo({ left: i * track.current.clientWidth, behavior: 'smooth' })

  return (
    <div className="carousel">
      <div className="carousel-track" ref={track} onScroll={onScroll}>
        {items.map((it) => <Slide key={it.id} item={it} />)}
      </div>
      {items.length > 1 && (
        <>
          {index > 0 && <button className="carousel-nav prev" onClick={() => go(index - 1)} aria-label="이전">‹</button>}
          {index < items.length - 1 && <button className="carousel-nav next" onClick={() => go(index + 1)} aria-label="다음">›</button>}
          <span className="carousel-count">{index + 1}/{items.length}</span>
          <div className="carousel-dots">
            {items.map((it, i) => <span key={it.id} className={i === index ? 'on' : ''} />)}
          </div>
        </>
      )}
    </div>
  )
}
