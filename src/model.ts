import type { Dataset, Row } from './workbook.ts'

export const markets = [
  { code: 156, name: 'China', color: '#ff9d83', country: 'CHN' },
  { code: 842, name: 'United States', color: '#b5d0e7', country: 'USA' },
  { code: 724, name: 'Spain', color: '#c7dd83', country: 'ESP' },
] as const
export type Market = (typeof markets)[number]
export type Affected = 'both' | 'china' | 'us'
export const affectedMarkets: Record<Affected, string> = {
  both: 'China + United States', china: 'China only', us: 'United States only',
}
export const otherColor = '#777574'
export const mainColor = '#c7ed81'
export const warningColor = '#ffac93'
export const marketColor = (code: number) => markets.find(market => market.code === code)?.color ?? '#96918d'
export const missing = 'Not available for the selected year'

export const numeric = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null
export const string = (value: unknown) => typeof value === 'string' ? value : ''
export const num = (value: number | null | undefined, digits = 2) => value == null ? '—' :
  new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
export const pct = (value: number | null | undefined, digits = 2) => value == null ? '—' : `${num(value, digits)}%`
export const signed = (value: number, digits = 2) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${num(Math.abs(value), digits)}`
export const usd = (value: number | null | undefined) => value == null ? '—' :
  `$${value >= 1e9 ? `${num(value / 1e9)}B` : value >= 1e6 ? `${num(value / 1e6)}M` : num(value, 0)}`
const exactNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 })
export const exact = (value: number | null | undefined, unit: string) => value == null ? '—' : `${exactNumber.format(value)} ${unit}`
export function destinationMix(row: Row<'Annual Trade'>) {
  const china = row.china_export_share_pct
  const us = row.united_states_export_share_pct
  return {
    year: row.year,
    joint: row.cr2_pct,
    china,
    us,
    other: china == null || us == null ? null : Math.max(0, 100 - china - us),
  }
}
export type DestinationMix = ReturnType<typeof destinationMix>

export const period = (years: number[]) => {
  const low = Math.min(...years)
  const high = Math.max(...years)
  return !years.length ? '—' : low === high ? String(low) : `${low}–${high}`
}

export function annualMetrics(dataset: Dataset, year: number) {
  const row = dataset.tables['Annual Trade'].find(item => item.year === year)!
  const previous = dataset.tables['Annual Trade'].find(item => item.year === year - 1)
  const beforePrevious = dataset.tables['Annual Trade'].find(item => item.year === year - 2)
  const growth = previous ? (row.world_shrimp_export_fob_usd / previous.world_shrimp_export_fob_usd - 1) * 100 : null
  const priorGrowth = previous && beforePrevious
    ? (previous.world_shrimp_export_fob_usd / beforePrevious.world_shrimp_export_fob_usd - 1) * 100 : null
  return {
    row, previous, growth, priorGrowth,
    cr2Change: row.cr2_pct != null && previous?.cr2_pct != null ? row.cr2_pct - previous.cr2_pct : null,
    hhiChange: row.destination_hhi != null && previous?.destination_hhi != null ? row.destination_hhi - previous.destination_hhi : null,
  }
}

function nameFor(code: number, name: string) {
  return markets.find(market => market.code === code)?.name ?? name
}

export type Partner = { code: number; name: string; amount: number | null; share: number | null; rank: number | null; source: string }
const rankOrder = (a: Partner, b: Partner) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || (b.amount ?? -Infinity) - (a.amount ?? -Infinity)
const individual = (kind: string, code: number) => code !== 0 && !['world', 'residual'].includes(kind.toLowerCase())

export function destinations(dataset: Dataset, year: number): Partner[] {
  return dataset.tables['Export Destinations'].filter(row => row.year === year && individual(row.partner_kind, row.partner_code))
    .map(row => ({
      code: row.partner_code, name: nameFor(row.partner_code, row.partner_name), amount: row.fob_usd,
      share: row.export_fob_share_pct, rank: row.destination_rank, source: string(row.source_id),
    })).sort(rankOrder)
}

export function marketTrade(dataset: Dataset, year: number, market: Market) {
  const rows = dataset.tables.Imports.filter(row => row.year === year && row.reporter_code === market.code)
  const world = rows.find(row => row.partner_code === 0)
  const ecuador = rows.find(row => row.partner_code === 218)
  const coverage = rows.filter(row => individual(row.partner_kind, row.partner_code))
  const ranked: Partner[] = coverage.filter(row => row.supplier_rank != null).map(row => ({
    code: row.partner_code, name: nameFor(row.partner_code, row.partner_name), amount: row.cif_usd,
    share: row.import_cif_share_pct, rank: row.supplier_rank, source: string(row.source_id),
  }))
  return {
    destination: destinations(dataset, year).find(row => row.code === market.code),
    world, ecuador, ranked: ranked.sort(rankOrder), hasRanking: Boolean(world && ranked.length > 1),
  }
}

export type ScenarioInputs = { year: number; growth: number; decline: number; affected: Affected }
export const initialTradeYear = (dataset: Dataset) => dataset.years.includes(2025) ? 2025 : dataset.years.at(-1)!
export function initialScenario(dataset: Dataset): ScenarioInputs {
  const reference = dataset.tables['Revenue Scenario'].filter(row => dataset.years.includes(row.base_year) && row.volume_growth_g >= -1)
  const base = reference.find(row => row.base_year === initialTradeYear(dataset)) ?? reference[0]
  return { year: base.base_year, growth: base.volume_growth_g * 100, decline: 10, affected: 'both' }
}

export const revenueRatio = (g: number, s: number, d: number) => (1 + g) * (1 - s * d)
export const declineCap = 100
export const nearBaseTolerance = .1
export function revenueState(change: number): 'near' | 'above' | 'below' {
  return Math.abs(change) <= nearBaseTolerance ? 'near' : change > 0 ? 'above' : 'below'
}

export function scenario(dataset: Dataset, input: ScenarioInputs) {
  const { row } = annualMetrics(dataset, input.year)
  const china = row.china_export_share_pct
  const us = row.united_states_export_share_pct
  const exposures = { both: china == null || us == null ? null : china + us, china, us }
  const sharePct = exposures[input.affected]
  if (sharePct == null) return null
  const share = sharePct / 100
  const growth = input.growth / 100
  const indexAt = (decline: number) => 100 * revenueRatio(growth, share, decline / 100)
  const index = indexAt(input.decline)
  const change = index - 100
  const breakEven = share > 0 && growth > -1 ? 100 * growth / ((1 + growth) * share) : null
  const state = revenueState(change)
  const thresholdNote = breakEven == null
    ? share === 0 ? 'Zero exposure across the selected markets.' : 'Volume is zero across the scenario.'
    : breakEven < 0 ? 'Requires a price increase.' : breakEven > declineCap ? 'Beyond the 0–100% price-decline range.' : 'Price cut that returns revenue to its starting level.'
  return { sharePct, indexAt, index, change, breakEven, state, thresholdNote }
}

export function scenarioChecks(dataset: Dataset) {
  return dataset.tables['Revenue Scenario'].map(row => {
    const index = 100 * revenueRatio(row.volume_growth_g, row.joint_market_share_s, row.price_decline_d)
    const annual = dataset.tables['Annual Trade'].find(item => item.year === row.base_year)
    const matches = Math.abs(row.final_revenue_index - index) < 1e-7
      && Math.abs(row.revenue_change_pct - (index - 100)) < 1e-7
      && annual?.cr2_pct != null && Math.abs(row.joint_market_share_s - annual.cr2_pct / 100) < 1e-7
    return { row, index, matches }
  })
}

export function sourceLabel(dataset: Dataset, id: string) {
  const source = dataset.tables['Source Register'].find(row => row.source_id === id)
  return source?.dataset ?? source?.institution ?? (id || 'Workbook')
}
