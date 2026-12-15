import { useCallback, useEffect, useState } from 'react'
import { stitchstockApi } from '../api/stitchstockApi'
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  StatusBadge,
  formatDateTime,
  formatQty,
  formatVariantLabel,
} from '../components/UiComponents'

export default function TransactionsPage({ refreshSignal }) {
  const [transactions, setTransactions] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [typeFilter, setTypeFilter] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadTransactions = useCallback(async () => {
    setError('')
    try {
      const [txData, supData] = await Promise.all([
        stitchstockApi.getTransactions({
          transactionType: typeFilter || undefined,
          supplierId: supplierFilter || undefined,
          limit: 100,
        }),
        stitchstockApi.getSuppliers({ activeOnly: false }),
      ])
      setTransactions(txData)
      setSuppliers(supData)
    } catch (err) {
      setError(err.message || 'Failed to load stock transactions.')
    } finally {
      setLoading(false)
    }
  }, [typeFilter, supplierFilter])

  useEffect(() => {
    loadTransactions()
  }, [loadTransactions, refreshSignal])

  return (
    <>
      <ErrorAlert message={error} onDismiss={() => setError('')} />

      <div className="card">
        <div className="card-header">
          <div className="toolbar" style={{ width: '100%' }}>
            <div className="toolbar-filters">
              <select
                className="form-control"
                style={{ width: 'auto', minWidth: 160 }}
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="">All Types</option>
                <option value="IN">IN (Stock In)</option>
                <option value="OUT">OUT (Stock Out)</option>
                <option value="ADJUSTMENT">ADJUSTMENT</option>
              </select>

              <select
                className="form-control"
                style={{ width: 'auto', minWidth: 180 }}
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
              >
                <option value="">All Suppliers</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <LoadingState message="Loading transaction history..." />
        ) : transactions.length === 0 ? (
          <EmptyState
            title="No stock transactions found"
            description="Stock movements recorded through the UI or Claude MCP will appear here."
          />
        ) : (
          <div className="table-wrap">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Product &amp; Variant</th>
                  <th>Type</th>
                  <th>Quantity</th>
                  <th>Previous Stock</th>
                  <th>Resulting Stock</th>
                  <th>Supplier</th>
                  <th>Date &amp; Time</th>
                  <th>Recorded By</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => {
                  const delta = Number(tx.quantity_delta)
                  const balanceAfter = Number(tx.balance_after)
                  const previousStock = balanceAfter - delta
                  const badgeVariant =
                    tx.transaction_type === 'IN'
                      ? 'success'
                      : tx.transaction_type === 'OUT'
                        ? 'danger'
                        : 'info'

                  return (
                    <tr key={tx.id}>
                      <td className="cell-primary" data-label="Product & Variant">
                        <strong>{tx.product_name}</strong>
                        <div className="cell-sub">
                          {formatVariantLabel(tx)}
                        </div>
                      </td>
                      <td data-label="Type">
                        <StatusBadge variant={badgeVariant}>
                          {tx.transaction_type}
                        </StatusBadge>
                      </td>
                      <td className="mono" data-label="Quantity">
                        {delta > 0 ? '+' : ''}
                        {formatQty(delta)} {tx.unit_abbreviation || ''}
                      </td>
                      <td className="mono" data-label="Previous Stock">
                        {formatQty(previousStock)} {tx.unit_abbreviation || ''}
                      </td>
                      <td className="mono" data-label="Resulting Stock">
                        <strong>
                          {formatQty(balanceAfter)}{' '}
                          {tx.unit_abbreviation || ''}
                        </strong>
                      </td>
                      <td data-label="Supplier">{tx.supplier_name || '—'}</td>
                      <td data-label="Date & Time" style={{ fontSize: 12.5 }}>
                        {formatDateTime(tx.created_at)}
                      </td>
                      <td data-label="Recorded By">{tx.created_by_name || 'MCP / system'}</td>
                      <td data-label="Notes">{tx.notes || '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}
