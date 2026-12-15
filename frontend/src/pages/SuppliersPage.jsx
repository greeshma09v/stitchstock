import { useCallback, useEffect, useRef, useState } from 'react'
import { Edit2, Eye, Plus, Power, Search } from 'lucide-react'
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
} from '../components/UiComponents'

const EMPTY_SUPPLIER = {
  name: '',
  phone: '',
  email: '',
  address: '',
  gst_number: '',
  is_active: true,
}

export default function SuppliersPage({ refreshSignal, onDataChanged }) {
  const { isOwner } = useAuth()
  const [suppliers, setSuppliers] = useState([])
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const requestSeq = useRef(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState(null)
  const [form, setForm] = useState(EMPTY_SUPPLIER)
  const [submitting, setSubmitting] = useState(false)
  const [detailSupplier, setDetailSupplier] = useState(null)

  const loadSuppliers = useCallback(async () => {
    const seq = ++requestSeq.current
    setError('')
    try {
      const data = await stitchstockApi.getSuppliers({
        search: debouncedSearch.trim() || undefined,
        activeOnly: false,
      })
      if (seq !== requestSeq.current) return // a newer search already replied
      setSuppliers(data)
    } catch (err) {
      if (seq !== requestSeq.current) return
      setError(err.message || 'Failed to load suppliers.')
    } finally {
      if (seq === requestSeq.current) setLoading(false)
    }
  }, [debouncedSearch])

  useEffect(() => {
    loadSuppliers()
  }, [loadSuppliers, refreshSignal])

  const openCreateModal = () => {
    setEditingSupplier(null)
    setForm(EMPTY_SUPPLIER)
    setFormOpen(true)
  }

  const openEditModal = (supplier) => {
    setEditingSupplier(supplier)
    setForm({
      name: supplier.name || '',
      phone: supplier.phone || '',
      email: supplier.email || '',
      address: supplier.address || '',
      gst_number: supplier.gst_number || '',
      is_active: supplier.is_active,
    })
    setFormOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    setSuccess('')

    const payload = {
      name: form.name,
      phone: form.phone || null,
      email: form.email || null,
      address: form.address || null,
      gst_number: form.gst_number || null,
      is_active: form.is_active,
    }

    try {
      if (editingSupplier) {
        await stitchstockApi.updateSupplier(editingSupplier.id, payload)
        setSuccess(`Updated supplier "${form.name}".`)
      } else {
        await stitchstockApi.createSupplier(payload)
        setSuccess(`Added supplier "${form.name}".`)
      }
      setFormOpen(false)
      await loadSuppliers()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Failed to save supplier.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeactivateOrDelete = async (supplier) => {
    setError('')
    setSuccess('')
    try {
      const res = await stitchstockApi.deleteSupplier(supplier.id)
      setSuccess(res?.message || `Updated supplier "${supplier.name}".`)
      await loadSuppliers()
      onDataChanged?.()
    } catch (err) {
      setError(err.message || 'Failed to update supplier status.')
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
                  placeholder="Search supplier name, phone, email, or GST..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>

            {isOwner ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={openCreateModal}
              >
                <Plus size={16} />
                <span>Add Supplier</span>
              </button>
            ) : null}
          </div>
        </div>

        {loading ? (
          <LoadingState message="Loading suppliers..." />
        ) : suppliers.length === 0 ? (
          <EmptyState
            title="No suppliers found"
            description="Add your first textile or material supplier."
          />
        ) : (
          <div className="table-wrap">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>GST Number</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {suppliers.map((sup) => (
                  <tr key={sup.id}>
                    <td className="cell-primary" data-label="Name">
                      <strong>{sup.name}</strong>
                    </td>
                    <td data-label="Phone">{sup.phone || '—'}</td>
                    <td data-label="Email">{sup.email || '—'}</td>
                    <td className="mono" data-label="GST Number">{sup.gst_number || '—'}</td>
                    <td data-label="Status">
                      <StatusBadge
                        variant={sup.is_active ? 'success' : 'neutral'}
                      >
                        {sup.is_active ? 'Active' : 'Inactive'}
                      </StatusBadge>
                    </td>
                    <td className="cell-actions" data-label="Actions">
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setDetailSupplier(sup)}
                        >
                          <Eye size={13} />
                          <span>Details</span>
                        </button>
                        {isOwner ? (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditModal(sup)}
                          >
                            <Edit2 size={13} />
                            <span>Edit</span>
                          </button>
                        ) : null}
                        {isOwner && sup.is_active ? (
                          <button
                            type="button"
                            className="btn btn-danger-outline btn-sm"
                            onClick={() => handleDeactivateOrDelete(sup)}
                          >
                            <Power size={13} />
                            <span>Deactivate</span>
                          </button>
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
        title={editingSupplier ? 'Edit Supplier' : 'Add New Supplier'}
        onClose={() => !submitting && setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="form-grid">
          <div className="form-group full">
            <label className="form-label" htmlFor="sup-name">
              Supplier Name *
            </label>
            <input
              id="sup-name"
              required
              className="form-control"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Surat Textile Mills"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="sup-phone">
              Phone
            </label>
            <input
              id="sup-phone"
              className="form-control"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="sup-email">
              Email
            </label>
            <input
              id="sup-email"
              type="email"
              className="form-control"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div className="form-group full">
            <label className="form-label" htmlFor="sup-gst">
              GST Number
            </label>
            <input
              id="sup-gst"
              className="form-control"
              value={form.gst_number}
              onChange={(e) =>
                setForm({ ...form, gst_number: e.target.value })
              }
            />
          </div>

          <div className="form-group full">
            <label className="form-label" htmlFor="sup-address">
              Address
            </label>
            <textarea
              id="sup-address"
              rows={2}
              className="form-control"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </div>

          {editingSupplier ? (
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
                <span>Supplier is active</span>
              </label>
            </div>
          ) : null}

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
                : editingSupplier
                  ? 'Save Changes'
                  : 'Add Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(detailSupplier)}
        title={detailSupplier ? detailSupplier.name : 'Supplier Details'}
        onClose={() => setDetailSupplier(null)}
      >
        {detailSupplier ? (
          <div className="detail-list">
            <div>
              <div className="detail-item-label">Phone</div>
              <div className="detail-item-value">
                {detailSupplier.phone || '—'}
              </div>
            </div>
            <div>
              <div className="detail-item-label">Email</div>
              <div className="detail-item-value">
                {detailSupplier.email || '—'}
              </div>
            </div>
            <div>
              <div className="detail-item-label">GST Number</div>
              <div className="detail-item-value mono">
                {detailSupplier.gst_number || '—'}
              </div>
            </div>
            <div>
              <div className="detail-item-label">Status</div>
              <div className="detail-item-value">
                <StatusBadge
                  variant={detailSupplier.is_active ? 'success' : 'neutral'}
                >
                  {detailSupplier.is_active ? 'Active' : 'Inactive'}
                </StatusBadge>
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div className="detail-item-label">Address</div>
              <div className="detail-item-value">
                {detailSupplier.address || '—'}
              </div>
            </div>
            <div>
              <div className="detail-item-label">Created</div>
              <div className="detail-item-value">
                {formatDateTime(detailSupplier.created_at)}
              </div>
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  )
}
