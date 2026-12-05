import { useEffect, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ApiError } from '../../services/api/types'
import { IconAlert, IconCheck, IconClose, IconCopy } from '../Icons'
import './ui.css'

export function Card({ title, sub, actions, children, flush, muted, className = '', as: As = 'section', mooTarget }: { title?: ReactNode; sub?: ReactNode; actions?: ReactNode; children: ReactNode; flush?: boolean; muted?: boolean; className?: string; as?: 'section' | 'div' | 'article'; mooTarget?: string }) {
  return (
    <As className={`card ${flush ? 'card--flush' : ''} ${muted ? 'card--muted' : ''} ${className}`} data-moo-target={mooTarget}>
      {(title || actions) && (
        <header className="card__head">
          <div>
            {title && <h2 className="card__title">{title}</h2>}
            {sub && <p className="card__sub">{sub}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </As>
  )
}

export type Tone = 'neutral' | 'blue' | 'green' | 'yellow' | 'red' | 'navy' | 'outline'

export function Badge({ tone = 'neutral', dot, children, title }: { tone?: Tone; dot?: boolean; children: ReactNode; title?: string }) {
  return (
    <span className={`badge badge--${tone}`} title={title}>
      {dot && <span className="badge__dot" aria-hidden="true" />}
      {children}
    </span>
  )
}

export function Skeleton({ h = 16, w = '100%', r }: { h?: number | string; w?: number | string; r?: number }) {
  return <span className="skeleton" style={{ height: h, width: w, borderRadius: r }} aria-hidden="true" />
}

export function LoadingBlock({ rows = 4, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="stack" role="status" aria-label={label} style={{ padding: 'var(--sp-5)' }}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} h={18} w={`${90 - i * 12}%`} />
      ))}
    </div>
  )
}

export function EmptyState({ title, body, action, icon }: { title: string; body?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="state">
      <span className="state__icon">{icon ?? <IconCheck width={22} height={22} />}</span>
      <p className="state__title">{title}</p>
      {body && <p className="state__body">{body}</p>}
      {action}
    </div>
  )
}

const ERROR_COPY: Record<string, { title: string; body: string }> = {
  config: { title: 'Backend not configured', body: 'Live mode needs the Milk Chain backend URL. No demo data is substituted in live mode.' },
  network: { title: 'Could not reach Milk Chain', body: 'Check your connection and try again.' },
  timeout: { title: 'Milk Chain is taking too long', body: 'The backend did not respond in time. Try again shortly.' },
  not_found: { title: 'Not found', body: 'No record matches this identifier.' },
  http: { title: 'The backend returned an error', body: 'The request could not be completed.' },
  contract: { title: 'Unexpected response', body: 'The backend response did not match the agreed API contract, so it was not displayed.' },
}

