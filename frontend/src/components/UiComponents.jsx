import {
  AlertCircle,
  CheckCircle2,
  PackageOpen,
  X,
} from 'lucide-react'

export function StatCard({ label, value, icon: Icon, tone = 'primary', hint }) {
  const iconClass =
    tone === 'warning'
      ? 'stat-icon warning'
      : tone === 'danger'
        ? 'stat-icon danger'
        : 'stat-icon'

  return (
    <div className="stat-card">
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint ? <div className="card-subtitle">{hint}</div> : null}
      </div>
      {Icon ? (
        <div className={iconClass}>
          <Icon size={20} />
        </div>
      ) : null}
    </div>
  )
}

export function StatusBadge({ variant = 'neutral', children }) {
  return <span className={`badge badge-${variant}`}>{children}</span>
}

export function LoadingState({ message = 'Loading data...' }) {
  return (
    <div className="state-box">
      <div className="spinner" aria-hidden="true" />
      <span>{message}</span>
    </div>
  )
}

export function EmptyState({ title = 'No records found', description }) {
  return (
    <div className="state-box">
      <PackageOpen size={28} strokeWidth={1.6} />
      <strong style={{ color: 'var(--text-primary)' }}>{title}</strong>
      {description ? <span>{description}</span> : null}
    </div>
  )
}

export function ErrorAlert({ message, onDismiss }) {
  if (!message) return null
  return (
    <div className="alert alert-error" role="alert">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <AlertCircle size={17} />
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          className="btn btn-sm btn-secondary"
          onClick={onDismiss}
          aria-label="Dismiss error"
        >
          <X size={14} />
        </button>
      ) : null}
    </div>
  )
}

export function SuccessAlert({ message, onDismiss }) {
  if (!message) return null
  return (
    <div className="alert alert-success" role="status">
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <CheckCircle2 size={17} />
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          className="btn btn-sm btn-secondary"
          onClick={onDismiss}
          aria-label="Dismiss notice"
        >
          <X size={14} />
        </button>
      ) : null}
    </div>
  )
}

export function Modal({ open, title, onClose, children }) {
  if (!open) return null
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h3 className="card-title">{title}</h3>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function formatQty(value) {
  if (value === null || value === undefined) return '0'
  const num = Number(value)
  if (Number.isNaN(num)) return String(value)
  return num.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  })
}

export function formatDateTime(isoString) {
  if (!isoString) return '—'
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return isoString
  return date.toLocaleString()
}

export function formatVariantLabel(item) {
  const parts = [item.color, item.width, item.size].filter(Boolean)
  if (parts.length > 0) return parts.join(' / ')
  return item.variant_sku || item.sku || `Variant #${item.variant_id || item.id}`
}
