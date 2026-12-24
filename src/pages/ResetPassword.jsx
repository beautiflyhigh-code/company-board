import { useState } from 'react'
import { supabase } from '../supabase'
import { useAuth } from '../context/AuthContext'
import { APP_NAME } from '../config'
import { friendlyError } from '../lib/format'

// 재설정 메일의 링크로 들어왔을 때 새 비밀번호를 정하는 화면
export default function ResetPassword() {
  const { finishRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    if (password.length < 8) return setError('비밀번호는 8자 이상으로 정해 주세요.')
    if (password !== password2) return setError('비밀번호 확인이 일치하지 않습니다.')
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) return setError(friendlyError(error))
    alert('새 비밀번호로 바꿨습니다.')
    finishRecovery()
  }

  return (
    <div className="login">
      <div className="login-card">
        <h1 className="brand big">{APP_NAME}</h1>
        <form onSubmit={submit} className="form">
          <h2 className="form-title">새 비밀번호 정하기</h2>
          <input type="password" required placeholder="새 비밀번호 (8자 이상)" value={password}
            onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          <input type="password" required placeholder="새 비밀번호 확인" value={password2}
            onChange={(e) => setPassword2(e.target.value)} autoComplete="new-password" />
          <button className="btn primary" disabled={busy}>{busy ? '저장 중…' : '비밀번호 바꾸기'}</button>
          {error && <p className="notice error">{error}</p>}
        </form>
      </div>
    </div>
  )
}
