export default function LinkPreview({ url, preview }) {
  if (!url) return null
  let host = url
  try { host = new URL(url).hostname.replace(/^www\./, '') } catch { /* keep */ }
  if (!preview?.title) return null
  return (
    <a className="link-card" href={url} target="_blank" rel="noopener noreferrer">
      {preview.image && <img src={preview.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
      <div className="link-card-text">
        <span className="link-card-host">{preview.siteName || host}</span>
        <strong>{preview.title}</strong>
        {preview.description && <p>{preview.description}</p>}
      </div>
    </a>
  )
}
