import { useState } from 'react'
import { ArrowDownToLine, FileSpreadsheet, Search } from 'lucide-react'
import { TrendChart } from './charts.tsx'
import { download } from './download.ts'
import { exact, markets, marketTrade, missing, num, numeric, pct, period, signed, string } from './model.ts'
import { DataTable, Notice, Panel, SourceLink, SourceNote, Switch } from './ui.tsx'
import type { Dataset, Row, SheetName } from './workbook.ts'

export type MacroMode = 'gdp' | 'inflation'
const macroOptions = [{ value: 'gdp', label: 'Real GDP' }, { value: 'inflation', label: 'Inflation' }] as const

function PublicObservation({ dataset, row }: { dataset: Dataset; row: Row<'Public Evidence'> }) {
  const historicalDuty = row.source_id === 'us_cvd_2024_30694'
  const value = numeric(row.observed_value) != null ? num(numeric(row.observed_value)) : string(row.observed_value)
  return <div className="evidence-body">
    <p><strong>{row.period}</strong> · {row.finding}</p>
    {value && <p className={historicalDuty ? 'text-amber' : ''}>
      {historicalDuty ? 'Historical rate in the original order · ' : ''}{value} {string(row.unit)}
    </p>}
    <p className="microcopy">{row.limitation}</p>
    <SourceNote dataset={dataset} ids={[row.source_id ?? '', string(row.other_source_id)]}>{string(row.locator)}</SourceNote>
  </div>
}

