import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, Sliders } from 'lucide-react'
import { stitchstockApi } from '../api/stitchstockApi'
import { useAuth } from '../auth/AuthContext'
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  StatusBadge,
  SuccessAlert,
  formatQty,
  formatVariantLabel,
} from '../components/UiComponents'

export default function StockManagementPage({ refreshSignal, onDataChanged }) {
  const { isOwner } = useAuth()
  const [searchParams] = useSearchParams()
  const initialVariantId = searchParams.get('variantId') || ''
  const requestedTab = searchParams.get('tab')
  const [mobileTab, setMobileTab] = useState(
    ['in', 'out', 'adjust'].includes(requestedTab) ? requestedTab : 'in',
  )

  const [inventory, setInventory] = useState([])
  const [products, setProducts] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [inForm, setInForm] = useState({
    variant_id: initialVariantId,
    quantity: '',
    packaging_id: '',
    supplier_id: '',
    notes: '',
  })
  const [outForm, setOutForm] = useState({
    variant_id: initialVariantId,
    quantity: '',
    packaging_id: '',
    notes: '',
  })
  const [adjForm, setAdjForm] = useState({
    variant_id: initialVariantId,
    new_quantity: '',
    min_stock_level: '',
    notes: '',
  })

  const [submittingMode, setSubmittingMode] = useState('')

  const loadData = useCallback(async () => {
    setError('')
    try {
      const [invData, prodData, supData] = await Promise.all([
        stitchstockApi.getInventory({ activeOnly: true }),
        stitchstockApi.getProducts({ activeOnly: true }),
        stitchstockApi.getSuppliers({ activeOnly: true }),
      ])
      setInventory(invData)
      setProducts(prodData)
      setSuppliers(supData)

      const fallbackId = invData[0]?.variant_id ? String(invData[0].variant_id) : ''
      const chosenId = initialVariantId || fallbackId

      setInForm((prev) => ({
        ...prev,
        variant_id: prev.variant_id || chosenId,
      }))
      setOutForm((prev) => ({
        ...prev,
        variant_id: prev.variant_id || chosenId,
      }))
      setAdjForm((prev) => ({
        ...prev,
        variant_id: prev.variant_id || chosenId,
      }))
    } catch (err) {
      setError(err.message || 'Failed to load stock data.')
    } finally {
      setLoading(false)
    }
  }, [initialVariantId])

  useEffect(() => {
    loadData()
  }, [loadData, refreshSignal])

  const packagingByVariant = useMemo(() => {
    const map = new Map()
    products.forEach((product) => {
      ;(product.variants || []).forEach((variant) => {
        map.set(String(variant.id), variant.packaging_options || [])
      })
    })
    return map
  }, [products])

  const inventoryByVariant = useMemo(() => {
    const map = new Map()
    inventory.forEach((item) => {
      map.set(String(item.variant_id), item)
    })
    return map
  }, [inventory])

  const renderVariantOptions = () =>
    inventory.map((item) => (
      <option key={item.variant_id} value={item.variant_id}>
        {item.product_name} — {formatVariantLabel(item)} (
        {formatQty(item.quantity_on_hand)} {item.unit_abbreviation || ''})
      </option>
    ))

  const handleStockIn = async (e) => {
    e.preventDefault()
    if (submittingMode) return
    setSubmittingMode('in')
    setError('')
    setSuccess('')
    try {
      const res = await stitchstockApi.stockIn({
        variant_id: Number(inForm.variant_id),
        quantity: Number(inForm.quantity),
        packaging_id: inForm.packaging_id ? Number(inForm.packaging_id) : null,
        supplier_id: inForm.supplier_id ? Number(inForm.supplier_id) : null,
        notes: inForm.notes || null,
      })
      setSuccess(
        `Stock received for "${res.product_name}". New balance: ${formatQty(res.quantity_on_hand)} ${res.unit_abbreviation || ''}.`,
      )
      setInForm((prev) => ({ ...prev, quantity: '', notes: '' }))
      await loadData()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Stock-in failed.')
    } finally {
      setSubmittingMode('')
    }
  }

  const handleStockOut = async (e) => {
    e.preventDefault()
    if (submittingMode) return
    setSubmittingMode('out')
    setError('')
    setSuccess('')
    try {
      const res = await stitchstockApi.stockOut({
        variant_id: Number(outForm.variant_id),
        quantity: Number(outForm.quantity),
        packaging_id: outForm.packaging_id
          ? Number(outForm.packaging_id)
          : null,
        notes: outForm.notes || null,
      })
      setSuccess(
        `Stock issued for "${res.product_name}". Remaining balance: ${formatQty(res.quantity_on_hand)} ${res.unit_abbreviation || ''}.`,
      )
      setOutForm((prev) => ({ ...prev, quantity: '', notes: '' }))
      await loadData()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Stock-out failed.')
    } finally {
      setSubmittingMode('')
    }
  }

  const handleAdjust = async (e) => {
    e.preventDefault()
    if (submittingMode) return
    setSubmittingMode('adjust')
    setError('')
    setSuccess('')
    try {
      const res = await stitchstockApi.adjustStock({
        variant_id: Number(adjForm.variant_id),
        new_quantity: Number(adjForm.new_quantity),
        min_stock_level:
          adjForm.min_stock_level !== ''
            ? Number(adjForm.min_stock_level)
            : null,
        notes: adjForm.notes || null,
      })
      setSuccess(
        `Stock adjusted for "${res.product_name}". Current balance: ${formatQty(res.quantity_on_hand)} ${res.unit_abbreviation || ''}.`,
      )
      setAdjForm((prev) => ({
        ...prev,
        new_quantity: '',
        min_stock_level: '',
        notes: '',
      }))
      await loadData()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Stock adjustment failed.')
    } finally {
      setSubmittingMode('')
    }
  }

  if (loading) {
    return <LoadingState message="Loading stock forms..." />
  }

  if (inventory.length === 0) {
    return (
      <EmptyState
        title="No active variants available"
        description="Create a product first before recording stock movements."
      />
    )
  }

  const activeTab = !isOwner && mobileTab === 'adjust' ? 'in' : mobileTab
  const inPackagings = packagingByVariant.get(String(inForm.variant_id)) || []
  const outPackagings = packagingByVariant.get(String(outForm.variant_id)) || []
  const adjSelected = inventoryByVariant.get(String(adjForm.variant_id))

  return (
    <>
      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessAlert message={success} onDismiss={() => setSuccess('')} />

      <div className="segmented" role="tablist" aria-label="Movement type">
        {[
          ['in', 'Stock In'],
          ['out', 'Stock Out'],
          ...(isOwner ? [['adjust', 'Adjust']] : []),
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={activeTab === key}
            className={activeTab === key ? 'active' : ''}
            onClick={() => setMobileTab(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="three-col-grid">
        {/* Stock In */}
        <section className={`card stock-card ${activeTab === 'in' ? 'is-active' : ''}`}>
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ArrowDownLeft size={18} color="var(--success)" />
              <div>
                <h2 className="card-title">Stock In</h2>
                <p className="card-subtitle">Receive new material stock</p>
              </div>
            </div>
            <StatusBadge variant="success">IN</StatusBadge>
          </div>
          <form onSubmit={handleStockIn} className="card-body form-grid">
            <div className="form-group full">
              <label className="form-label" htmlFor="in-variant">
                Product / Variant *
              </label>
              <select
                id="in-variant"
                required
                className="form-control"
                value={inForm.variant_id}
                onChange={(e) =>
                  setInForm({
                    ...inForm,
                    variant_id: e.target.value,
                    packaging_id: '',
                  })
                }
              >
                {renderVariantOptions()}
              </select>
            </div>

            <div className="form-group full">
              <label className="form-label" htmlFor="in-qty">
                Quantity *
              </label>
              <input
                id="in-qty"
                type="number"
                step="0.001"
                min="0.001"
                required
                className="form-control"
                value={inForm.quantity}
                onChange={(e) =>
                  setInForm({ ...inForm, quantity: e.target.value })
                }
                placeholder="e.g. 25.5"
              />
            </div>

            {inPackagings.length > 0 ? (
              <div className="form-group full">
                <label className="form-label" htmlFor="in-pkg">
                  Packaging (optional)
                </label>
                <select
                  id="in-pkg"
                  className="form-control"
                  value={inForm.packaging_id}
                  onChange={(e) =>
                    setInForm({ ...inForm, packaging_id: e.target.value })
                  }
                >
                  <option value="">Base unit (1x)</option>
                  {inPackagings.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.package_name} ({formatQty(pkg.quantity_in_base_unit)}x)
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="form-group full">
              <label className="form-label" htmlFor="in-supplier">
                Supplier (optional)
              </label>
              <select
                id="in-supplier"
                className="form-control"
                value={inForm.supplier_id}
                onChange={(e) =>
                  setInForm({ ...inForm, supplier_id: e.target.value })
                }
              >
                <option value="">Use product default supplier</option>
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group full">
              <label className="form-label" htmlFor="in-notes">
                Notes
              </label>
              <input
                id="in-notes"
                className="form-control"
                value={inForm.notes}
                onChange={(e) =>
                  setInForm({ ...inForm, notes: e.target.value })
                }
                placeholder="Invoice # or batch note"
              />
            </div>

            <div className="form-group full form-actions">
              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={Boolean(submittingMode)}
              >
                {submittingMode === 'in' ? 'Recording...' : 'Record Stock In'}
              </button>
            </div>
          </form>
        </section>

        {/* Stock Out */}
        <section className={`card stock-card ${activeTab === 'out' ? 'is-active' : ''}`}>
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <ArrowUpRight size={18} color="var(--danger)" />
              <div>
                <h2 className="card-title">Stock Out</h2>
                <p className="card-subtitle">Issue or sell stock</p>
              </div>
            </div>
            <StatusBadge variant="danger">OUT</StatusBadge>
          </div>
          <form onSubmit={handleStockOut} className="card-body form-grid">
            <div className="form-group full">
              <label className="form-label" htmlFor="out-variant">
                Product / Variant *
              </label>
              <select
                id="out-variant"
                required
                className="form-control"
                value={outForm.variant_id}
                onChange={(e) =>
                  setOutForm({
                    ...outForm,
                    variant_id: e.target.value,
                    packaging_id: '',
                  })
                }
              >
                {renderVariantOptions()}
              </select>
            </div>

            <div className="form-group full">
              <label className="form-label" htmlFor="out-qty">
                Quantity *
              </label>
              <input
                id="out-qty"
                type="number"
                step="0.001"
                min="0.001"
                required
                className="form-control"
                value={outForm.quantity}
                onChange={(e) =>
                  setOutForm({ ...outForm, quantity: e.target.value })
                }
                placeholder="e.g. 4.25"
              />
            </div>

            {outPackagings.length > 0 ? (
              <div className="form-group full">
                <label className="form-label" htmlFor="out-pkg">
                  Packaging (optional)
                </label>
                <select
                  id="out-pkg"
                  className="form-control"
                  value={outForm.packaging_id}
                  onChange={(e) =>
                    setOutForm({ ...outForm, packaging_id: e.target.value })
                  }
                >
                  <option value="">Base unit (1x)</option>
                  {outPackagings.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.package_name} ({formatQty(pkg.quantity_in_base_unit)}x)
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="form-group full">
              <label className="form-label" htmlFor="out-notes">
                Notes
              </label>
              <input
                id="out-notes"
                className="form-control"
                value={outForm.notes}
                onChange={(e) =>
                  setOutForm({ ...outForm, notes: e.target.value })
                }
                placeholder="Order #, tailor job, or customer"
              />
            </div>

            <div className="form-group full form-actions">
              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={Boolean(submittingMode)}
              >
                {submittingMode === 'out' ? 'Issuing...' : 'Record Stock Out'}
              </button>
            </div>
          </form>
        </section>

        {/* Stock Adjustment (owner only) */}
        {isOwner ? (
          <section className={`card stock-card ${activeTab === 'adjust' ? 'is-active' : ''}`}>
            <div className="card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sliders size={18} color="var(--info)" />
                <div>
                  <h2 className="card-title">Stock Adjustment</h2>
                  <p className="card-subtitle">Set exact physical count</p>
                </div>
              </div>
              <StatusBadge variant="info">ADJUSTMENT</StatusBadge>
            </div>
            <form onSubmit={handleAdjust} className="card-body form-grid">
              <div className="form-group full">
                <label className="form-label" htmlFor="adj-variant">
                  Product / Variant *
                </label>
                <select
                  id="adj-variant"
                  required
                  className="form-control"
                  value={adjForm.variant_id}
                  onChange={(e) =>
                    setAdjForm({ ...adjForm, variant_id: e.target.value })
                  }
                >
                  {renderVariantOptions()}
                </select>
                {adjSelected ? (
                  <span className="muted" style={{ fontSize: 12 }}>
                    Current: {formatQty(adjSelected.quantity_on_hand)}{' '}
                    {adjSelected.unit_abbreviation || ''} · Min:{' '}
                    {formatQty(adjSelected.min_stock_level)}
                  </span>
              ) : null}
            </div>

            <div className="form-group full">
              <label className="form-label" htmlFor="adj-qty">
                New Physical Quantity *
              </label>
              <input
                id="adj-qty"
                type="number"
                step="0.001"
                min="0"
                required
                className="form-control"
                value={adjForm.new_quantity}
                onChange={(e) =>
                  setAdjForm({ ...adjForm, new_quantity: e.target.value })
                }
                placeholder="Target stock count (>= 0)"
              />
            </div>

            <div className="form-group full">
              <label className="form-label" htmlFor="adj-min">
                New Min Threshold (optional)
              </label>
              <input
                id="adj-min"
                type="number"
                step="0.001"
                min="0"
                className="form-control"
                value={adjForm.min_stock_level}
                onChange={(e) =>
                  setAdjForm({ ...adjForm, min_stock_level: e.target.value })
                }
                placeholder="Leave blank to keep current"
              />
            </div>

            <div className="form-group full">
              <label className="form-label" htmlFor="adj-notes">
                Notes
              </label>
              <input
                id="adj-notes"
                className="form-control"
                value={adjForm.notes}
                onChange={(e) =>
                  setAdjForm({ ...adjForm, notes: e.target.value })
                }
                placeholder="Cycle count or damage correction"
              />
            </div>

            <div className="form-group full form-actions">
              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={Boolean(submittingMode)}
              >
                {submittingMode === 'adjust'
                  ? 'Applying...'
                  : 'Apply Adjustment'}
              </button>
            </div>
          </form>
        </section>
        ) : null}
      </div>
    </>
  )
}
