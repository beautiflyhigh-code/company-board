import { useState } from 'react'
import { supabase } from '../supabase'
import { APP_NAME } from '../config'
import { friendlyError } from '../lib/format'

export default function Login() {
  const [email, setEmail] = useState('')
  const [name, setName] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: window.location.origin,
        data: name.trim() ? { display_name: name.trim() } : undefined,
      },
    })
    setBusy(false)
    if (error) setError(friendlyError(error))
    else setSent(true)
  }

  return (
    <div className="login">
      <div className="login-card">
        <h1 className="brand big">{APP_NAME}</h1>
        <p className="muted">동료들과 사진·자료·소식을 나누는 사내 공간</p>
        {sent ? (
          <div className="sent">
            <p><strong>{email}</strong> 으로 로그인 링크를 보냈습니다.</p>
            <p className="muted">메일함(스팸함 포함)에서 링크를 눌러 주세요. 이 창은 닫아도 됩니다.</p>
            <button className="btn ghost" onClick={() => setSent(false)}>다른 이메일로 받기</button>
          </div>
        ) : (
          <form onSubmit={submit} className="form">
            <input type="email" required placeholder="회사 이메일" value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            <input placeholder="이름 (처음 가입할 때만)" value={name} maxLength={20}
              onChange={(e) => setName(e.target.value.replace(/\s/g, ''))} />
            <button className="btn primary" disabled={busy}>{busy ? '보내는 중…' : '로그인 링크 받기'}</button>
            {error && <p className="notice error">{error}</p>}
            <p className="muted small">비밀번호 없이, 이메일로 받은 링크를 누르면 로그인됩니다.</p>
          </form>
        )}
      </div>
    </div>
  )
}