export function MacroRisk({ dataset, year, mode, setMode }: { dataset: Dataset; year: number; mode: MacroMode; setMode: (mode: MacroMode) => void }) {
  const paired = markets.slice(0, 2)
  const annual = dataset.tables.Macro
  const field = mode === 'gdp' ? 'real_gdp_growth_pct' : 'consumer_price_inflation_pct'
  const statusField = mode === 'gdp' ? 'real_gdp_growth_status' : 'consumer_price_inflation_status'
  const label = mode === 'gdp' ? 'Real GDP growth' : 'Consumer price inflation'
  const macroSeries = paired.map((market, index) => ({
    name: market.name, color: market.color, dashed: index === 1,
    points: dataset.years.map(x => {
      const row = annual.find(item => item.year === x && item.country_id === market.country)
      return { x, y: row?.[field] ?? null, status: row?.[statusField] ?? undefined, source: string(row?.weo_source_id) }
    }),
  }))
  const unitTitle = 'Import unit value (CIF, USD/kg)'
  const unitSeries = paired.map((market, index) => ({
    name: market.name, color: market.color, dashed: index === 1,
    points: dataset.years.map(x => {
      const importer = marketTrade(dataset, x, market).ecuador
      return { x, y: importer?.cif_unit_value_usd_per_kg ?? null, source: string(importer?.source_id) }
    }),
  }))
  const fxRows = annual.filter(row => row.country_id === 'CHN' && row.official_exchange_rate_cny_per_usd != null)
    .sort((a, b) => a.year - b.year)
  const fxDefinition = 'A higher CNY per USD raises the local-currency cost of a fixed dollar price for a Chinese buyer, before changes to prices or contracts.'
  const fx = <TrendChart label="Official exchange rate, China" unit="CNY per USD" xTicks={fxRows.map(row => row.year)}
    selected={year} formatY={value => num(value, 2)} series={[{ name: 'China · CNY per USD', color: markets[0].color,
      points: fxRows.map(row => ({ x: row.year, y: row.official_exchange_rate_cny_per_usd })) }]} />
  const duty = dataset.tables['Public Evidence'].find(row => row.source_id === 'us_cvd_2024_30694')
  const macro = <TrendChart label={label} unit="%" xTicks={dataset.years} series={macroSeries} selected={year} formatY={value => pct(value, 0)} />
  const unit = <TrendChart label={unitTitle} unit="CIF USD/kg" xTicks={dataset.years} series={unitSeries}
    selected={year} formatY={value => `$${num(value, 1)}`} />
  const movement = unitSeries.map(entry => {
    const active = entry.points.find(point => point.x === year)?.y
    const previous = entry.points.find(point => point.x === year - 1)?.y
    return {
      market: entry.name, active, change: active != null && previous != null && previous !== 0 ? (active / previous - 1) * 100 : null,
    }
  })
  const down = movement.filter(entry => entry.change != null && entry.change < 0)
  const unitDefinition = 'CIF customs value divided by matching net kilograms. The measure includes freight and insurance and varies with product mix. Santa Priscila transaction prices are outside this measure.'
  return <>
    <div className="two-grid">
      <Panel title={label} subtitle="China and United States · Annual percent"
        tools={<Switch label="Macro indicator" value={mode} options={macroOptions} onChange={setMode} />}
        details={<>{macro}<DataTable label={`${label} observations`} rowKey={row => `${row.name}-${row.x}`}
          rows={macroSeries.flatMap(entry => entry.points.map(point => ({ ...point, name: entry.name })))} columns={[
            { label: 'Year', value: row => row.x }, { label: 'Market', value: row => row.name },
            { label: 'Value (%)', value: row => exact(row.y, '%'), numeric: true }, { label: 'Status', value: row => row.status ?? '—' },
          ]} /><SourceNote dataset={dataset} ids={macroSeries.flatMap(entry => entry.points.map(point => point.source))}>
            Growth and inflation describe economy-wide conditions. They can inform demand context for imported shrimp.
          </SourceNote></>}>
        {macro}
        <ul className="observation-strip">{macroSeries.map(entry => {
          const active = entry.points.find(point => point.x === year)
          return <li key={entry.name}><span>{entry.name}</span>
            <strong>{active?.y == null ? missing : `${pct(active.y)} · ${active.status ?? 'Status unavailable'}`}</strong></li>
        })}</ul>
      </Panel>
      <Panel title={unitTitle} subtitle="Ecuador-origin frozen shrimp · China and United States"
        details={<>{unit}<DataTable label="CIF unit value observations" rowKey={row => `${row.name}-${row.x}`}
          rows={unitSeries.flatMap(entry => entry.points.map(point => ({ ...point, name: entry.name })))} columns={[
            { label: 'Year', value: row => row.x }, { label: 'Market', value: row => row.name },
            { label: 'CIF USD/kg', value: row => exact(row.y, 'CIF USD/kg'), numeric: true },
          ]} /><SourceNote dataset={dataset} ids={unitSeries.flatMap(entry => entry.points.map(point => point.source))}>{unitDefinition}</SourceNote></>}>
        {unit}
        <p className="microcopy">{unitDefinition}</p>
        {down.length > 0 && <Notice warning>{year} year-over-year decline in CIF unit value · {down.map(entry => `${entry.market} ${signed(entry.change!)}%`).join(' · ')}</Notice>}
        {movement.some(entry => entry.active == null) && <Notice warning>{missing}</Notice>}
      </Panel>
      <Panel title="China exchange rate" subtitle="Official annual average · CNY per USD" details={<>
        {fx}<DataTable label="Official CNY per USD" rowKey={row => row.year} rows={fxRows} columns={[
          { label: 'Year', value: row => row.year }, { label: 'CNY per USD', value: row => exact(row.official_exchange_rate_cny_per_usd, 'CNY per USD'), numeric: true },
          { label: 'Annual change', value: row => pct(numeric(row.exchange_rate_yoy_pct)), numeric: true },
        ]} /><SourceNote dataset={dataset} ids={fxRows.map(row => string(row.wdi_source_id))}>{fxDefinition} Invoice currency, hedging and pass-through are unobserved.</SourceNote>
      </>}>{fx}<p className="body-note">{fxDefinition}</p>
        {!fxRows.some(row => row.year === year) && <Notice warning>{missing}</Notice>}
      </Panel>
      <Panel title="Documented trade events" subtitle="Market access and landed-cost exposure">
        {duty && <Notice warning><strong>U.S. countervailing duty order · {duty.period}</strong>
          <PublicObservation dataset={dataset} row={duty} />
          <p className="microcopy">The order covers frozen warmwater shrimp from Ecuador, India and Vietnam. The historical rate is documentary context. The scenario uses the selected price shock.</p>
        </Notice>}
        {dataset.tables['Public Evidence'].filter(row => ['China access', 'Spain and EU access'].includes(row.topic ?? ''))
          .map(row => <details className="disclosure" key={row.evidence_id}><summary>{row.indicator}</summary><PublicObservation dataset={dataset} row={row} /></details>)}
      </Panel>
    </div>
    <div className="two-grid">
      <Panel title="Risk channels" subtitle="Mechanisms, supporting indicators and limitations">
        {dataset.tables['Risk Evidence'].map(row => <details className="disclosure" key={row.risk}><summary>{row.risk}</summary>
          <div className="evidence-body"><p>{row.transmission_mechanism}</p><p><strong>{row.available_indicator}</strong> · {row.unit} · {row.period}</p>
            <p className="microcopy">{row.limitation}</p>
            <SourceNote dataset={dataset} ids={(row.source_ids ?? '').split(' / ').filter(Boolean)}>{row.locator}</SourceNote>
          </div></details>)}
      </Panel>
      <Panel title="Public evidence" subtitle="Context from the workbook’s evidence register">
        {dataset.tables['Public Evidence'].filter(row => ![duty?.evidence_id].includes(row.evidence_id))
          .map(row => <details className="disclosure" key={row.evidence_id}><summary>{row.indicator} <span>{row.period}</span></summary>
            <PublicObservation dataset={dataset} row={row} />
          </details>)}
      </Panel>
    </div>
  </>
}

