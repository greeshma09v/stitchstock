import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, SlidersHorizontal } from 'lucide-react'
import { stitchstockApi } from '../api/stitchstockApi'
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
  StatusBadge,
  SuccessAlert,
  formatQty,
  formatVariantLabel,
} from '../components/UiComponents'

export default function InventoryPage({ refreshSignal, onDataChanged }) {
  const [items, setItems] = useState([])
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [thresholdItem, setThresholdItem] = useState(null)
  const [newThreshold, setNewThreshold] = useState('')
  const [savingThreshold, setSavingThreshold] = useState(false)

  const loadInventory = useCallback(async () => {
    setError('')
    try {
      const [invData, catData] = await Promise.all([
        stitchstockApi.getInventory({
          search: search.trim() || undefined,
          categoryId: categoryFilter || undefined,
          lowStockOnly,
          activeOnly: true,
        }),
        stitchstockApi.getCategories(false),
      ])
      setItems(invData)
      setCategories(catData)
    } catch (err) {
      setError(err.message || 'Failed to load inventory.')
    } finally {
      setLoading(false)
    }
  }, [search, categoryFilter, lowStockOnly])

  useEffect(() => {
    loadInventory()
  }, [loadInventory, refreshSignal])

  const openThresholdModal = (item) => {
    setThresholdItem(item)
    setNewThreshold(String(item.min_stock_level ?? 0))
  }

  const handleSaveThreshold = async (e) => {
    e.preventDefault()
    if (!thresholdItem || savingThreshold) return
    setSavingThreshold(true)
    setError('')
    setSuccess('')
    try {
      await stitchstockApi.updateMinStock(
        thresholdItem.variant_id,
        Number(newThreshold),
      )
      setSuccess(
        `Updated minimum threshold for "${thresholdItem.product_name}".`,
      )
      setThresholdItem(null)
      await loadInventory()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Failed to update threshold.')
    } finally {
      setSavingThreshold(false)
    }
  }

  return (
    <>
      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessAlert message={success} onDismiss={() => setSuccess('')} />

      <div className="card">
        <div className="card-header">
          <div className="toolbar" style={{ width: '100%' }}>
            <div className="toolbar-filters">
              <div className="search-box">
                <Search size={15} />
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search product, SKU, or variant color..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="form-control"
                style={{ width: 'auto', minWidth: 160 }}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 550,
                  cursor: 'pointer',
                }}
              >
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(e) => setLowStockOnly(e.target.checked)}
                />
                <span>Low Stock Only</span>
              </label>
            </div>

            <Link to="/stock" className="btn btn-primary">
              Record Stock Movement
            </Link>
          </div>
        </div>

        {loading ? (
          <LoadingState message="Loading inventory..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No inventory items found"
            description="Try clearing your filters or adding a new product."
          />
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Variant</th>
                  <th>SKU</th>
                  <th>Available Stock</th>
                  <th>Unit</th>
                  <th>Min Threshold</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const qty = Number(item.quantity_on_hand)
                  const isOut = qty <= 0
                  const statusBadge = isOut
                    ? { label: 'Out of Stock', variant: 'danger' }
                    : item.is_low_stock
                      ? { label: 'Low Stock', variant: 'warning' }
                      : { label: 'In Stock', variant: 'success' }

                  return (
                    <tr
                      key={item.variant_id}
                      className={item.is_low_stock ? 'row-low-stock' : ''}
                    >
                      <td>
                        <strong>{item.product_name}</strong>
                        <div className="muted" style={{ fontSize: 12 }}>
                          {item.category_name || '—'}
                          {item.supplier_name ? ` · ${item.supplier_name}` : ''}
                        </div>
                      </td>
                      <td>{formatVariantLabel(item)}</td>
                      <td className="mono">
                        {item.variant_sku || item.product_sku || '—'}
                      </td>
                      <td className="mono">
                        <strong>{formatQty(item.quantity_on_hand)}</strong>
                      </td>
                      <td>
                        {item.unit_name
                          ? `${item.unit_name} (${item.unit_abbreviation || ''})`
                          : item.unit_abbreviation || '—'}
                      </td>
                      <td className="mono">
                        {formatQty(item.min_stock_level)}
                      </td>
                      <td>
                        <StatusBadge variant={statusBadge.variant}>
                          {statusBadge.label}
                        </StatusBadge>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openThresholdModal(item)}
                          >
                            <SlidersHorizontal size={13} />
                            <span>Threshold</span>
                          </button>
                          <Link
                            to={`/stock?variantId=${item.variant_id}`}
                            className="btn btn-secondary btn-sm"
                          >
                            Move Stock
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={Boolean(thresholdItem)}
        title="Update Minimum Stock Threshold"
        onClose={() => !savingThreshold && setThresholdItem(null)}
      >
        {thresholdItem ? (
          <form onSubmit={handleSaveThreshold} className="form-grid">
            <div className="form-group full">
              <div className="muted">
                {thresholdItem.product_name} —{' '}
                {formatVariantLabel(thresholdItem)}
              </div>
            </div>
            <div className="form-group full">
              <label className="form-label" htmlFor="min-threshold-input">
                Minimum Stock Level ({thresholdItem.unit_abbreviation || 'units'})
              </label>
              <input
                id="min-threshold-input"
                type="number"
                step="0.001"
                min="0"
                required
                className="form-control"
                value={newThreshold}
                onChange={(e) => setNewThreshold(e.target.value)}
              />
            </div>
            <div className="form-group full form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setThresholdItem(null)}
                disabled={savingThreshold}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={savingThreshold}
              >
                {savingThreshold ? 'Saving...' : 'Update Threshold'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </>
  )
}
