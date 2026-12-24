import { useState } from 'react'
import { supabase } from '../supabase'
import { APP_NAME } from '../config'
import { friendlyError } from '../lib/format'

const MIN_PASSWORD = 8

export default function Login() {
  const [mode, setMode] = useState('login') // login | signup | forgot
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null) // 안내 문구

  const switchMode = (m) => { setMode(m); setError(null); setDone(null); setPassword(''); setPassword2('') }

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    const mail = email.trim()

    if (mode === 'signup') {
      if (password.length < MIN_PASSWORD) return setError(`비밀번호는 ${MIN_PASSWORD}자 이상으로 정해 주세요.`)
      if (password !== password2) return setError('비밀번호 확인이 일치하지 않습니다.')
      if (!name.trim()) return setError('이름을 입력해 주세요.')
    }

    setBusy(true)
    let result
    if (mode === 'login') {
      result = await supabase.auth.signInWithPassword({ email: mail, password })
    } else if (mode === 'signup') {
      result = await supabase.auth.signUp({
        email: mail,
        password,
        options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() } },
      })
      // 이미 가입된 이메일이면 Supabase 는 오류 없이 빈 identities 를 돌려주고 메일을 보내지 않음
      if (!result.error && result.data.user && result.data.user.identities?.length === 0) {
        setBusy(false)
        setMode('forgot')
        setError('이미 가입된 이메일입니다. 아래 버튼으로 비밀번호 재설정 링크를 받아 비밀번호를 정해 주세요.')
        return
      }
      if (!result.error && !result.data.session) {
        setDone(`${mail} 로 인증 메일을 보냈습니다. 메일의 링크를 누른 뒤 여기서 로그인해 주세요.`)
      }
    } else {
      result = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: window.location.origin })
      if (!result.error) setDone(`${mail} 로 비밀번호 재설정 링크를 보냈습니다. 메일의 링크를 누르면 새 비밀번호를 정할 수 있습니다.`)
    }
    setBusy(false)
    if (result.error) setError(friendlyError(result.error))
  }

  const title = { login: '로그인', signup: '회원가입', forgot: '비밀번호 찾기' }[mode]

  return (
    <div className="login">
      <div className="login-card">
        <h1 className="brand big">{APP_NAME}</h1>
        <p className="muted">동료들과 사진·자료·소식을 나누는 사내 공간</p>

        {mode !== 'forgot' && (
          <div className="tabs center">
            <button className={mode === 'login' ? 'on' : ''} onClick={() => switchMode('login')}>로그인</button>
            <button className={mode === 'signup' ? 'on' : ''} onClick={() => switchMode('signup')}>회원가입</button>
          </div>
        )}

        {done ? (
          <div className="sent">
            <p>{done}</p>
            <p className="muted small">메일이 안 보이면 스팸함도 확인해 주세요.</p>
            <button className="btn ghost" onClick={() => switchMode('login')}>로그인 화면으로</button>
          </div>
        ) : (
          <form onSubmit={submit} className="form">
            {mode === 'forgot' && <h2 className="form-title">{title}</h2>}
            <input type="email" required placeholder="회사 이메일" value={email}
              onChange={(e) => setEmail(e.target.value)} autoComplete="email" />

            {mode === 'signup' && (
              <input required placeholder="이름 (띄어쓰기 없이)" value={name} maxLength={20}
                onChange={(e) => setName(e.target.value.replace(/\s/g, ''))} autoComplete="name" />
            )}

            {mode !== 'forgot' && (
              <input type="password" required placeholder={mode === 'signup' ? `비밀번호 (${MIN_PASSWORD}자 이상)` : '비밀번호'}
                value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} />
            )}
            {mode === 'signup' && (
              <input type="password" required placeholder="비밀번호 확인" value={password2}
                onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" />
            )}

            <button className="btn primary" disabled={busy}>
              {busy ? '처리 중…' : { login: '로그인', signup: '가입하기', forgot: '재설정 링크 받기' }[mode]}
            </button>
            {error && <p className="notice error">{error}</p>}

            {mode === 'login' && (
              <button type="button" className="link-btn" onClick={() => switchMode('forgot')}>비밀번호를 잊으셨나요?</button>
            )}
            {mode === 'forgot' && (
              <button type="button" className="link-btn" onClick={() => switchMode('login')}>로그인으로 돌아가기</button>
            )}
            {mode === 'signup' && (
              <p className="muted small">가입하면 이메일로 인증 링크가 옵니다. 링크를 누른 뒤 로그인하세요.</p>
            )}
          </form>
        )}
      </div>
    </div>
  )
}
