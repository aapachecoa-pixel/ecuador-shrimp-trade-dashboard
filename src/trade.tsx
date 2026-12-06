import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, ChartNoAxesCombined, Compass, Download, Gauge, Globe2, Lightbulb, Network, PackageOpen } from 'lucide-react'
import { Composition, MixHistory, Ranking, TrendChart } from './charts.tsx'
import { downloadCsv } from './download.ts'
import {
  annualMetrics, destinationMix, destinations, exact, marketColor, markets, marketTrade, missing, num, numeric, otherColor, pct,
  period, signed, sourceLabel, string, usd, type Market, type Partner,
} from './model.ts'
import { DataTable, Notice, Panel, SourceLink, SourceNote, Stat, Switch, type TableColumn } from './ui.tsx'
import type { Dataset } from './workbook.ts'

export type RankMode = 'value' | 'share'
type TradeProps = {
  dataset: Dataset; year: number; rankMode: RankMode; setRankMode: (value: RankMode) => void;
}
const rankOptions = [{ value: 'value', label: 'USD FOB' }, { value: 'share', label: 'Share' }] as const
const comparisonOptions = [{ value: 'all', label: 'All three' }, { value: 'selected', label: 'Selected market' }] as const
const fobDefinition = 'Share of Ecuador’s exports uses Ecuador’s worldwide HS 030617 export value in USD FOB as the denominator.'
const cifDefinition = 'Ecuador’s share of market imports uses the selected market’s imports from all suppliers in USD CIF as the denominator.'
const partnerDefinition = 'Rankings include individually identified partners. World and residual categories are excluded from ranks.'

function PartnerTable({ dataset, rows, basis, label }: { dataset: Dataset; rows: Partner[]; basis: 'FOB' | 'CIF'; label: string }) {
  const columns: TableColumn<Partner>[] = [
    { label: 'Rank', value: row => row.rank ?? '—', sort: row => row.rank, numeric: true },
    { label: 'Partner', value: row => row.name, sort: row => row.name },
    { label: `USD ${basis}`, value: row => row.amount == null ? '—' : num(row.amount, 3), sort: row => row.amount, numeric: true },
    { label: 'Share (%)', value: row => <span title={exact(row.share, '%')}>{pct(row.share)}</span>, sort: row => row.share, numeric: true },
    { label: 'Source', value: row => <SourceLink dataset={dataset} id={row.source} />, sort: row => sourceLabel(dataset, row.source) },
  ]
  return <DataTable label={label} rows={rows} columns={columns} rowKey={row => row.code} />
}

function Managerial({ dataset, year }: { dataset: Dataset; year: number }) {
  const { row, previous, growth, cr2Change } = annualMetrics(dataset, year)
  const happened = growth == null ? `Ecuador exported ${usd(row.world_shrimp_export_fob_usd)} FOB in ${year}. Prior-year export value is unavailable.`
    : `Export value ${growth > 0 ? 'rose' : growth < 0 ? 'fell' : 'was steady'} ${pct(Math.abs(growth))} year over year${cr2Change == null ? '.' : `, and the China + U.S. share ${cr2Change < 0 ? 'fell' : cr2Change > 0 ? 'rose' : 'changed by'} ${num(Math.abs(cr2Change))} percentage points.`}`
  return <Panel title="Managerial takeaway" className="takeaway" tools={<span className="takeaway-icon"><Lightbulb size={17} aria-hidden="true" /></span>}>
    <dl className="takeaway-list">
      <div><dt>What changed</dt><dd>{happened}</dd></div>
      <div><dt>Why it matters</dt><dd>{row.cr2_pct == null ? 'The joint share is unavailable for this year.'
        : `China and the U.S. accounted for ${pct(row.cr2_pct)} of ${year} sector FOB receipts${previous && cr2Change != null && cr2Change < 0 ? ', even after the decline' : ''}. A common price cut reaches both markets.`}</dd></div>
      <div><dt>Management action</dt><dd>Stage Santa Priscila’s expansion around confirmed orders and margin per kg. Screen Spain with buyers and cold-chain quotes.</dd></div>
    </dl>
    <a className="text-action" href="#/scenario">Open Scenario Lab <ArrowUpRight size={15} aria-hidden="true" /></a>
  </Panel>
}

