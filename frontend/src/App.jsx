import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { stitchstockApi } from './api/stitchstockApi'
import { AuthProvider, useAuth } from './auth/AuthContext'
import Layout from './components/Layout'
import { LoadingState } from './components/UiComponents'
import DashboardPage from './pages/DashboardPage'
import InventoryPage from './pages/InventoryPage'
import LoginPage from './pages/LoginPage'
import ProductsPage from './pages/ProductsPage'
import StockManagementPage from './pages/StockManagementPage'
import SuppliersPage from './pages/SuppliersPage'
import TransactionsPage from './pages/TransactionsPage'
import UsersPage from './pages/UsersPage'

export default function App() {
  return (
    <AuthProvider>
      <AuthGate />
    </AuthProvider>
  )
}

function AuthGate() {
  const { status, retry } = useAuth()

  if (status === 'checking') {
    return <LoadingState message="Connecting to StitchStock..." />
  }
  if (status === 'offline') {
    return (
      <div className="login-shell">
        <div className="login-card">
          <div className="login-title">Can't reach the server</div>
          <p className="muted">
            The StitchStock backend isn't responding. If it was idle, it may take up to a minute to wake up.
          </p>
          <button type="button" className="btn btn-primary btn-block" onClick={retry}>
            Try Again
          </button>
        </div>
      </div>
    )
  }
  if (status !== 'signed-in') {
    return <LoginPage />
  }
  return <SignedInApp />
}

function SignedInApp() {
  const { isOwner } = useAuth()
  const [refreshSignal, setRefreshSignal] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const [apiHealthy, setApiHealthy] = useState(null)

  const checkHealth = useCallback(async () => {
    try {
      const res = await stitchstockApi.getHealth()
      setApiHealthy(res?.status === 'healthy')
    } catch {
      setApiHealthy(false)
    }
  }, [])

  const triggerRefresh = useCallback(() => {
    setRefreshing(true)
    setRefreshSignal((n) => n + 1)
    checkHealth().finally(() => {
      setTimeout(() => setRefreshing(false), 250)
    })
  }, [checkHealth])

  useEffect(() => {
    checkHealth()
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        setRefreshSignal((n) => n + 1)
        checkHealth()
      }
    }, 20000)
    return () => clearInterval(timer)
  }, [checkHealth])

  return (
    <BrowserRouter>
      <Layout
        apiHealthy={apiHealthy}
        onRefresh={triggerRefresh}
        refreshing={refreshing}
      >
        <Routes>
          <Route
            path="/"
            element={<DashboardPage refreshSignal={refreshSignal} />}
          />
          <Route
            path="/products"
            element={
              <ProductsPage
                refreshSignal={refreshSignal}
                onDataChanged={triggerRefresh}
              />
            }
          />
          <Route
            path="/inventory"
            element={
              <InventoryPage
                refreshSignal={refreshSignal}
                onDataChanged={triggerRefresh}
              />
            }
          />
          <Route
            path="/stock"
            element={
              <StockManagementPage
                refreshSignal={refreshSignal}
                onDataChanged={triggerRefresh}
              />
            }
          />
          <Route
            path="/suppliers"
            element={
              <SuppliersPage
                refreshSignal={refreshSignal}
                onDataChanged={triggerRefresh}
              />
            }
          />
          <Route
            path="/transactions"
            element={<TransactionsPage refreshSignal={refreshSignal} />}
          />
          {isOwner ? <Route path="/users" element={<UsersPage />} /> : null}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
