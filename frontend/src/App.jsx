import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { stitchstockApi } from './api/stitchstockApi'
import Layout from './components/Layout'
import DashboardPage from './pages/DashboardPage'
import InventoryPage from './pages/InventoryPage'
import ProductsPage from './pages/ProductsPage'
import StockManagementPage from './pages/StockManagementPage'
import SuppliersPage from './pages/SuppliersPage'
import TransactionsPage from './pages/TransactionsPage'

export default function App() {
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  )
}
