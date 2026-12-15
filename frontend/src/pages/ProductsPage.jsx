import { useCallback, useEffect, useRef, useState } from 'react'
import { Edit2, Eye, FolderPlus, Plus, Search, Trash2 } from 'lucide-react'
import { stitchstockApi } from '../api/stitchstockApi'
import { useAuth } from '../auth/AuthContext'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
  StatusBadge,
  SuccessAlert,
  formatDateTime,
  formatQty,
  formatVariantLabel,
} from '../components/UiComponents'

const EMPTY_FORM = {
  name: '',
  sku: '',
  category_id: '',
  base_unit_id: '',
  supplier_id: '',
  description: '',
  initial_stock: '0',
  min_stock_level: '0',
  is_active: true,
}

export default function ProductsPage({ refreshSignal, onDataChanged }) {
  const { isOwner } = useAuth()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [units, setUnits] = useState([])
  const [suppliers, setSuppliers] = useState([])

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const requestSeq = useRef(0)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)

  const [detailProduct, setDetailProduct] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [categoryForm, setCategoryForm] = useState({ name: '', description: '' })
  const [savingCategory, setSavingCategory] = useState(false)

  const loadData = useCallback(async () => {
    const seq = ++requestSeq.current
    setError('')
    try {
      const [prodData, catData, unitData, supData] = await Promise.all([
        stitchstockApi.getProducts({
          search: debouncedSearch.trim() || undefined,
          categoryId: categoryFilter || undefined,
        }),
        stitchstockApi.getCategories(false),
        stitchstockApi.getUnits(false),
        stitchstockApi.getSuppliers({ activeOnly: false }),
      ])
      if (seq !== requestSeq.current) return // a newer search already replied
      setProducts(prodData)
      setCategories(catData)
      setUnits(unitData)
      setSuppliers(supData)
    } catch (err) {
      if (seq !== requestSeq.current) return
      setError(err.message || 'Failed to load products.')
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [debouncedSearch, categoryFilter])

  useEffect(() => {
    loadData()
  }, [loadData, refreshSignal])

  const openCreateModal = () => {
    setEditingProduct(null)
    setForm({
      ...EMPTY_FORM,
      category_id: categories[0]?.id ? String(categories[0].id) : '',
      base_unit_id: units[0]?.id ? String(units[0].id) : '',
    })
    setFormOpen(true)
  }

  const openEditModal = (product) => {
    setEditingProduct(product)
    setForm({
      name: product.name || '',
      sku: product.sku || '',
      category_id: String(product.category_id || ''),
      base_unit_id: String(product.base_unit_id || ''),
      supplier_id: product.supplier_id ? String(product.supplier_id) : '',
      description: product.description || '',
      initial_stock: '0',
      min_stock_level: '0',
      is_active: product.is_active,
    })
    setFormOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    setError('')
    setSuccess('')
    setSubmitting(true)

    try {
      if (editingProduct) {
        await stitchstockApi.updateProduct(editingProduct.id, {
          name: form.name,
          sku: form.sku || null,
          category_id: Number(form.category_id),
          base_unit_id: Number(form.base_unit_id),
          supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
          description: form.description || null,
          is_active: form.is_active,
        })
        setSuccess(`Updated product "${form.name}".`)
      } else {
        await stitchstockApi.createProduct({
          name: form.name,
          sku: form.sku || null,
          category_id: Number(form.category_id),
          base_unit_id: Number(form.base_unit_id),
          supplier_id: form.supplier_id ? Number(form.supplier_id) : null,
          description: form.description || null,
          initial_stock: Number(form.initial_stock || 0),
          min_stock_level: Number(form.min_stock_level || 0),
        })
        setSuccess(`Created product "${form.name}".`)
      }
      setFormOpen(false)
      await loadData()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Failed to save product.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return
    setDeleting(true)
    setError('')
    setSuccess('')
    try {
      const res = await stitchstockApi.deleteProduct(deleteTarget.id)
      setSuccess(res?.message || `Removed product "${deleteTarget.name}".`)
      setDeleteTarget(null)
      await loadData()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Failed to delete product.')
    } finally {
      setDeleting(false)
    }
  }

  const handleCreateCategory = async (e) => {
    e.preventDefault()
    if (savingCategory) return
    setSavingCategory(true)
    setError('')
    setSuccess('')
    try {
      const created = await stitchstockApi.createCategory({
        name: categoryForm.name,
        description: categoryForm.description || null,
        is_active: true,
      })
      setSuccess(`Added category "${created.name}".`)
      setCategoryForm({ name: '', description: '' })
      setCategoryModalOpen(false)
      await loadData()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Failed to create category.')
    } finally {
      setSavingCategory(false)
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
                  placeholder="Search by product name, SKU, or color..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              <select
                className="form-control"
                style={{ width: 'auto', minWidth: 180 }}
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
            </div>

            {isOwner ? (
              <div className="row-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setCategoryModalOpen(true)}
                >
                  <FolderPlus size={16} />
                  <span>Add Category</span>
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={openCreateModal}
                >
                  <Plus size={16} />
                  <span>Add Product</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {loading ? (
          <LoadingState message="Loading products..." />
        ) : products.length === 0 ? (
          <EmptyState
            title="No products found"
            description="Create a product using the button above or via Claude MCP."
          />
        ) : (
          <div className="table-wrap">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th>Category</th>
                  <th>Unit</th>
                  <th>Supplier</th>
                  <th>Variants</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td className="cell-primary" data-label="Product">
                      <strong>{product.name}</strong>
                      {product.description ? (
                        <div className="cell-sub">
                          {product.description}
                        </div>
                      ) : null}
                    </td>
                    <td className="mono" data-label="SKU">{product.sku || '—'}</td>
                    <td data-label="Category">{product.category?.name || '—'}</td>
                    <td data-label="Unit">
                      {product.base_unit
                        ? `${product.base_unit.name} (${product.base_unit.abbreviation})`
                        : '—'}
                    </td>
                    <td data-label="Supplier">{product.supplier?.name || '—'}</td>
                    <td data-label="Variants">{product.variants?.length || 0}</td>
                    <td data-label="Status">
                      <StatusBadge
                        variant={product.is_active ? 'success' : 'neutral'}
                      >
                        {product.is_active ? 'Active' : 'Inactive'}
                      </StatusBadge>
                    </td>
                    <td className="cell-actions" data-label="Actions">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setDetailProduct(product)}
                        >
                          <Eye size={13} />
                          <span>Details</span>
                        </button>
                        {isOwner ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openEditModal(product)}
                            >
                              <Edit2 size={13} />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger-outline btn-sm"
                              onClick={() => setDeleteTarget(product)}
                            >
                              <Trash2 size={13} />
                              <span>Delete</span>
                            </button>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={formOpen}
        title={editingProduct ? 'Edit Product' : 'Add New Product'}
        onClose={() => !submitting && setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="form-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="prod-name">
              Product Name *
            </label>
            <input
              id="prod-name"
              required
              className="form-control"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Cotton Poplin 44-inch"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="prod-sku">
              SKU
            </label>
            <input
              id="prod-sku"
              className="form-control"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              placeholder="e.g. FAB-POP-001"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="prod-cat">
              Category *
            </label>
            <select
              id="prod-cat"
              required
              className="form-control"
              value={form.category_id}
              onChange={(e) =>
                setForm({ ...form, category_id: e.target.value })
              }
            >
              <option value="" disabled>
                Select category
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="prod-unit">
              Base Unit *
            </label>
            <select
              id="prod-unit"
              required
              className="form-control"
              value={form.base_unit_id}
              onChange={(e) =>
                setForm({ ...form, base_unit_id: e.target.value })
              }
            >
              <option value="" disabled>
                Select unit
              </option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.abbreviation})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group full">
            <label className="form-label" htmlFor="prod-supplier">
              Primary Supplier
            </label>
            <select
              id="prod-supplier"
              className="form-control"
              value={form.supplier_id}
              onChange={(e) =>
                setForm({ ...form, supplier_id: e.target.value })
              }
            >
              <option value="">None assigned</option>
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name}
                </option>
              ))}
            </select>
          </div>

          {!editingProduct ? (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="prod-init-stock">
                  Initial Stock
                </label>
                <input
                  id="prod-init-stock"
                  type="number"
                  step="0.001"
                  min="0"
                  className="form-control"
                  value={form.initial_stock}
                  onChange={(e) =>
                    setForm({ ...form, initial_stock: e.target.value })
                  }
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="prod-min-stock">
                  Minimum Stock Threshold
                </label>
                <input
                  id="prod-min-stock"
                  type="number"
                  step="0.001"
                  min="0"
                  className="form-control"
                  value={form.min_stock_level}
                  onChange={(e) =>
                    setForm({ ...form, min_stock_level: e.target.value })
                  }
                />
              </div>
            </>
          ) : (
            <div className="form-group full">
              <label
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontWeight: 600,
                }}
              >
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) =>
                    setForm({ ...form, is_active: e.target.checked })
                  }
                />
                <span>Product is active</span>
              </label>
            </div>
          )}

          <div className="form-group full">
            <label className="form-label" htmlFor="prod-desc">
              Description
            </label>
            <textarea
              id="prod-desc"
              rows={3}
              className="form-control"
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
              placeholder="Optional fabric weight, material composition, or notes"
            />
          </div>

          <div className="form-group full form-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setFormOpen(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? 'Saving...'
                : editingProduct
                  ? 'Save Changes'
                  : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(detailProduct)}
        title={detailProduct ? detailProduct.name : 'Product Details'}
        onClose={() => setDetailProduct(null)}
      >
        {detailProduct ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div className="detail-list">
              <div>
                <div className="detail-item-label">SKU</div>
                <div className="detail-item-value mono">
                  {detailProduct.sku || '—'}
                </div>
              </div>
              <div>
                <div className="detail-item-label">Category</div>
                <div className="detail-item-value">
                  {detailProduct.category?.name || '—'}
                </div>
              </div>
              <div>
                <div className="detail-item-label">Base Unit</div>
                <div className="detail-item-value">
                  {detailProduct.base_unit
                    ? `${detailProduct.base_unit.name} (${detailProduct.base_unit.abbreviation})`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="detail-item-label">Supplier</div>
                <div className="detail-item-value">
                  {detailProduct.supplier?.name || 'None assigned'}
                </div>
              </div>
              <div>
                <div className="detail-item-label">Created</div>
                <div className="detail-item-value">
                  {formatDateTime(detailProduct.created_at)}
                </div>
              </div>
              <div>
                <div className="detail-item-label">Status</div>
                <div className="detail-item-value">
                  <StatusBadge
                    variant={detailProduct.is_active ? 'success' : 'neutral'}
                  >
                    {detailProduct.is_active ? 'Active' : 'Inactive'}
                  </StatusBadge>
                </div>
              </div>
            </div>

            {detailProduct.description ? (
              <div>
                <div className="detail-item-label">Description</div>
                <div className="detail-item-value">
                  {detailProduct.description}
                </div>
              </div>
            ) : null}

            <div>
              <div className="detail-item-label" style={{ marginBottom: 8 }}>
                Variants &amp; Stock
              </div>
              {detailProduct.variants?.length ? (
                <div className="table-wrap">
                  <table className="responsive-table">
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Variant</th>
                        <th>SKU</th>
                        <th>On Hand</th>
                        <th>Min Stock</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailProduct.variants.map((variant) => (
                        <tr key={variant.id}>
                          <td className="mono cell-primary" data-label="ID">#{variant.id}</td>
                          <td data-label="Variant">{formatVariantLabel(variant)}</td>
                          <td className="mono" data-label="SKU">{variant.sku || '—'}</td>
                          <td className="mono" data-label="On Hand">
                            {formatQty(variant.inventory?.quantity_on_hand)}{' '}
                            {detailProduct.base_unit?.abbreviation || ''}
                          </td>
                          <td className="mono" data-label="Min Stock">
                            {formatQty(variant.inventory?.min_stock_level)}{' '}
                            {detailProduct.base_unit?.abbreviation || ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="muted">No variants recorded.</p>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        title="Delete or Deactivate Product"
        onClose={() => !deleting && setDeleteTarget(null)}
      >
        {deleteTarget ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ margin: 0 }}>
              Are you sure you want to remove{' '}
              <strong>{deleteTarget.name}</strong>?
            </p>
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>
              If this product has existing stock or transaction history, it will
              be safely deactivated instead of permanently deleted.
            </p>
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger-outline"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Processing...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={categoryModalOpen}
        title="Add Product Category"
        onClose={() => !savingCategory && setCategoryModalOpen(false)}
      >
        <form onSubmit={handleCreateCategory} className="form-grid">
          <div className="form-group full">
            <label className="form-label" htmlFor="cat-name">
              Category Name *
            </label>
            <input
              id="cat-name"
              required
              className="form-control"
              value={categoryForm.name}
              onChange={(e) =>
                setCategoryForm({ ...categoryForm, name: e.target.value })
              }
              placeholder="e.g. Organza & Net"
            />
          </div>
          <div className="form-group full">
            <label className="form-label" htmlFor="cat-desc">
              Description
            </label>
            <input
              id="cat-desc"
              className="form-control"
              value={categoryForm.description}
              onChange={(e) =>
                setCategoryForm({
                  ...categoryForm,
                  description: e.target.value,
                })
              }
              placeholder="Optional category notes"
            />
          </div>
          <div className="form-group full form-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setCategoryModalOpen(false)}
              disabled={savingCategory}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={savingCategory}
            >
              {savingCategory ? 'Saving...' : 'Create Category'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  )
}
