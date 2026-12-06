import * as XLSX from 'xlsx'

type Kind = 'number' | 'text'
const n = 'number' as const
const t = 'text' as const
const schemas = {
  'Annual Trade': {
    year: n, world_shrimp_export_fob_usd: n, china_export_fob_usd: n,
    united_states_export_fob_usd: n, china_export_share_pct: n,
    united_states_export_share_pct: n, cr2_pct: n, destination_hhi: n,
  },
  'Export Destinations': {
    year: n, partner_code: n, partner_name: t, partner_kind: t, fob_usd: n,
    export_fob_share_pct: n, destination_rank: n,
  },
  Imports: {
    year: n, reporter_code: n, partner_code: n, partner_name: t, partner_kind: t,
    cif_usd: n, net_weight_kg: n, import_cif_share_pct: n, supplier_rank: n,
    cif_unit_value_usd_per_kg: n,
  },
  'Markets 2025': {
    year: n, reporter_code: n, market_world_import_value_usd: n, ecuador_import_value_usd: n,
    ecuador_import_value_share_pct: n, ecuador_supplier_rank: n, top_three_suppliers: t,
  },
  Macro: {
    country_id: t, year: n, real_gdp_growth_pct: n, consumer_price_inflation_pct: n,
    official_exchange_rate_cny_per_usd: n, real_gdp_growth_status: t,
    consumer_price_inflation_status: t,
  },
  'Revenue Scenario': {
    base_year: n, volume_growth_g: n, joint_market_share_s: n, price_decline_d: n,
    final_revenue_index: n, revenue_change_pct: n,
  },
  'Public Evidence': {
    evidence_id: t, topic: t, period: t, indicator: t, finding: t, limitation: t, source_id: t,
  },
  'Risk Evidence': {
    risk: t, transmission_mechanism: t, available_indicator: t, unit: t, period: t,
    limitation: t, locator: t, source_ids: t,
  },
  'Source Register': {
    source_id: t, dataset: t, title: t, institution: t, period: t, exact_query_url: t,
    query_parameters: t, limitations: t,
  },
  'Data Dictionary': {
    variable_name: t, definition: t, unit: t, source: t, missing_treatment: t, tables: t,
  },
  Audit: { audit_id: t, section: t, scope: t, check: t, status: t, finding: t },
}

const keys = {
  'Annual Trade': ['year', 'world_shrimp_export_fob_usd'],
  'Export Destinations': ['year', 'partner_code', 'partner_name', 'partner_kind'],
  Imports: ['year', 'reporter_code', 'partner_code', 'partner_name', 'partner_kind'],
  'Markets 2025': ['year', 'reporter_code'],
  Macro: ['country_id', 'year'],
  'Revenue Scenario': ['base_year', 'volume_growth_g', 'joint_market_share_s', 'price_decline_d', 'final_revenue_index', 'revenue_change_pct'],
  'Public Evidence': ['evidence_id'],
  'Risk Evidence': ['risk'],
  'Source Register': ['source_id'],
  'Data Dictionary': ['variable_name'],
  Audit: ['audit_id'],
} as const satisfies Record<keyof typeof schemas, readonly string[]>

export type SheetName = keyof typeof schemas
export const sheetNames = Object.keys(schemas) as SheetName[]
type Cell = string | number | boolean | null | undefined
export type SheetGrid = Cell[][]
type RequiredField<S extends SheetName> = (typeof keys)[S][number]
export type Row<S extends SheetName> = Record<string, Cell> & {
  [K in keyof (typeof schemas)[S]]: ((typeof schemas)[S][K] extends 'number' ? number : string)
    | (K extends RequiredField<S> ? never : null)
}
type Tables = { [S in SheetName]: Row<S>[] }
type DataValues = { name: string; tables: Tables; years: number[] }
export type LocalDataset = DataValues & { kind: 'xlsx'; bytes: ArrayBuffer }
export type LiveDataset = DataValues & { kind: 'google-sheets'; url: string; grids: Record<SheetName, SheetGrid> }
export type Dataset = LocalDataset | LiveDataset

const requiredNumbers = new Set(['year', 'base_year', 'partner_code', 'reporter_code'])
const annualPercents = ['china_export_share_pct', 'united_states_export_share_pct', 'cr2_pct']