export function Overview({ dataset, year, setYear, rankMode, setRankMode, selectMarket }: TradeProps & {
  setYear: (year: number) => void; selectMarket: (code: number) => void;
}) {
  const { row, previous, growth, priorGrowth, cr2Change, hhiChange } = annualMetrics(dataset, year)
  const annual = dataset.tables['Annual Trade']
  const title = `Ecuador’s frozen shrimp exports, ${period(dataset.years)}`
  const exportSources = annual.map(item => string(item.shrimp_source_id))
  const plot = <TrendChart label={title} unit="USD FOB" xTicks={dataset.years} selected={year} onSelect={setYear} areaFill
    formatY={value => `$${num(value / 1e9, 1)}B`}
    series={[{ name: 'Ecuador exports · USD FOB', color: markets[0].color, points: annual.map(item => ({ x: item.year, y: item.world_shrimp_export_fob_usd })) }]} />
  const mixRows = annual.map(destinationMix).sort((a, b) => a.year - b.year)
  const mix = destinationMix(row)
  const firstComparable = mixRows.find(item => item.joint != null)
  const jointChange = mix.joint != null && firstComparable?.joint != null && firstComparable.year < year
    ? mix.joint - firstComparable.joint : null
  const ranking = destinations(dataset, year).slice(0, 5)
  const source = string(row.shrimp_source_id)
  const breadth = numeric(row.individual_destination_count)

  return <>
    <div className="stat-grid">
      <Stat label="Ecuador shrimp exports" icon={<Globe2 size={17} />} value={usd(row.world_shrimp_export_fob_usd)}
        unit="USD FOB" title={exact(row.world_shrimp_export_fob_usd, 'USD FOB')}
        detail={<><span>{year}</span>{previous && <> <span className="dot-separator">·</span> {usd(previous.world_shrimp_export_fob_usd)} in {previous.year}</>}</>} />
      <Stat label="Year-over-year export growth" icon={<ChartNoAxesCombined size={17} />}
        value={growth == null ? '—' : `${signed(growth)}%`} tone={growth == null ? undefined : growth < 0 ? 'amber' : 'lime'} title={exact(growth, '%')}
        detail={<><span>{year}</span> <span className="dot-separator">·</span> {priorGrowth == null ? growth == null ? 'Prior year unavailable' : `vs. ${year - 1}` : `${signed(priorGrowth)}% in ${year - 1}`}</>} />
      <Stat label="China + U.S. share" icon={<Network size={17} />} value={pct(row.cr2_pct)} tone="blue" title={exact(row.cr2_pct, '%')}
        detail={<><span>{year}</span>{cr2Change != null && <> <span className="dot-separator">·</span> <span className="delta">{cr2Change < 0 ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}{signed(cr2Change)} pp vs. {year - 1}</span></>}</>} />
      <Stat label="Destination HHI" icon={<Gauge size={17} />} value={num(row.destination_hhi, 0)} unit="points"
        title={exact(row.destination_hhi, 'HHI points')}
        detail={<><span>{year}</span>{hhiChange != null && <> <span className="dot-separator">·</span> {signed(hhiChange, 0)} points vs. {year - 1}</>}</>} />
    </div>
    <div className="overview-grid">
      <Panel title={title} subtitle="Current USD FOB · Select a point to explore that year." className="export-trend"
        details={<>{plot}<DataTable label="Annual Ecuador export values" rows={annual} rowKey={item => item.year} columns={[
          { label: 'Year', value: item => item.year }, { label: 'Export value (USD FOB)', numeric: true, value: item => exact(item.world_shrimp_export_fob_usd, 'USD FOB') },
        ]} /><SourceNote dataset={dataset} ids={exportSources}>World FOB total reported by Ecuador for frozen shrimp and prawns, HS 030617.</SourceNote></>}>
        {plot}
        <div className="chart-foot"><span>HS 030617</span><span>Source <SourceLink dataset={dataset} id={source} /></span></div>
      </Panel>
      <Panel title="Destination mix by year" subtitle="Share of Ecuador’s exports · USD FOB" className="mix-panel"
        details={<>
          <Composition row={mix} />
          <DataTable label="Historical destination shares" rows={mixRows} rowKey={item => item.year} columns={[
            { label: 'Year', value: item => item.year },
            { label: 'China', numeric: true, value: item => exact(item.china, '%') },
            { label: 'United States', numeric: true, value: item => exact(item.us, '%') },
            { label: 'Other', numeric: true, value: item => exact(item.other, '%') },
            { label: 'China + U.S.', numeric: true, value: item => exact(item.joint, '%') },
          ]} />
          <SourceNote dataset={dataset} ids={exportSources}>{fobDefinition} Other destinations includes all destinations outside China and the United States, including unspecified destinations. A lower HHI means exports are less concentrated.</SourceNote>
        </>}>
        <MixHistory rows={mixRows} selected={mix} onSelect={setYear} />
        {jointChange != null && firstComparable && <p className="chart-insight">China + U.S. share {jointChange === 0 ? 'held steady'
          : <>{jointChange < 0 ? 'fell' : 'rose'} <strong>{num(Math.abs(jointChange))} percentage points</strong></>} from {firstComparable.year} to {year}.</p>}
      </Panel>
      <Panel title="Top export destinations" subtitle={`Individual buyers · ${year}`}
        tools={<Switch label="Destination ranking metric" value={rankMode} onChange={setRankMode} options={rankOptions} />}
        details={<><Ranking rows={ranking} mode={rankMode} basis="FOB" color={marketColor} />
          <PartnerTable dataset={dataset} rows={ranking} basis="FOB" label="Top five export destinations" />
          <SourceNote dataset={dataset} ids={[source]}>{partnerDefinition} {fobDefinition}</SourceNote></>}>
        <Ranking rows={ranking} mode={rankMode} basis="FOB" color={marketColor} onSelect={selectMarket} />
        <div className="chart-foot"><span>{breadth == null ? 'Individual destinations' : `Top ${ranking.length} of ${breadth} individual destinations`}</span>
          <a className="text-action" href="#/trade">View trade data <ArrowUpRight size={14} /></a></div>
      </Panel>
      <Managerial dataset={dataset} year={year} />
    </div>
  </>
}

