import { useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { ErrorAlert, Modal } from './UiComponents'

export default function ChangePasswordModal({ open, onClose, onChanged }) {
  const { changePassword } = useAuth()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const reset = () => {
    setCurrent('')
    setNext('')
    setConfirm('')
    setError('')
  }

  const close = () => {
    if (submitting) return
    reset()
    onClose()
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (submitting) return
    if (next !== confirm) {
      setError('New passwords do not match.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      await changePassword(current, next)
      reset()
      onChanged?.()
      onClose()
    } catch (err) {
      setError(err.message || 'Could not change password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal open={open} title="Change Password" onClose={close}>
      <form onSubmit={handleSubmit} className="form-grid">
        {error ? (
          <div className="form-group full">
            <ErrorAlert message={error} inline />
          </div>
        ) : null}
        <div className="form-group full">
          <label className="form-label" htmlFor="pw-current">
            Current Password
          </label>
          <input
            id="pw-current"
            type="password"
            className="form-control"
            autoComplete="current-password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="pw-new">
            New Password
          </label>
          <input
            id="pw-new"
            type="password"
            className="form-control"
            autoComplete="new-password"
            minLength={8}
            required
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="pw-confirm">
            Confirm New Password
          </label>
          <input
            id="pw-confirm"
            type="password"
            className="form-control"
            autoComplete="new-password"
            minLength={8}
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <div className="form-group full form-actions">
          <button type="button" className="btn btn-secondary" onClick={close} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving...' : 'Change Password'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
