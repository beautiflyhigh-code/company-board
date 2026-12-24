import { useState } from 'react'
import { downloadFile } from '../lib/storage'
import { formatBytes, friendlyError } from '../lib/format'
import { FileIcon } from './Icons'

export default function Attachments({ files }) {
  const [busy, setBusy] = useState(null)
  if (!files.length) return null
  const open = async (f) => {
    setBusy(f.id)
    try { await downloadFile(f.storage_path, f.file_name) }
    catch (e) { alert(friendlyError(e)) }
    finally { setBusy(null) }
  }
  return (
    <ul className="files">
      {files.map((f) => (
        <li key={f.id}>
          <button onClick={() => open(f)} disabled={busy === f.id}>
            <FileIcon />
            <span className="file-name">{f.file_name}</span>
            <span className="file-size">{busy === f.id ? '받는 중…' : formatBytes(f.size_bytes)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}
