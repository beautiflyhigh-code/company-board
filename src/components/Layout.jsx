import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { APP_NAME } from '../config'
import Avatar from './Avatar'
import { HomeIcon, PlusIcon, BookmarkIcon, BellIcon, SettingsIcon } from './Icons'

export default function Layout() {
  const { profile, isAdmin, unread } = useAuth()
  const { pathname } = useLocation()

  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">{APP_NAME}</Link>
        <div className="topbar-actions">
          {isAdmin && (
            <NavLink to="/admin" className="icon-btn" aria-label="관리자">
              <SettingsIcon />
            </NavLink>
          )}
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <nav className="bottomnav">
        <NavLink to="/" end aria-label="홈"><HomeIcon filled={pathname === '/'} /></NavLink>
        <NavLink to="/saved" aria-label="저장함"><BookmarkIcon filled={pathname === '/saved'} /></NavLink>
        <NavLink to="/new" className="nav-new" aria-label="글쓰기"><PlusIcon /></NavLink>
        <NavLink to="/notifications" aria-label="알림" className="nav-bell">
          <BellIcon filled={pathname === '/notifications'} />
          {unread > 0 && <span className="dot-count">{unread > 99 ? '99+' : unread}</span>}
        </NavLink>
        <NavLink to="/me" aria-label="내 프로필"><Avatar profile={profile} size={26} /></NavLink>
      </nav>
    </div>
  )
}
