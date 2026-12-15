import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  PackageOpen,
  X,
} from 'lucide-react'

export function StatCard({ label, value, icon: Icon, tone = 'primary', hint, to }) {
  const iconClass = tone === 'primary' ? 'stat-icon' : `stat-icon ${tone}`
  const content = (
    <>
      <div>
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint ? <div className="stat-hint">{hint}</div> : null}
      </div>
      {Icon ? (
        <div className={iconClass}>
          <Icon size={19} />
        </div>
      ) : null}
    </>
  )
  return to ? (
    <Link to={to} className="stat-card">
      {content}
    </Link>
  ) : (
    <div className="stat-card">{content}</div>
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
      <div className="state-icon">
        <PackageOpen size={24} strokeWidth={1.7} />
      </div>
      <strong style={{ color: 'var(--text-primary)' }}>{title}</strong>
      {description ? <span>{description}</span> : null}
    </div>
  )
}

function getToastRoot() {
  let root = document.getElementById('toast-root')
  if (!root) {
    root = document.createElement('div')
    root.id = 'toast-root'
    root.className = 'toast-stack'
    document.body.appendChild(root)
  }
  return root
}

function useLatest(value) {
  const ref = useRef(value)
  useEffect(() => {
    ref.current = value
  })
  return ref
}

function Alert({ kind, icon: Icon, message, onDismiss, inline, autoHideMs }) {
  const dismissRef = useLatest(onDismiss)
  const canDismiss = Boolean(onDismiss)

  useEffect(() => {
    if (!message || inline || !canDismiss || !autoHideMs) return undefined
    const timer = setTimeout(() => dismissRef.current?.(), autoHideMs)
    return () => clearTimeout(timer)
  }, [message, inline, canDismiss, autoHideMs, dismissRef])

  if (!message) return null

  const body = (
    <div
      className={`alert alert-${kind}${inline ? '' : ' toast'}`}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      <div className="alert-body">
        <Icon size={17} />
        <span>{message}</span>
      </div>
      {onDismiss ? (
        <button
          type="button"
          className="alert-close"
          onClick={onDismiss}
          aria-label="Dismiss"
        >
          <X size={15} />
        </button>
      ) : null}
    </div>
  )

  // Toasts float above everything (including open dialogs) so they are always seen.
  return inline ? body : createPortal(body, getToastRoot())
}

export function ErrorAlert({ message, onDismiss, inline = false }) {
  return (
    <Alert
      kind="error"
      icon={AlertCircle}
      message={message}
      onDismiss={onDismiss}
      inline={inline}
      autoHideMs={9000}
    />
  )
}

export function SuccessAlert({ message, onDismiss, inline = false }) {
  return (
    <Alert
      kind="success"
      icon={CheckCircle2}
      message={message}
      onDismiss={onDismiss}
      inline={inline}
      autoHideMs={4500}
    />
  )
}

export function Modal({ open, title, onClose, children }) {
  const closeRef = useLatest(onClose)

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current()
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [open, closeRef])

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
            className="btn btn-sm btn-ghost btn-icon"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={17} />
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