export function Trade({ dataset, year, setYear, rankMode, setRankMode, market, selectMarket }: TradeProps & {
  market: Market; selectMarket: (code: number) => void; setYear: (year: number) => void;
}) {
  const [comparisonMode, setComparisonMode] = useState<'all' | 'selected'>('all')
  const exports = destinations(dataset, year)
  const data = marketTrade(dataset, year, market)
  const exportSource = data.destination?.source ?? string(annualMetrics(dataset, year).row.shrimp_source_id)
  const importSource = string(data.world?.source_id ?? data.ecuador?.source_id)
  const supplierRows = data.ranked.slice(0, 5)
  const comparison = dataset.tables['Markets 2025'].filter(row => markets.some(entry => entry.code === row.reporter_code))
    .sort((a, b) => a.year - b.year || markets.findIndex(entry => entry.code === a.reporter_code) - markets.findIndex(entry => entry.code === b.reporter_code))
  const visibleMarkets = comparisonMode === 'all' ? markets : [market]
  const trendTitle = comparisonMode === 'all' ? 'Ecuador’s exports by market' : `Ecuador’s exports to ${market.name}`
  const exportSeries = dataset.years.flatMap(value => {
    const rows = destinations(dataset, value)
    return visibleMarkets.map(entry => ({
      year: value, market: entry, destination: rows.find(row => row.code === entry.code),
    }))
  })
  const exportTrend = <TrendChart label={trendTitle} unit="USD FOB" xTicks={dataset.years} selected={year} onSelect={setYear}
    formatY={usd} zeroBaseline series={visibleMarkets.map(entry => ({
      name: entry.name, color: entry.color, featured: entry.code === market.code, dashed: entry.code === 842,
      points: exportSeries.filter(row => row.market.code === entry.code).map(row => ({ x: row.year, y: row.destination?.amount ?? null })),
    }))} />
  function save() {
    const importRows = dataset.tables.Imports.filter(row => row.year === year && row.reporter_code === market.code)
    const rankedCodes = new Set(data.ranked.map(row => row.code))
    downloadCsv(`shrimp-trade-${market.code}-${year}.csv`, [
      ['year', 'perspective', 'selected_market_code', 'selected_market', 'partner_code', 'partner', 'partner_kind', 'value', 'value_unit',
        'share_pct', 'share_denominator', 'rank', 'net_weight_kg', 'import_unit_value_cif_usd_per_kg', 'source_id', 'source'],
      ...exports.map(row => [year, 'Ecuador exports', market.code, market.name, row.code, row.name, 'individual', row.amount, 'USD FOB',
        row.share, 'Ecuador world exports', row.rank, null, null, row.source, sourceLabel(dataset, row.source)]),
      ...importRows.filter(row => row.partner_code === 0 || row.partner_code === 218 || rankedCodes.has(row.partner_code)).map(row =>
        [year, 'Market imports', market.code, market.name, row.partner_code, row.partner_name, row.partner_kind,
          row.cif_usd, 'USD CIF', row.import_cif_share_pct, 'Market world imports', row.supplier_rank,
          row.net_weight_kg, row.cif_unit_value_usd_per_kg, string(row.source_id), sourceLabel(dataset, string(row.source_id))]),
    ])
  }

  return <>
    <div className="view-tools">
      <Switch label="Select a market" value={String(market.code)} options={markets.map(item => ({ value: String(item.code), label: item.name }))}
        onChange={value => selectMarket(Number(value))} />
      <button type="button" className="button" onClick={save}><Download size={16} />Download filtered data (.csv)</button>
    </div>
    <div className="stat-grid trade-stats">
      <Stat label="Ecuador exports to market" value={usd(data.destination?.amount)} unit="USD FOB" icon={<PackageOpen size={17} />}
        title={exact(data.destination?.amount, 'USD FOB')} detail={data.destination ? `${year} · ${pct(data.destination.share)} of Ecuador’s exports` : missing} />
      <Stat label="Total market imports" value={usd(data.world?.cif_usd)} unit="USD CIF" icon={<Globe2 size={17} />}
        title={exact(data.world?.cif_usd, 'USD CIF')} detail={data.world ? `${year} · All suppliers` : missing} />
      <Stat label="Market imports from Ecuador" value={usd(data.ecuador?.cif_usd)} unit="USD CIF" icon={<PackageOpen size={17} />}
        title={exact(data.ecuador?.cif_usd, 'USD CIF')} detail={data.ecuador ? `${year} · ${num(data.ecuador.net_weight_kg, 0)} kg` : missing} />
      <Stat label="Ecuador’s share of market imports" value={pct(data.ecuador?.import_cif_share_pct)} tone="lime" icon={<Compass size={17} />}
        detail={data.ecuador ? `${year} · ${data.ecuador.supplier_rank == null ? 'Supplier rank unavailable' : `#${data.ecuador.supplier_rank} supplier`}` : missing} />
    </div>
    <div className="two-grid">
      <Panel title="Ecuador’s export destinations" subtitle={`Top individual destinations · ${year}`}
        tools={<Switch label="Destination ranking metric" value={rankMode} onChange={setRankMode} options={rankOptions} />}
        details={<><Ranking rows={exports.slice(0, 5)} mode={rankMode} basis="FOB" color={marketColor} />
          <PartnerTable dataset={dataset} rows={exports} basis="FOB" label="All individual export destinations" />
          <SourceNote dataset={dataset} ids={[exportSource]}>{fobDefinition} {partnerDefinition}</SourceNote></>}>
        <Ranking rows={exports.slice(0, 5)} mode={rankMode} basis="FOB" color={marketColor} onSelect={selectMarket} />
        <p className="microcopy">{fobDefinition}</p>
      </Panel>
      <Panel title={`${market.name}’s import suppliers`} subtitle={`Top individual suppliers · ${year} · USD CIF`}
        details={data.hasRanking ? <><Ranking rows={supplierRows} mode="value" basis="CIF" color={code => code === 218 ? markets[0].color : otherColor} />
          <PartnerTable dataset={dataset} rows={data.ranked} basis="CIF" label={`All ranked suppliers to ${market.name}`} />
          <SourceNote dataset={dataset} ids={[importSource]}>{cifDefinition} {partnerDefinition}</SourceNote></> : undefined}>
        {data.hasRanking ? <Ranking rows={supplierRows} mode="value" basis="CIF" color={code => code === 218 ? markets[0].color : otherColor} />
          : <Notice warning><strong>{missing}</strong><p>{data.world && data.ecuador ? 'The workbook includes World and Ecuador import totals for this market-year. The complete supplier ranking is outside its coverage.'
            : 'The workbook has no market import coverage for this selection.'}</p></Notice>}
        <p className="microcopy">{cifDefinition}</p>
      </Panel>
      <Panel title={trendTitle} subtitle="Ecuador-reported USD FOB · Select a point to change the year."
        tools={<Switch label="Export trend scope" value={comparisonMode} options={comparisonOptions} onChange={setComparisonMode} />} details={<>
        {exportTrend}
        <DataTable label={trendTitle} rows={exportSeries} rowKey={row => `${row.year}-${row.market.code}`} columns={[
          { label: 'Year', value: row => row.year }, { label: 'Export value (USD FOB)', value: row => exact(row.destination?.amount, 'USD FOB'), numeric: true },
          { label: 'Market', value: row => row.market.name },
          { label: 'Share of Ecuador’s exports', value: row => pct(row.destination?.share), numeric: true },
        ]} />
        <SourceNote dataset={dataset} ids={exportSeries.map(row => row.destination?.source ?? '')}>{fobDefinition}</SourceNote>
      </>}>{exportTrend}
        {comparisonMode === 'all' && <p className="microcopy">The thicker line marks {market.name}, the active market filter.</p>}
      </Panel>
      <Panel title="Ranked export records" subtitle={`Sort the individual destination rows · ${year} · USD FOB`} className="trade-table">
        <PartnerTable dataset={dataset} rows={exports} basis="FOB" label="Ranked export records" />
      </Panel>
    </div>
    <Panel title="Import market comparison" subtitle={`Importer-reported values · ${period(comparison.map(row => row.year))} · USD CIF`}>
      <DataTable label="Import market comparison" rows={comparison} rowKey={row => `${row.reporter_code}-${row.year}`} columns={[
        { label: 'Market', value: row => markets.find(entry => entry.code === row.reporter_code)?.name },
        { label: 'Year', value: row => row.year, numeric: true },
        { label: 'World imports', value: row => <span title={exact(row.market_world_import_value_usd, 'USD CIF')}>{usd(row.market_world_import_value_usd)}</span>, sort: row => row.market_world_import_value_usd, numeric: true },
        { label: 'From Ecuador', value: row => usd(row.ecuador_import_value_usd), sort: row => row.ecuador_import_value_usd, numeric: true },
        { label: 'Ecuador share', value: row => pct(row.ecuador_import_value_share_pct), sort: row => row.ecuador_import_value_share_pct, numeric: true },
        { label: 'Ecuador rank', value: row => row.ecuador_supplier_rank == null ? '—' : `#${row.ecuador_supplier_rank}`, numeric: true },
        { label: 'Top three suppliers', value: row => row.top_three_suppliers?.split(';').join(', ') ?? '—' },
        { label: 'Source', value: row => <SourceLink dataset={dataset} id={string(row.source_id)} /> },
      ]} />
      <SourceNote dataset={dataset} ids={[]}>{cifDefinition} {fobDefinition}</SourceNote>
      <Notice><strong>Spain · diversification screening</strong><p>Validate buyer commitments, achievable volumes and product specifications, and cold-chain costs before allocating incremental capacity.</p></Notice>
    </Panel>
  </>
}
