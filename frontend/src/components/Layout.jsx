import { useEffect, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  ArrowLeftRight,
  Boxes,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Scissors,
  Truck,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import ChangePasswordModal from './ChangePasswordModal'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, end: true },
  { to: '/inventory', label: 'Inventory', short: 'Inventory', icon: Boxes },
  { to: '/stock', label: 'Stock Movements', short: 'Stock', icon: ArrowLeftRight },
  { to: '/products', label: 'Products', short: 'Products', icon: Package },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/transactions', label: 'Transactions', icon: History },
  { to: '/users', label: 'Users', icon: Users, ownerOnly: true },
]

// The first four items get a slot in the phone bottom bar; the rest live under "More".
const BOTTOM_NAV_ITEMS = NAV_ITEMS.slice(0, 4)

const PAGE_TITLES = {
  '/': 'Dashboard',
  '/products': 'Products',
  '/inventory': 'Inventory',
  '/stock': 'Stock Movements',
  '/suppliers': 'Suppliers',
  '/transactions': 'Transactions',
  '/users': 'Users & Access',
}

function initials(name) {
  const parts = (name || '?').trim().split(/\s+/)
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).slice(0, 2)
}

export default function Layout({ children, apiHealthy, onRefresh, refreshing }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const { user, isOwner, logout } = useAuth()
  const location = useLocation()
  const title = PAGE_TITLES[location.pathname] || 'StitchStock'
  const displayName = user?.full_name || user?.username || ''
  const visibleNav = NAV_ITEMS.filter((item) => !item.ownerOnly || isOwner)
  const moreIsActive = !BOTTOM_NAV_ITEMS.some((item) =>
    item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
  )

  useEffect(() => {
    document.title = `${title} · StitchStock`
  }, [title])

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Scissors size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="brand-title">StitchStock</div>
            <div className="brand-subtitle">Textile &amp; Stitching Inventory</div>
          </div>
          <button
            type="button"
            className="menu-toggle"
            style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X size={16} />
          </button>
        </div>

        <div className="sidebar-section-label">Menu</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {visibleNav.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="sidebar-user">
          <div className="sidebar-user-row">
            <div className="avatar" aria-hidden="true">
              {initials(displayName)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div className="sidebar-user-name">{displayName}</div>
              <div className="sidebar-user-role">{isOwner ? 'Owner' : 'Staff'}</div>
            </div>
          </div>
          <div className="sidebar-user-actions">
            <button
              type="button"
              className="sidebar-action"
              onClick={() => {
                setSidebarOpen(false)
                setPasswordOpen(true)
              }}
            >
              <KeyRound size={14} />
              <span>Password</span>
            </button>
            <button type="button" className="sidebar-action" onClick={() => logout()}>
              <LogOut size={14} />
              <span>Sign out</span>
            </button>
          </div>
        </div>

        <div className="sidebar-footer">
          <span
            className={`status-dot ${apiHealthy === null ? '' : apiHealthy ? 'online' : 'offline'}`}
            aria-hidden="true"
          />
          <span>
            {apiHealthy === null
              ? 'Checking connection...'
              : apiHealthy
                ? 'Connected'
                : 'Server offline'}
          </span>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <h1 className="topbar-title">{title}</h1>
          </div>

          <div className="topbar-actions">
            {onRefresh ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh data"
              >
                <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
                <span className="btn-label-optional">
                  {refreshing ? 'Refreshing...' : 'Refresh'}
                </span>
              </button>
            ) : null}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>

      <nav className="bottom-nav" aria-label="Quick navigation">
        {BOTTOM_NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}
            >
              <span className="bottom-nav-icon">
                <Icon size={20} />
              </span>
              <span>{item.short}</span>
            </NavLink>
          )
        })}
        <button
          type="button"
          className={`bottom-nav-item ${moreIsActive ? 'active' : ''}`}
          onClick={() => setSidebarOpen(true)}
          aria-label="Open full menu"
        >
          <span className="bottom-nav-icon">
            <Menu size={20} />
          </span>
          <span>More</span>
        </button>
      </nav>

      <ChangePasswordModal open={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  )
}
