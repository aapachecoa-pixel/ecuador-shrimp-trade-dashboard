import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, CalendarDays, ChevronDown, ChevronsUpDown, CircleAlert, Maximize, Maximize2, Minimize, X } from 'lucide-react'
import type { Dataset } from './workbook.ts'

export function FullscreenControl() {
  const [active, setActive] = useState(() => Boolean(document.fullscreenElement))
  const [message, setMessage] = useState('')

  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  async function toggleFullscreen() {
    setMessage('')
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else if (document.fullscreenEnabled) {
        await document.documentElement.requestFullscreen()
      } else {
        setMessage('Full screen is unavailable in this browser.')
      }
    } catch {
      setMessage('Could not change full screen. Open the dashboard in a browser tab and try again.')
    }
  }

  const label = active ? 'Exit full screen' : 'Full screen'
  const Icon = active ? Minimize : Maximize

  return <div className="fullscreen-control">
    <button className="button fullscreen-button" type="button" title={label} aria-label={label} onClick={toggleFullscreen}>
      <Icon size={16} aria-hidden="true" /><span>{label}</span>
    </button>
    {message && <p className="fullscreen-message" role="status">{message}</p>}
  </div>
}

export function YearField({ label, year, years, onChange }: {
  label: string; year: number; years: number[]; onChange: (value: number) => void
}) {
  return <label className="field-inline">
    <span>{label}</span>
    <span className="year-control">
      <CalendarDays className="year-calendar" size={15} aria-hidden="true" />
      <select className="year-select" value={year} onChange={event => onChange(Number(event.target.value))}>
        {[...years].reverse().map(value => <option value={value} key={value}>{value}</option>)}
      </select>
      <ChevronDown className="year-chevron" size={15} aria-hidden="true" />
    </span>
  </label>
}

export function Switch<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: readonly { value: T; label: string }[]; onChange: (value: T) => void
}) {
  return <div className="switch" role="group" aria-label={label}>
    {options.map(option => <button type="button" key={option.value} aria-pressed={value === option.value}
      onClick={() => onChange(option.value)}>{option.label}</button>)}
  </div>
}

export function Stat({ label, value, unit, detail, icon, tone, title }: {
  label: string; value: ReactNode; unit?: string; detail?: ReactNode; icon?: ReactNode;
  tone?: 'lime' | 'amber' | 'blue'; title?: string
}) {
  return <article className={`card stat ${tone ?? ''}`} title={title}>
    <div className="stat-head"><h2>{label}</h2>{icon && <span className="stat-icon" aria-hidden="true">{icon}</span>}</div>
    <div className="stat-number"><strong>{value}</strong>{unit && <span>{unit}</span>}</div>
    {detail && <p className="stat-detail">{detail}</p>}
  </article>
}

export function Panel({ title, subtitle, children, details, tools, className = '', id }: {
  title: string; subtitle?: string; children: ReactNode; details?: ReactNode;
  tools?: ReactNode; className?: string; id?: string
}) {
  const heading = useId()
  const dialogHeading = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const [expanded, setExpanded] = useState(false)
  useEffect(() => {
    if (expanded && !dialog.current?.open) {
      dialog.current?.showModal()
      close.current?.focus()
    }
  }, [expanded])

  return <section className={`card panel ${className}`} id={id} aria-labelledby={heading}>
    <header className="panel-head">
      <div><h2 id={heading}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      <div className="panel-tools">{tools}
        {details && <button ref={trigger} className="expand" type="button" onClick={() => setExpanded(true)}
          aria-label={`Expand ${title}`}><Maximize2 size={15} aria-hidden="true" /><span>Expand</span></button>}
      </div>
    </header>
    {children}
    {expanded && <dialog ref={dialog} className="chart-dialog" aria-labelledby={dialogHeading} onKeyDown={event => {
      if (event.key !== 'Tab') return
      const controls = [...event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), [tabindex="0"]')]
        .filter(element => element.getClientRects().length > 0)
      const first = controls[0]
      const last = controls.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }} onClose={() => {
      setExpanded(false)
      trigger.current?.focus()
    }}>
      <div className="dialog-content">
        <header className="panel-head"><div><h2 id={dialogHeading}>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
          <button ref={close} className="button icon-only" type="button" aria-label="Close chart detail" onClick={() => dialog.current?.close()}>
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        {details}
      </div>
    </dialog>}
  </section>
}

export function Notice({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  return <div className={`notice ${warning ? 'warning' : ''}`}><CircleAlert size={17} aria-hidden="true" /><div>{children}</div></div>
}

export type TableColumn<T> = { label: string; value: (row: T) => ReactNode; sort?: (row: T) => string | number | null; numeric?: boolean }
export function DataTable<T>({ label, rows, columns, rowKey }: {
  label: string; rows: T[]; columns: TableColumn<T>[]; rowKey: (row: T) => string | number
}) {
  const [sort, setSort] = useState<{ index: number; asc: boolean } | null>(null)
  const sortBy = sort && columns[sort.index]?.sort
  const sorted = sortBy && sort ? [...rows].sort((a, b) => {
    const left = sortBy(a)
    const right = sortBy(b)
    if (left == null || right == null) return left == null ? right == null ? 0 : 1 : -1
    const order = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right))
    return sort.asc ? order : -order
  }) : rows
  return <div className="table-scroll" tabIndex={0} role="region" aria-label={label}>
    <table aria-label={label}>
      <thead><tr>{columns.map((column, index) => <th key={column.label} scope="col" className={column.numeric ? 'numeric' : ''}
        aria-sort={column.sort ? sort?.index === index ? sort.asc ? 'ascending' : 'descending' : 'none' : undefined}>
        {column.sort ? <button type="button" onClick={() => setSort({ index, asc: sort?.index === index ? !sort.asc : !column.numeric })}>
          {column.label}<ChevronsUpDown size={13} aria-hidden="true" />
        </button> : column.label}
      </th>)}</tr></thead>
      <tbody>{sorted.map(row => <tr key={rowKey(row)}>{columns.map(column =>
        <td key={column.label} className={column.numeric ? 'numeric' : ''}>{column.value(row)}</td>,
      )}</tr>)}</tbody>
    </table>
  </div>
}

function httpLink(value: string | null) {
  if (!value) return null
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

export function SourceLink({ dataset, id, name }: { dataset: Dataset; id: string; name?: string }) {
  const row = dataset.tables['Source Register'].find(item => item.source_id === id)
  const href = httpLink(row?.exact_query_url ?? null)
  const label = name ?? row?.dataset ?? row?.title ?? id
  return href ? <a className="source-link" href={href} target="_blank" rel="noreferrer">{label}<ArrowUpRight size={13} aria-hidden="true" /></a> : <span>{label}</span>
}

export function SourceNote({ dataset, ids, children }: { dataset: Dataset; ids: string[]; children?: ReactNode }) {
  const clean = [...new Set(ids.filter(Boolean))]
  return <div className="source-note">{children && <p>{children}</p>}
    {clean.length > 0 && <span>{clean.length === 1 ? 'Source' : 'Sources'} {clean.map(id => {
      const row = dataset.tables['Source Register'].find(item => item.source_id === id)
      return <SourceLink dataset={dataset} id={id} key={id} name={clean.length > 1 ? row?.title ?? undefined : undefined} />
    })}</span>}
  </div>
}
