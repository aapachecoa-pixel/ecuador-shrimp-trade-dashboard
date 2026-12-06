import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { ticks } from 'd3-array'
import { arc, area, line } from 'd3-shape'
import { ChevronRight } from 'lucide-react'
import { exact, mainColor, markets, num, otherColor, pct, usd, warningColor, type DestinationMix, type Partner } from './model.ts'

type Point = { x: number; y: number | null; status?: string }
type Series = { name: string; color: string; points: Point[]; dashed?: boolean; featured?: boolean }
type Geometry = { x: number; y: number }

function useChartWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(600)
  useLayoutEffect(() => {
    const node = ref.current!
    const measure = () => setWidth(Math.max(220, Math.floor(node.getBoundingClientRect().width)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return { ref, width }
}

export function TrendChart({ label, unit, xTicks, series, selected, onSelect, formatY = String, areaFill = false, zeroBaseline = false }: {
  label: string; unit: string; xTicks: number[]; series: Series[]; selected?: number
  onSelect?: (year: number) => void; formatY?: (value: number) => string; areaFill?: boolean; zeroBaseline?: boolean
}) {
  const { width, ref } = useChartWidth()
  const fill = useId()
  const height = 267
  const left = width < 420 ? 53 : 57
  const right = 19
  const top = 28
  const bottom = height - 29
  const values = series.flatMap(item => item.points.flatMap(point => point.y == null ? [] : [point.y]))
  const low = Math.min(...values)
  const high = Math.max(...values)
  const padding = (high - low || Math.abs(high) || 1) * .17
  const floor = zeroBaseline ? Math.min(0, low) : low - padding
  const ceiling = high + padding * 1.3
  const yTicks = values.length ? ticks(floor, ceiling, 4) : []
  const first = xTicks[0] ?? 0
  const span = (xTicks.at(-1) ?? first) - first
  const sx = (x: number) => span ? left + (x - first) / span * (width - left - right) : (width + left - right) / 2
  const sy = (y: number) => top + (ceiling - y) / (ceiling - floor) * (bottom - top)
  const linePath = line<Point>().defined(point => point.y != null).x(point => sx(point.x)).y(point => sy(point.y!))
  const areaPath = area<Point>().defined(point => point.y != null).x(point => sx(point.x)).y0(bottom).y1(point => sy(point.y!))
  const visibleTicks = xTicks.filter((_, index) => width >= 480 || xTicks.length <= 6 || index % 2 === 0 || index === xTicks.length - 1)
  if (!values.length) return <p className="chart-empty">No observations in the active workbook.</p>
  return <div className="trend-chart">
    <div ref={ref} className="chart-plot" role="group" aria-label={label}>
      <svg width={width} height={height} aria-hidden="true">
        <defs><linearGradient id={fill} x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox">
          <stop stopColor={series[0].color} stopOpacity=".34" /><stop offset="1" stopColor={series[0].color} stopOpacity=".025" />
        </linearGradient></defs>
        {yTicks.map(tick => <g key={tick} className="axis">
          <line x1={left} x2={width - right} y1={sy(tick)} y2={sy(tick)} />
          <text x={left - 10} y={sy(tick)} textAnchor="end" dominantBaseline="middle">{formatY(tick)}</text>
        </g>)}
        <line className="axis-rule" x1={left} x2={width - right} y1={bottom} y2={bottom} />
        {visibleTicks.map(tick => <text className={`axis-text ${tick === selected ? 'active' : ''}`} key={tick}
          x={sx(tick)} y={height - 7} textAnchor="middle">{tick}</text>)}
        {areaFill && <path d={areaPath(series[0].points) ?? ''} fill={`url(#${fill})`} />}
        {selected != null && <line className="chart-guide" x1={sx(selected)} x2={sx(selected)} y1={top} y2={bottom} />}
        {series.map(item => <g key={item.name}>
          <path d={linePath(item.points) ?? ''} stroke={item.color} strokeDasharray={item.dashed ? '6 4' : undefined}
            fill="none" strokeWidth={item.featured ? 3.5 : 2.5} strokeLinejoin="round" strokeLinecap="round" />
          {item.points.map(point => point.y == null ? null : <circle key={point.x} cx={sx(point.x)} cy={sy(point.y)}
            r={point.x === selected ? 5.7 : 3.5} fill={point.x === selected ? item.color : 'var(--plot-background)'}
            stroke={item.color} strokeWidth="2" />)}
        </g>)}
        {areaFill && series[0].points.map(point => {
          if (point.y == null) return null
          const start = point.x === first
          const end = point.x === xTicks.at(-1)
          return <text key={point.x} className={`point-label ${point.x === selected ? 'active' : ''}`}
            x={sx(point.x) + (start ? 8 : end ? -4 : 0)} y={sy(point.y) - 13}
            textAnchor={start ? 'start' : end ? 'end' : 'middle'}>{usd(point.y)}</text>
        })}
      </svg>
      {series.flatMap(item => item.points.map(point => {
        if (point.y == null) return null
        const caption = `${item.name} · ${point.x} · ${exact(point.y, unit)}${point.status ? ` · ${point.status}` : ''}`
        return <div className="plot-hit" key={`${item.name}-${point.x}`} style={{ left: sx(point.x), top: sy(point.y) }}>
          <button type="button" className="plot-dot" aria-label={caption} aria-pressed={onSelect ? point.x === selected : undefined}
            onClick={() => onSelect?.(point.x)} />
          <span className="point-tip" aria-hidden="true"
            style={{ left: Math.max(78, Math.min(sx(point.x), width - 78)) - sx(point.x) }}>{caption}</span>
        </div>
      }))}
    </div>
    <div className="chart-legend">{series.map(item => <span key={item.name}>
      <i className={item.dashed ? 'dashed' : ''} style={{ '--series': item.color } as CSSProperties} />{item.name}
    </span>)}</div>
  </div>
}

const mixParts = [
  { field: 'china', label: 'China', color: markets[0].color },
  { field: 'us', label: 'United States', color: markets[1].color },
  { field: 'other', label: 'Other destinations', color: otherColor },
] as const

export function MixHistory({ rows, selected, onSelect }: {
  rows: DestinationMix[]; selected: DestinationMix; onSelect: (year: number) => void
}) {
  const help = useId()
  return <div className="mix-history">
    <div className="mix-row-heading" aria-hidden="true"><span>Year</span><span>Share of exports</span><span>China + U.S.</span></div>
    <div className="mix-years" role="group" aria-label="Destination mix by year" aria-describedby={help}>
      {rows.map(row => {
        const available = row.other != null
        const description = available
          ? mixParts.map(part => `${part.label} ${exact(row[part.field], '%')}`).join(', ')
          : 'Destination breakdown unavailable'
        return <button type="button" className="mix-year" key={row.year} aria-pressed={row.year === selected.year}
          aria-label={`Select ${row.year} destination mix`} aria-description={`${description}. China and U.S. share ${exact(row.joint, '%')}.`}
          title={`${row.year} · ${description}`} onClick={() => onSelect(row.year)}>
          <span className="mix-year-label">{row.year}</span>
          {available ? <span className="mix-bar" aria-hidden="true">
            {mixParts.map(part => <i key={part.field} style={{ background: part.color, width: `${row[part.field]}%` }} />)}
          </span> : <span className="mix-unavailable">Unavailable</span>}
          <strong>{pct(row.joint)}</strong>
        </button>
      })}
    </div>
    <ul className="mix-key" aria-label={`${selected.year} shares`}>
      {mixParts.map(part => <li key={part.field} title={exact(selected[part.field], '%')}>
        <span><i style={{ background: part.color }} />{part.field === 'other' ? 'Other' : part.label}</span>
        <strong>{pct(selected[part.field])}</strong>
      </li>)}
    </ul>
    <p className="microcopy" id={help}>Select a year to update the dashboard. Other includes remaining and unspecified destinations.</p>
  </div>
}

export function Composition({ row }: { row: DestinationMix }) {
  if (row.other == null) return <p className="chart-empty">Destination breakdown unavailable for {row.year}.</p>
  const parts = mixParts.map(part => ({ ...part, share: row[part.field] ?? 0 }))
  let fraction = 0
  return <div className="composition">
    <div className="donut">
      <svg width="172" height="172" viewBox="-86 -86 172 172" aria-hidden="true">
        <circle r="68" fill="none" stroke="var(--border)" strokeWidth="20" />
        {parts.map(part => {
          const startAngle = fraction * 2 * Math.PI
          fraction += part.share / 100
          return <path key={part.label} fill={part.color}
            d={arc()({ innerRadius: 58, outerRadius: 78, startAngle, endAngle: fraction * 2 * Math.PI, padAngle: .035 }) ?? ''}><title>{exact(part.share, '%')}</title></path>
        })}
      </svg>
      <div className="donut-center"><strong>{pct(row.joint)}</strong><small>China + U.S. · {row.year}</small></div>
    </div>
    <ul className="composition-key">
      {parts.map(part => <li key={part.label} title={exact(part.share, '%')}>
        <span><i style={{ background: part.color }} />{part.label}</span><strong>{pct(part.share)}</strong>
      </li>)}
    </ul>
  </div>
}

export function Ranking({ rows, mode, basis, color, onSelect }: {
  rows: Partner[]; mode: 'value' | 'share'; basis: 'FOB' | 'CIF';
  color: (code: number) => string; onSelect?: (code: number) => void
}) {
  const field = mode === 'value' ? 'amount' : 'share'
  const max = Math.max(0, ...rows.map(row => row[field] ?? 0))
  if (!rows.length) return <p className="chart-empty">No individual partners in the active workbook.</p>
  return <ol className="ranking">{rows.map((row, index) => {
    const value = row[field]
    const content = <>
      <span className="rank-number">{String(row.rank ?? index + 1).padStart(2, '0')}</span>
      <span className="rank-name">{row.name}</span>
      <span className="rank-track" aria-hidden="true"><i style={{ width: `${max ? (value ?? 0) / max * 100 : 0}%`, background: color(row.code) }} /></span>
      <strong>{mode === 'value' ? usd(value) : pct(value)}</strong>
    </>
    const caption = `${row.name} · ${exact(value, mode === 'value' ? `USD ${basis}` : '%')}`
    return <li key={row.code}>
      {onSelect && [156, 842, 724].includes(row.code)
        ? <button type="button" className="rank-row" onClick={() => onSelect(row.code)} title={caption} aria-label={`Select ${row.name}. ${caption}`}>{content}<ChevronRight size={13} className="rank-arrow" /></button>
        : <div className="rank-row" title={caption}>{content}</div>}
    </li>
  })}</ol>
}

export function ScenarioChart({ decline, breakEven, index, indexAt, maxDecline, adverse }: {
  decline: number; breakEven: number | null; index: number
  indexAt: (decline: number) => number; maxDecline: number; adverse: boolean
}) {
  const { width, ref } = useChartWidth()
  const fill = useId()
  const height = width >= 540 ? 365 : 298
  const left = 48
  const right = 20
  const top = 31
  const bottom = height - 42
  const plottedThreshold = breakEven != null && breakEven >= 0 && breakEven <= maxDecline ? breakEven : null
  const extent = Math.min(maxDecline, Math.max(30, Math.ceil(Math.max(decline, plottedThreshold ?? 0) / 10) * 10))
  const x = (value: number) => left + value / extent * (width - left - right)
  const start = indexAt(0)
  const end = indexAt(extent)
  const low = Math.min(end, 100)
  const high = Math.max(start, 100)
  const pad = Math.max(2.5, (high - low) * .14)
  const y = (value: number) => top + (high + pad - value) / (high - low + 2 * pad) * (bottom - top)
  const cut = plottedThreshold != null ? x(plottedThreshold) : null
  const path = line<Geometry>().x(point => point.x).y(point => point.y)
  const yBase = y(100)
  const dotX = x(decline)
  const dotY = y(index)
  const highlight = adverse ? warningColor : mainColor
  return <div className="scenario-plot">
    <div ref={ref} className="chart-plot" role="img" aria-label={`Revenue sensitivity. Index ${num(index)} at a ${pct(decline)} price decline. Break-even ${pct(breakEven)}.`}>
      <svg width={width} height={height} aria-hidden="true">
        <defs>
          <clipPath id={fill}><rect x={left} y={yBase} width={width - left - right} height={bottom - yBase} /></clipPath>
        </defs>
        <rect x={left} y={yBase} width={width - left - right} height={bottom - yBase} fill={warningColor} opacity=".048" />
        {ticks(low - pad, high + pad, 5).filter(tick => tick !== 100).map(tick => <g className="axis" key={tick}>
          <line x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} />
          <text x={left - 9} y={y(tick)} textAnchor="end" dominantBaseline="middle">{num(tick, 0)}</text>
        </g>)}
        <line className="axis-rule" x1={left} x2={width - right} y1={bottom} y2={bottom} />
        <line className="baseline" x1={left} x2={width - right} y1={yBase} y2={yBase} />
        <text className="axis-text active" x={left - 9} y={yBase} textAnchor="end" dominantBaseline="middle">100</text>
        {ticks(0, extent, width < 420 ? 4 : 6).map(tick => <text className="axis-text" key={tick} x={x(tick)} y={bottom + 19} textAnchor="middle">{tick}%</text>)}
        <text className="axis-text" x={(width + left - right) / 2} y={height - 2} textAnchor="middle">Price decline in affected markets</text>
        {cut != null && cut <= width - right && <>
          <line className="chart-guide" x1={cut} x2={cut} y1={top} y2={bottom} />
          <text className="axis-text active" x={Math.max(113, Math.min(cut, width - 96))} y={17} textAnchor="middle">Break-even {pct(plottedThreshold)}</text>
        </>}
        <path d={path([{ x: left, y: y(start) }, { x: width - right, y: y(end) }]) ?? ''} stroke={mainColor} strokeWidth="3" fill="none" strokeLinecap="round" />
        <path clipPath={`url(#${fill})`} d={path([{ x: left, y: y(start) }, { x: width - right, y: y(end) }]) ?? ''}
          stroke={warningColor} strokeWidth="3" fill="none" strokeLinecap="round" />
        <g className="scenario-dot" style={{ transform: `translate(${dotX}px, ${dotY}px)` }}>
          <circle r="12" fill={highlight} opacity=".2" /><circle r="6" stroke="var(--plot-background)" strokeWidth="2" fill={highlight} />
        </g>
      </svg>
      <div className="scenario-point-value" title={exact(index, 'index points')} style={{
        left: Math.max(84, Math.min(dotX, width - 50)),
        top: dotY - (dotY < 62 ? -14 : 35),
        '--marker': highlight,
      } as CSSProperties}>{num(index)}</div>
    </div>
    <div className="chart-legend"><span><i style={{ '--series': mainColor } as CSSProperties} />Above baseline</span>
      <span><i style={{ '--series': warningColor } as CSSProperties} />Below baseline</span>
      <span><i className="dashed" style={{ '--series': 'var(--muted)' } as CSSProperties} />Baseline (100)</span></div>
  </div>
}
