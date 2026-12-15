import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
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
          label="Products"
          value={data.products.length}
          icon={Package}
          to="/products"
        />
        <StatCard
          label="Stock Lines"
          value={data.inventory.length}
          hint="Active variants tracked"
          icon={Boxes}
          to="/inventory"
        />
        <StatCard
          label="Low Stock"
          value={data.lowStock.length}
          hint={data.lowStock.length > 0 ? 'Need restocking' : 'All healthy'}
          icon={AlertTriangle}
          tone={data.lowStock.length > 0 ? 'danger' : 'primary'}
          to="/inventory?low=1"
        />
        <StatCard
          label="Suppliers"
          value={data.suppliers.length}
          icon={Truck}
          tone="accent"
          to="/suppliers"
        />
      </div>

      <div className="quick-actions">
        <Link to="/stock?tab=in" className="quick-action">
          <span className="quick-action-icon in">
            <ArrowDownLeft size={18} />
          </span>
          <span>
            Stock In
            <small>Receive material</small>
          </span>
        </Link>
        <Link to="/stock?tab=out" className="quick-action">
          <span className="quick-action-icon out">
            <ArrowUpRight size={18} />
          </span>
          <span>
            Stock Out
            <small>Issue or sell</small>
          </span>
        </Link>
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
              <table className="responsive-table">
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
                      <td className="cell-primary" data-label="Product">
                        <strong>{item.product_name}</strong>
                      </td>
                      <td data-label="Variant">{formatVariantLabel(item)}</td>
                      <td data-label="Available">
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
                      <td data-label="Threshold">
                        {formatQty(item.min_stock_level)}{' '}
                        {item.unit_abbreviation || ''}
                      </td>
                      <td className="cell-actions" data-label="Action">
                        <Link
                          to={`/stock?variantId=${item.variant_id}&tab=in`}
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
              <table className="responsive-table">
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
                        <td className="cell-primary" data-label="Product">
                          <strong>{tx.product_name}</strong>
                          <div className="cell-sub">
                            {formatVariantLabel(tx)}
                          </div>
                        </td>
                        <td data-label="Type">
                          <StatusBadge variant={badgeType}>
                            {tx.transaction_type}
                          </StatusBadge>
                        </td>
                        <td className="mono" data-label="Delta">
                          {deltaPrefix}
                          {formatQty(tx.quantity_delta)}{' '}
                          {tx.unit_abbreviation || ''}
                        </td>
                        <td className="mono" data-label="Balance">
                          {formatQty(tx.balance_after)}{' '}
                          {tx.unit_abbreviation || ''}
                        </td>
                        <td data-label="When" style={{ fontSize: 12.5 }}>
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