const coverage: Record<SheetName, string> = {
  'Annual Trade': 'Ecuador World FOB, China and U.S. shares, and destination HHI.',
  'Export Destinations': 'Ecuador-reported destination values, shares and ranks.',
  Imports: 'CIF market totals, Ecuador-origin imports, weights and unit values.',
  'Markets 2025': 'Market and supplier comparison as supplied in the workbook.',
  Macro: 'IMF WEO growth and CPI observations, and World Bank WDI exchange rate.',
  'Revenue Scenario': 'Base year, volume assumption and saved benchmark results.',
  'Public Evidence': 'Documentary observations by topic, with limits and sources.',
  'Risk Evidence': 'Risk channels, evidence locators and measurement limits.',
  'Source Register': 'Institutions, source names, queries and extraction parameters.',
  'Data Dictionary': 'Field definitions, units, sources and missing-value treatment.',
  Audit: 'Source reconciliation, coverage, and measurement checks.',
}
const sheetNames = Object.keys(coverage) as SheetName[]

export function Sources({ dataset }: { dataset: Dataset }) {
  const [query, setQuery] = useState('')
  const sourceRows = dataset.tables['Source Register'].filter(row => [row.title, row.dataset, row.institution, row.source_id]
    .some(value => value?.toLowerCase().includes(query.trim().toLowerCase())))
  const importCoverage = markets.map(market => {
    const years = dataset.years.filter(year => marketTrade(dataset, year, market).world)
    const ranked = years.filter(year => marketTrade(dataset, year, market).hasRanking)
    return { name: market.name, years: years.join(', ') || '—', ranked: ranked.join(', ') || '—' }
  })
  return <>
    <Panel title={dataset.kind === 'google-sheets' ? 'Google Sheets source' : 'Active workbook'} subtitle={`Annual trade coverage · ${period(dataset.years)}`}>
      <div className="workbook-card"><div><FileSpreadsheet size={25} aria-hidden="true" /><strong>{dataset.name}</strong></div>
        <div className="dataset-actions">
          {dataset.kind === 'google-sheets' && <a className="button" href={dataset.url} target="_blank" rel="noreferrer">Edit in Google Sheets</a>}
          <button className="button primary" onClick={async () => {
            const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            if (dataset.kind === 'xlsx') download(dataset.name, dataset.bytes, mime)
            else {
              const { xlsxSnapshot } = await import('./workbook.ts')
              download(`${dataset.name} - snapshot.xlsx`, xlsxSnapshot(dataset), mime)
            }
          }} type="button">
            <ArrowDownToLine size={17} />{dataset.kind === 'xlsx' ? 'Download dataset (.xlsx)' : 'Download snapshot (.xlsx)'}
          </button>
        </div></div>
      {dataset.kind === 'google-sheets' && <p className="body-note">The snapshot contains the latest validated values from the eleven tabs used by the dashboard.</p>}
      <p className="body-note">Use “Load another workbook” to refresh the dataset. The browser checks the sheets and fields before it switches to the new file.</p>
    </Panel>
    <div className="two-grid">
      <Panel title="Worksheets used">
        <DataTable label="Worksheets used" rows={sheetNames} rowKey={name => name} columns={[
          { label: 'Sheet', value: name => name }, { label: 'Purpose', value: name => coverage[name] },
          { label: 'Rows', numeric: true, value: name => dataset.tables[name].length },
        ]} />
      </Panel>
      <Panel title="Import coverage" subtitle="Market-reported · USD CIF">
        <DataTable label="Import coverage by market" rows={importCoverage} rowKey={row => row.name} columns={[
          { label: 'Market', value: row => row.name }, { label: 'Market totals', value: row => row.years },
          { label: 'Supplier ranks', value: row => row.ranked },
        ]} />
        <dl className="definitions">
          <div><dt>FOB and CIF</dt><dd>Ecuador reports export values FOB. Destinations report import values CIF, including freight and insurance.</dd></div>
          <div><dt>Destination HHI</dt><dd>Sum of squared FOB percentage shares for individually identified destinations. Shares use the full World denominator.</dd></div>
          <div><dt>Company coverage</dt><dd>The scenario uses sector FOB shares because destination-level Santa Priscila sales are unavailable in the project evidence.</dd></div>
        </dl>
      </Panel>
    </div>
    <Panel title="Source register" subtitle="Search by dataset, institution, title or source ID" tools={<label className="search">
      <Search size={16} /><input type="search" value={query} onChange={event => setQuery(event.target.value)}
        placeholder="Search sources" aria-label="Search sources" /></label>}>
      {sourceRows.length === 0 && <Notice>No sources match this search.</Notice>}
      <div className="source-grid">{sourceRows.map(row => <details className="disclosure" key={row.source_id}>
        <summary>{row.title ?? row.source_id} <span>{row.period}</span></summary>
        <div className="evidence-body">
          <p><strong>{row.dataset}</strong> · {row.institution}</p><p className="source-id">{row.source_id}</p>
          {row.query_parameters && <p className="query">{row.query_parameters}</p>}
          {row.limitations && <p className="microcopy">{row.limitations}</p>}
          <SourceNote dataset={dataset} ids={[row.source_id]}>{string(row.page_table_or_section)}</SourceNote>
        </div></details>)}</div>
    </Panel>
    <div className="two-grid">
      <Panel title="Data dictionary" subtitle="Field units, definitions and sources" className="reference-panel">
        <DataTable label="Data dictionary" rows={dataset.tables['Data Dictionary']} rowKey={row => `${row.variable_name}-${row.tables}`} columns={[
          { label: 'Field', value: row => row.variable_name, sort: row => row.variable_name }, { label: 'Definition', value: row => row.definition },
          { label: 'Unit', value: row => row.unit }, { label: 'Source', value: row => row.source },
          { label: 'Missing values', value: row => row.missing_treatment },
        ]} />
      </Panel>
      <Panel title="Audit and methodology" subtitle="Checks and recorded limitations" className="reference-panel">
        <DataTable label="Workbook audit and methodology" rows={dataset.tables.Audit} rowKey={row => row.audit_id} columns={[
          { label: 'Check', value: row => row.check }, { label: 'Scope', value: row => row.scope },
          { label: 'Status', value: row => row.status, sort: row => row.status }, { label: 'Finding', value: row => row.finding },
        ]} />
      </Panel>
    </div>
  </>
}