export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const e = error instanceof ApiError ? error : null
  const copy = ERROR_COPY[e?.kind ?? ''] ?? { title: 'Something went wrong', body: 'An unexpected error occurred.' }
  const offline = typeof navigator !== 'undefined' && !navigator.onLine
  return (
    <div className="state state--error" role="alert" style={compact ? { padding: 'var(--sp-5)' } : undefined}>
      <span className="state__icon">
        <IconAlert width={22} height={22} />
      </span>
      <p className="state__title">{offline ? 'You are offline' : copy.title}</p>
      <p className="state__body">{offline ? 'This needs a connection. It will work again when you are back online.' : e?.kind === 'http' || e?.kind === 'contract' ? e.message : copy.body}</p>
      {e?.endpoint && <p className="state__meta">{e.endpoint}</p>}
      {onRetry && (
        <button className="ibtn" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export type Column<T> = { key: string; header: ReactNode; render: (row: T) => ReactNode; className?: string }

export function DataTable<T>({ columns, rows, rowKey, onRowClick, caption, empty }: { columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string; onRowClick?: (r: T) => void; caption: string; empty?: ReactNode }) {
  if (!rows.length) return <>{empty ?? <EmptyState title="Nothing to show" body="No records match the current filters." />}</>
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={caption}>
      <table className="table">
        <caption className="visually-hidden">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.className}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className={onRowClick ? 'is-clickable' : undefined} onClick={onRowClick ? () => onRowClick(r) : undefined}>
              {columns.map((c) => (
                <td key={c.key} className={c.className}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Pager({ page, pageSize, total, onPage }: { page: number; pageSize: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  if (total <= pageSize) return null
  return (
    <nav className="pager" aria-label="Pagination">
      <span>
        {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)} of {total}
      </span>
      <span className="pager__btns">
        <button className="ibtn" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <button className="ibtn" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next
        </button>
      </span>
    </nav>
  )
}

function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  const props = {
    ref,
    onClose: () => open && onClose(),
    onClick: (e: React.MouseEvent) => e.target === ref.current && onClose(),
  }
  return props
}

type OverlayProps = { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; label?: string }

function OverlayInner({ title, children, footer, onClose }: Omit<OverlayProps, 'open'>) {
  return (
    <>
      <header className="overlay__head">
        <h2 className="overlay__title">{title}</h2>
        <button className="ibtn ibtn--icon" onClick={onClose} aria-label="Close">
          <IconClose width={18} height={18} />
        </button>
      </header>
      <div className="overlay__body">{children}</div>
      {footer && <footer className="overlay__foot">{footer}</footer>}
    </>
  )
}

export function Modal(p: OverlayProps) {
  const d = useDialog(p.open, p.onClose)
  return (
    <dialog className="modal" aria-label={p.label ?? (typeof p.title === 'string' ? p.title : undefined)} {...d}>
      {p.open && <OverlayInner {...p} />}
    </dialog>
  )
}

export function Drawer(p: OverlayProps) {
  const d = useDialog(p.open, p.onClose)
  return (
    <dialog className="drawer" aria-label={p.label ?? (typeof p.title === 'string' ? p.title : undefined)} {...d}>
      {p.open && <OverlayInner {...p} />}
    </dialog>
  )
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      className="ibtn ibtn--icon"
      aria-label={`${label}: ${value}`}
      title={label}
      onClick={async (e) => {
        e.stopPropagation()
        try {
          await navigator.clipboard.writeText(value)
          setDone(true)
          toast.success('Copied to clipboard')
          setTimeout(() => setDone(false), 1500)
        } catch {
          toast.error('Could not copy. Select the text instead.')
        }
      }}
    >
      {done ? <IconCheck width={16} height={16} /> : <IconCopy width={16} height={16} />}
    </button>
  )
}

export function PageHeader({ eyebrow, title, desc, actions }: { eyebrow?: string; title: string; desc?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        {eyebrow && <p className="page-head__eyebrow">{eyebrow}</p>}
        <h1 className="page-head__title">{title}</h1>
        {desc && <p className="page-head__desc">{desc}</p>}
      </div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </header>
  )
}

export function Stat({ label, value, alert, foot }: { label: string; value: ReactNode; alert?: boolean; foot?: ReactNode }) {
  return (
    <div className={`card stat ${alert ? 'stat--alert' : ''}`}>
      <span className="stat__label">{label}</span>
      <span className="stat__value">{value}</span>
      {foot}
    </div>
  )
}

export function Chips<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} className="chip" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function KV({ items }: { items: [ReactNode, ReactNode][] }) {
  return (
    <dl className="kv">
      {items.map(([k, v], i) => (
        <div key={i}>
          <dt>{k}</dt>
          <dd>{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  )
}

export function Notice({ tone = 'warn', children }: { tone?: 'warn' | 'info' | 'danger'; children: ReactNode }) {
  return (
    <div className={`notice ${tone === 'info' ? 'notice--info' : tone === 'danger' ? 'notice--danger' : ''}`} role="note">
      <IconAlert width={16} height={16} />
      <div>{children}</div>
    </div>
  )
}