function readSheet<S extends SheetName>(grid: SheetGrid, name: S): Row<S>[] {
  const [headers = [], ...records] = grid
  const columnNames = headers.map(value => String(value ?? '').trim())
  const schema: Record<string, Kind> = schemas[name]
  const missing = Object.keys(schema).filter(field => !columnNames.includes(field))
  if (missing.length) throw new Error(`Sheet “${name}” is missing these fields: ${missing.join(', ')}.`)

  return records.filter(values => Object.keys(schema).some(field => {
    const cell = values[columnNames.indexOf(field)]
    return cell != null && cell !== ''
  }))
    .map((values, index) => {
      const row: Record<string, Cell> = Object.fromEntries(columnNames.flatMap((field, i) =>
        field ? [[field, values[i] ?? null]] : [],
      ))
      for (const [field, kind] of Object.entries(schema)) {
        const value = row[field]
        const blank = value == null || (typeof value === 'string' && !value.trim())
        if (blank && !(keys[name] as readonly string[]).includes(field)) {
          row[field] = null
          continue
        }
        if (blank || (kind === 'number' && (typeof value === 'boolean' || !Number.isFinite(Number(value))))
          || (requiredNumbers.has(field) && (!Number.isInteger(Number(value)) || Number(value) < 0))) {
          throw new Error(`Sheet “${name}”, data row ${index + 1}: invalid or missing ${field}.`)
        }
        row[field] = kind === 'number' ? Number(value) : String(value).trim()
      }
      return row as Row<S>
    })
}

function validateGrids(grids: Record<SheetName, SheetGrid>, name: string): DataValues {
  const tables = Object.fromEntries(sheetNames.map(sheet => [sheet, readSheet(grids[sheet], sheet)])) as Tables
  const annual = tables['Annual Trade'].sort((a, b) => Number(a.year) - Number(b.year))
  if (!annual.length) throw new Error('Sheet “Annual Trade” contains no annual records.')
  const years = annual.map(row => Number(row.year))
  if (new Set(years).size !== years.length) throw new Error('Sheet “Annual Trade” contains duplicate year records.')
  for (const row of annual) {
    if (Number(row.world_shrimp_export_fob_usd) <= 0) {
      throw new Error(`Sheet “Annual Trade”, ${row.year}: world_shrimp_export_fob_usd must be positive.`)
    }
    for (const field of annualPercents) {
      if (row[field] != null && (Number(row[field]) < 0 || Number(row[field]) > 100)) {
        throw new Error(`Sheet “Annual Trade”, ${row.year}: ${field} must be between 0 and 100.`)
      }
    }
  }
  const scenarios = tables['Revenue Scenario']
  if (!scenarios.some(row => years.includes(Number(row.base_year)) && Number(row.volume_growth_g) >= -1)) {
    throw new Error('Sheet “Revenue Scenario” needs a valid base_year and volume_growth_g covered by “Annual Trade”.')
  }
  return { name, tables, years }
}

export function parseWorkbook(bytes: ArrayBuffer, name: string): LocalDataset {
  const signature = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength))
  if (signature[0] !== 0x50 || signature[1] !== 0x4b || signature[2] !== 0x03 || signature[3] !== 0x04) {
    throw new Error('The selected file is not an XLSX workbook.')
  }
  let book: XLSX.WorkBook
  try {
    book = XLSX.read(bytes, { type: 'array' })
  } catch {
    throw new Error('The workbook could not be opened. Select a readable .xlsx file.')
  }
  const grids = Object.fromEntries(sheetNames.map(name => {
    const sheet = book.Sheets[name]
    if (!sheet) throw new Error(`Missing sheet “${name}”.`)
    return [name, XLSX.utils.sheet_to_json<Cell[]>(sheet, { header: 1, raw: true, defval: null, blankrows: false })]
  })) as Record<SheetName, SheetGrid>
  return { ...validateGrids(grids, name), kind: 'xlsx', bytes }
}

export function parseLiveGrids(grids: Record<SheetName, SheetGrid>, name: string, url: string): LiveDataset {
  return { ...validateGrids(grids, name), kind: 'google-sheets', url, grids }
}

export function xlsxSnapshot(dataset: LiveDataset): ArrayBuffer {
  const book = XLSX.utils.book_new()
  for (const name of sheetNames) {
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(dataset.grids[name]), name)
  }
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}
