import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Boxes,
  Package,
  Truck,
} from 'lucide-react'
import { stitchstockApi } from '../api/stitchstockApi'
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  StatCard,
  StatusBadge,
  formatDateTime,
  formatQty,
  formatVariantLabel,
} from '../components/UiComponents'

export default function DashboardPage({ refreshSignal }) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [data, setData] = useState({
    products: [],
    inventory: [],
    lowStock: [],
    suppliers: [],
    transactions: [],
  })

  const loadDashboard = useCallback(async () => {
    setError('')
    try {
      const [products, inventory, lowStock, suppliers, transactions] =
        await Promise.all([
          stitchstockApi.getProducts({ activeOnly: false }),
          stitchstockApi.getInventory({ activeOnly: true }),
          stitchstockApi.getLowStock({ limit: 50 }),
          stitchstockApi.getSuppliers({ activeOnly: false }),
          stitchstockApi.getTransactions({ limit: 10 }),
        ])
      setData({ products, inventory, lowStock, suppliers, transactions })
    } catch (err) {
      setError(err.message || 'Failed to load dashboard data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard, refreshSignal])

  if (loading) {
    return <LoadingState message="Loading StitchStock overview..." />
  }

  return (
    <>
      <ErrorAlert message={error} onDismiss={() => setError('')} />

      <div className="stats-grid">
        <StatCard
          label="Total Products"
          value={data.products.length}
          icon={Package}
        />
        <StatCard
          label="Active Inventory Variants"
          value={data.inventory.length}
          icon={Boxes}
        />
        <StatCard
          label="Low Stock Items"
          value={data.lowStock.length}
          icon={AlertTriangle}
          tone={data.lowStock.length > 0 ? 'danger' : 'primary'}
        />
        <StatCard
          label="Total Suppliers"
          value={data.suppliers.length}
          icon={Truck}
        />
      </div>

      <div className="two-col-grid">
        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Low-Stock Alerts</h2>
              <p className="card-subtitle">
                Variants at or below minimum threshold
              </p>
            </div>
            <Link to="/inventory" className="btn btn-secondary btn-sm">
              View Inventory
            </Link>
          </div>

          {data.lowStock.length === 0 ? (
            <EmptyState
              title="All stock levels healthy"
              description="No active variants are currently at or below their minimum threshold."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Variant</th>
                    <th>Available</th>
                    <th>Threshold</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lowStock.slice(0, 8).map((item) => (
                    <tr key={item.variant_id} className="row-low-stock">
                      <td>
                        <strong>{item.product_name}</strong>
                      </td>
                      <td>{formatVariantLabel(item)}</td>
                      <td>
                        <StatusBadge
                          variant={
                            Number(item.quantity_on_hand) === 0
                              ? 'danger'
                              : 'warning'
                          }
                        >
                          {formatQty(item.quantity_on_hand)}{' '}
                          {item.unit_abbreviation || ''}
                        </StatusBadge>
                      </td>
                      <td>
                        {formatQty(item.min_stock_level)}{' '}
                        {item.unit_abbreviation || ''}
                      </td>
                      <td>
                        <Link
                          to={`/stock?variantId=${item.variant_id}`}
                          className="btn btn-primary btn-sm"
                        >
                          Restock
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Stock Transactions</h2>
              <p className="card-subtitle">
                Latest movements from dashboard and MCP
              </p>
            </div>
            <Link to="/transactions" className="btn btn-secondary btn-sm">
              View All
            </Link>
          </div>

          {data.transactions.length === 0 ? (
            <EmptyState
              title="No transactions recorded"
              description="Stock-in, stock-out, and adjustment movements will appear here."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Type</th>
                    <th>Delta</th>
                    <th>Balance</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {data.transactions.map((tx) => {
                    const badgeType =
                      tx.transaction_type === 'IN'
                        ? 'success'
                        : tx.transaction_type === 'OUT'
                          ? 'danger'
                          : 'info'
                    const deltaPrefix =
                      Number(tx.quantity_delta) > 0 ? '+' : ''
                    return (
                      <tr key={tx.id}>
                        <td>
                          <strong>{tx.product_name}</strong>
                          <div className="muted" style={{ fontSize: 12 }}>
                            {formatVariantLabel(tx)}
                          </div>
                        </td>
                        <td>
                          <StatusBadge variant={badgeType}>
                            {tx.transaction_type}
                          </StatusBadge>
                        </td>
                        <td className="mono">
                          {deltaPrefix}
                          {formatQty(tx.quantity_delta)}{' '}
                          {tx.unit_abbreviation || ''}
                        </td>
                        <td className="mono">
                          {formatQty(tx.balance_after)}{' '}
                          {tx.unit_abbreviation || ''}
                        </td>
                        <td style={{ fontSize: 12.5 }}>
                          {formatDateTime(tx.created_at)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  )
}
