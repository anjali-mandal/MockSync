import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, LayoutDashboard, LogOut, UserRound } from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import Brand from './Brand'

export default function AppShell({ children }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false)
  const accountActionsRef = useRef(null)
  const accountTriggerRef = useRef(null)

  useEffect(() => {
    if (!isAccountMenuOpen) return undefined

    function handlePointerDown(event) {
      if (!accountActionsRef.current?.contains(event.target)) {
        setIsAccountMenuOpen(false)
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsAccountMenuOpen(false)
        accountTriggerRef.current?.focus()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isAccountMenuOpen])

  function handleSignOut() {
    setIsAccountMenuOpen(false)
    signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Brand />
          <nav className="main-nav" aria-label="Main navigation">
            <NavLink to="/dashboard" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <LayoutDashboard size={17} /> Overview
            </NavLink>
            <NavLink to="/schedule" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <CalendarDays size={17} /> Schedule
            </NavLink>
          </nav>
          <div className="account-actions" ref={accountActionsRef}>
            <button
              ref={accountTriggerRef}
              type="button"
              className="account-trigger"
              aria-label="Open account menu"
              aria-expanded={isAccountMenuOpen}
              aria-controls="account-dropdown"
              onClick={() => setIsAccountMenuOpen((open) => !open)}
            >
              <span className="avatar">{user?.full_name?.charAt(0)?.toUpperCase() || 'U'}</span>
              <span className="account-name">{user?.full_name}</span>
              <ChevronDown size={15} className={isAccountMenuOpen ? 'account-chevron open' : 'account-chevron'} />
            </button>
            {isAccountMenuOpen && (
              <div className="account-dropdown" id="account-dropdown">
                <div className="account-dropdown-heading">
                  <span className="account-dropdown-label">Signed in as</span>
                  <strong>{user?.full_name}</strong>
                </div>
                <Link
                  to="/profile"
                  className="account-dropdown-item"
                  onClick={() => setIsAccountMenuOpen(false)}
                >
                  <UserRound size={17} />
                  <span>
                    <strong>Edit profile</strong>
                    <small>Update your details</small>
                  </span>
                </Link>
                <button type="button" className="account-dropdown-item sign-out-item" onClick={handleSignOut}>
                  <LogOut size={17} />
                  <span><strong>Log out</strong></span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="page-content">{children}</main>
      <footer className="app-footer">
        <span>© {new Date().getFullYear()} InterviewArena</span>
        <span>Practice with purpose.</span>
      </footer>
    </div>
  )
}
