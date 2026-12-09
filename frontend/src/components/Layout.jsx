import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  ArrowLeftRight,
  Boxes,
  History,
  LayoutDashboard,
  Menu,
  Package,
  RefreshCw,
  Scissors,
  Truck,
  X,
} from 'lucide-react'

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/stock', label: 'Stock Management', icon: ArrowLeftRight },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/transactions', label: 'Transactions', icon: History },
]

const PAGE_TITLES = {
  '/': 'Dashboard Overview',
  '/products': 'Product Catalog',
  '/inventory': 'Inventory & Stock Levels',
  '/stock': 'Stock Management',
  '/suppliers': 'Suppliers',
  '/transactions': 'Stock Transaction History',
}

export default function Layout({ children, apiHealthy, onRefresh, refreshing }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()
  const title = PAGE_TITLES[location.pathname] || 'StitchStock'

  return (
    <div className="app-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Scissors size={18} />
          </div>
          <div style={{ flex: 1 }}>
            <div className="brand-title">StitchStock</div>
            <div className="brand-subtitle">Textile &amp; Stitching Inventory</div>
          </div>
          <button
            type="button"
            className="menu-toggle"
            style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `nav-link ${isActive ? 'active' : ''}`
                }
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            )
          })}
        </nav>

        <div className="sidebar-footer">
          <div>
            Backend:{' '}
            <strong style={{ color: apiHealthy ? '#86efac' : '#fca5a5' }}>
              {apiHealthy === null
                ? 'Checking...'
                : apiHealthy
                  ? 'Connected'
                  : 'Offline'}
            </strong>
          </div>
          <div style={{ marginTop: 4 }}>Live PostgreSQL + MCP Sync</div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-toggle"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={18} />
            </button>
            <h1 className="topbar-title">{title}</h1>
          </div>

          <div className="topbar-actions">
            {onRefresh ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={onRefresh}
                disabled={refreshing}
              >
                <RefreshCw size={14} />
                <span>{refreshing ? 'Refreshing...' : 'Refresh Data'}</span>
              </button>
            ) : null}
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  )
}
