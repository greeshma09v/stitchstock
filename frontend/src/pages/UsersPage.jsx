import { useCallback, useEffect, useState } from 'react'
import { Edit2, UserPlus } from 'lucide-react'
import { stitchstockApi } from '../api/stitchstockApi'
import { useAuth } from '../auth/AuthContext'
import {
  EmptyState,
  ErrorAlert,
  LoadingState,
  Modal,
  StatusBadge,
  SuccessAlert,
  formatDateTime,
} from '../components/UiComponents'

const EMPTY_FORM = {
  username: '',
  full_name: '',
  role: 'staff',
  is_active: true,
  password: '',
}

export default function UsersPage() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [formOpen, setFormOpen] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [submitting, setSubmitting] = useState(false)

  const loadUsers = useCallback(async () => {
    setError('')
    try {
      setUsers(await stitchstockApi.getUsers())
    } catch (err) {
      setError(err.message || 'Failed to load users.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadUsers()
  }, [loadUsers])

  const openCreate = () => {
    setEditingUser(null)
    setForm(EMPTY_FORM)
    setFormOpen(true)
  }

  const openEdit = (u) => {
    setEditingUser(u)
    setForm({
      username: u.username,
      full_name: u.full_name || '',
      role: u.role,
      is_active: u.is_active,
      password: '',
    })
    setFormOpen(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    setSuccess('')
    try {
      if (editingUser) {
        const payload = {
          full_name: form.full_name || null,
          role: form.role,
          is_active: form.is_active,
        }
        if (form.password) payload.password = form.password
        await stitchstockApi.updateUser(editingUser.id, payload)
        setSuccess(`Updated "${editingUser.username}".`)
      } else {
        const created = await stitchstockApi.createUser({
          username: form.username,
          full_name: form.full_name || null,
          role: form.role,
          password: form.password,
        })
        setSuccess(`Added "${created.username}". Share the password with them privately.`)
      }
      setFormOpen(false)
      await loadUsers()
    } catch (err) {
      setError(err.message || 'Failed to save user.')
    } finally {
      setSubmitting(false)
    }
  }

  const isSelf = editingUser && editingUser.id === currentUser?.id

  return (
    <>
      <ErrorAlert message={error} onDismiss={() => setError('')} />
      <SuccessAlert message={success} onDismiss={() => setSuccess('')} />

      <div className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Team Members</h2>
            <p className="card-subtitle">
              Owners can manage everything. Staff can view stock and record stock in / out.
            </p>
          </div>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <UserPlus size={16} />
            <span>Add User</span>
          </button>
        </div>

        {loading ? (
          <LoadingState message="Loading users..." />
        ) : users.length === 0 ? (
          <EmptyState title="No users yet" />
        ) : (
          <div className="table-wrap">
            <table className="responsive-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Added</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="cell-primary" data-label="User">
                      <strong>{u.full_name || u.username}</strong>
                      <div className="cell-sub mono">@{u.username}</div>
                    </td>
                    <td data-label="Role">
                      <StatusBadge variant={u.role === 'owner' ? 'info' : 'neutral'}>
                        {u.role === 'owner' ? 'Owner' : 'Staff'}
                      </StatusBadge>
                    </td>
                    <td data-label="Status">
                      <StatusBadge variant={u.is_active ? 'success' : 'neutral'}>
                        {u.is_active ? 'Active' : 'Disabled'}
                      </StatusBadge>
                    </td>
                    <td data-label="Added">{formatDateTime(u.created_at)}</td>
                    <td className="cell-actions" data-label="Actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => openEdit(u)}
                      >
                        <Edit2 size={13} />
                        <span>Edit</span>
                      </button>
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
        title={editingUser ? `Edit ${editingUser.username}` : 'Add User'}
        onClose={() => !submitting && setFormOpen(false)}
      >
        <form onSubmit={handleSubmit} className="form-grid">
          {!editingUser ? (
            <div className="form-group">
              <label className="form-label" htmlFor="user-username">
                Username *
              </label>
              <input
                id="user-username"
                className="form-control"
                required
                autoCapitalize="none"
                autoCorrect="off"
                minLength={3}
                maxLength={50}
                pattern="[A-Za-z0-9_.\-]+"
                title="Letters, numbers, '.', '_' or '-'"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
              />
            </div>
          ) : null}

          <div className="form-group">
            <label className="form-label" htmlFor="user-name">
              Full Name
            </label>
            <input
              id="user-name"
              className="form-control"
              maxLength={150}
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="user-role">
              Role *
            </label>
            <select
              id="user-role"
              className="form-control"
              value={form.role}
              disabled={isSelf}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="staff">Staff</option>
              <option value="owner">Owner</option>
            </select>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="user-password">
              {editingUser ? 'New Password (leave blank to keep)' : 'Password *'}
            </label>
            <input
              id="user-password"
              type="password"
              className="form-control"
              autoComplete="new-password"
              required={!editingUser}
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>

          {editingUser && !isSelf ? (
            <div className="form-group full">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                />
                <span>Account active (untick to block sign-in)</span>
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
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : editingUser ? 'Save Changes' : 'Add User'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  )
}
