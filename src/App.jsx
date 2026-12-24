import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { isConfigured } from './supabase'
import { APP_NAME } from './config'
import { AuthProvider, useAuth } from './context/AuthContext'
import Layout from './components/Layout'
import Login from './pages/Login'
import ResetPassword from './pages/ResetPassword'
import Feed from './pages/Feed'
import NewPost from './pages/NewPost'
import PostDetail from './pages/PostDetail'
import EditPost from './pages/EditPost'
import Saved from './pages/Saved'
import Notifications from './pages/Notifications'
import Profile from './pages/Profile'
import Admin from './pages/Admin'

function SetupNeeded() {
  return (
    <div className="login">
      <div className="login-card">
        <h1 className="brand big">{APP_NAME}</h1>
        <p><strong>Supabase 연결 정보가 아직 없습니다.</strong></p>
        <p className="muted small">
          프로젝트 폴더에 <code>.env.local</code> 파일을 만들고 <code>VITE_SUPABASE_URL</code>,{' '}
          <code>VITE_SUPABASE_ANON_KEY</code> 를 넣어 주세요. 자세한 방법은 README.md 에 있습니다.
          Vercel 에서는 Project Settings → Environment Variables 에 같은 이름으로 넣습니다.
        </p>
      </div>
    </div>
  )
}

function Gate() {
  const { session, profile, signOut, recovering } = useAuth()
  if (session === undefined || (session && profile === undefined)) return <div className="spinner page" />
  if (!session) return <Login />
  if (recovering) return <ResetPassword />
  if (!profile) {
    return (
      <div className="login"><div className="login-card">
        <p>회원 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p>
        <button className="btn ghost" onClick={signOut}>로그아웃</button>
      </div></div>
    )
  }
  if (!profile.is_active) {
    return (
      <div className="login"><div className="login-card">
        <h2>비활성화된 계정입니다</h2>
        <p className="muted">관리자에게 문의해 주세요.</p>
        <button className="btn ghost" onClick={signOut}>로그아웃</button>
      </div></div>
    )
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Feed />} />
        <Route path="new" element={<NewPost />} />
        <Route path="post/:id" element={<PostDetail />} />
        <Route path="post/:id/edit" element={<EditPost />} />
        <Route path="saved" element={<Saved />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="me" element={<Profile />} />
        <Route path="u/:id" element={<Profile />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  if (!isConfigured) return <SetupNeeded />
  return (
    <BrowserRouter>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </BrowserRouter>
  )
}
