import { Activity, CircleAlert, Download, Equal, FlaskConical, PackageOpen, TrendingUp } from 'lucide-react'
import { ScenarioChart } from './charts.tsx'
import { downloadCsv } from './download.ts'
import {
  affectedMarkets, declineCap, exact, nearBaseTolerance, num, pct, revenueState, scenario, scenarioChecks, signed,
  string, type Affected, type ScenarioInputs,
} from './model.ts'
import { DataTable, Notice, Panel, SourceNote, Stat, Switch, YearField } from './ui.tsx'
import type { Dataset } from './workbook.ts'

const states = { above: 'Above baseline', near: 'Near baseline', below: 'Below baseline', unavailable: 'Exposure unavailable' }
const options = Object.entries(affectedMarkets).map(([value, label]) => ({ value: value as Affected, label }))
const modelDefinition = 'Revenue is measured before costs. All additional volume is assumed sold at the same base destination mix. The affected markets use Ecuador’s sector FOB shares as a proxy for Santa Priscila. Prices elsewhere are held constant.'

function PriceCutComparison({ selected, indexAt, onSelect }: {
  selected: number; indexAt?: (decline: number) => number; onSelect: (decline: number) => void
}) {
  const examples = [0, 10, 20, 25].map(decline => ({ decline, change: indexAt ? indexAt(decline) - 100 : null }))
  const limit = Math.max(1, ...examples.map(row => Math.abs(row.change ?? 0)))
  return <div className="price-comparison" role="group" aria-label="Compare price cuts by revenue change">
    <div className="price-example-heading" aria-hidden="true"><span>Price cut</span><span>0%</span><span>Revenue change</span></div>
    {examples.map(({ decline, change }) => {
      const state = change == null ? 'unavailable' : revenueState(change)
      const width = Math.abs(change ?? 0) / limit * 50
      return <button type="button" className={`price-example ${state}`} key={decline} aria-pressed={selected === decline}
        aria-label={`${decline}%`} aria-description={change == null ? 'Revenue change unavailable' : `Revenue change ${signed(change)}%, ${states[state].toLowerCase()}`}
        title={change == null ? 'Revenue change unavailable' : `Revenue change ${exact(change, '%')}`}
        onClick={() => onSelect(decline)}>
        <span>{decline}%</span>
        <span className="price-example-track" aria-hidden="true">
          {change != null && <i style={{ width: `${width}%`, left: `${change < 0 ? 50 - width : 50}%` }} />}
        </span>
        <strong>{change == null ? '—' : `${signed(change)}%`}</strong>
      </button>
    })}
  </div>
}

export function ScenarioLab({ dataset, input, setInput }: {
  dataset: Dataset; input: ScenarioInputs; setInput: (input: ScenarioInputs) => void
}) {
  const result = scenario(dataset, input)
  const benchmark = scenarioChecks(dataset)
  const matching = benchmark.filter(row => row.matches).length
  const source = string(dataset.tables['Annual Trade'].find(row => row.year === input.year)?.shrimp_source_id)
  const status = states[result?.state ?? 'unavailable']
  const tone = result?.state === 'below' ? 'amber' : result?.state === 'above' ? 'lime' : 'blue'
  const movement = result ? `${signed(result.change)}%` : '—'
  const affected = input.affected === 'both' ? 'China and the United States' : input.affected === 'china' ? 'China' : 'the United States'
  const effect = result?.change
    ? `leaves revenue ${pct(Math.abs(result.change))} ${result.change > 0 ? 'above' : 'below'} its starting level`
    : 'leaves revenue unchanged'
  const maxGrowth = Math.max(100, Math.ceil(dataset.tables['Revenue Scenario'].reduce((max, row) => Math.max(max, row.volume_growth_g), 0) * 100))
  const change = (next: Partial<ScenarioInputs>) => setInput({ ...input, ...next })
  const chart = result ? <ScenarioChart decline={input.decline} breakEven={result.breakEven} index={result.index}
    indexAt={result.indexAt} maxDecline={declineCap} adverse={result.state === 'below'} /> : <Notice warning>The selected base year has missing FOB shares for these markets.</Notice>

  function save() {
    downloadCsv(`shrimp-scenario-${input.year}-${input.affected}.csv`, [
      ['base_year', 'affected_markets', 'volume_growth_pct', 'common_price_decline_pct', 'affected_export_fob_share_pct',
        'baseline_index', 'revenue_index_base_100', 'revenue_change_pct', 'break_even_price_decline_pct', 'revenue_status',
        'source_id', 'source_workbook'],
      [input.year, affectedMarkets[input.affected], input.growth, input.decline, result?.sharePct,
        100, result?.index, result?.change, result?.breakEven, status, source, dataset.name],
    ])
  }

  return <>
    <div className="stat-grid">
      <Stat label="Revenue index" value={num(result?.index)} unit="base 100" icon={<Activity size={17} />} tone={tone}
        title={exact(result?.index, 'index points')} detail={`${input.year} base year · ${status}`} />
      <Stat label="Revenue change" value={movement} icon={<TrendingUp size={17} />} tone={tone} title={exact(result?.change, '%')}
        detail={`${pct(input.decline, 1)} price decline · ${affectedMarkets[input.affected]}`} />
      <Stat label="Break-even price decline" value={pct(result?.breakEven)} icon={<Equal size={17} />}
        title={exact(result?.breakEven, '%')} detail={result?.thresholdNote ?? 'Affected FOB share unavailable.'} />
      <Stat label="Assumed volume growth" value={`${signed(input.growth, Number.isInteger(input.growth) ? 0 : 1)}%`} icon={<PackageOpen size={17} />}
        detail={`${input.year} destination mix · All volume sold`} />
    </div>
    <div className="scenario-grid">
      <Panel title="Scenario inputs" subtitle="Adjust the slider or select a price cut from the comparison." className="scenario-inputs">
        <YearField label="Scenario base year" year={input.year} years={dataset.years} onChange={year => change({ year })} />
        <div className="parameter">
          <label htmlFor="volume-growth">Volume growth</label>
          <div className="number-field"><input id="volume-growth" type="number" min="-100" max={maxGrowth} step="any" value={input.growth}
            onChange={event => {
              const value = event.target.valueAsNumber
              if (Number.isFinite(value)) change({ growth: Math.max(-100, Math.min(maxGrowth, value)) })
            }} /><span>%</span></div>
        </div>
        <div className="scenario-shock">
          <div className="parameter">
            <label htmlFor="price-decline">Price decline</label>
            <div className="number-field"><input aria-label="Price decline percentage" type="number" min="0" max={declineCap} step="any" value={input.decline}
              onChange={event => {
                const value = event.target.valueAsNumber
                if (Number.isFinite(value)) change({ decline: Math.max(0, Math.min(declineCap, value)) })
              }} /><span>%</span></div>
          </div>
          <input id="price-decline" className={`slider ${tone}`} type="range" min="0" max={declineCap} step=".1" value={input.decline}
            aria-valuetext={pct(input.decline, 1)} onChange={event => change({ decline: Number(event.target.value) })} />
          <div className="range-ends"><span>0%</span><span>{declineCap}%</span></div>
        </div>
        <fieldset className="affected"><legend>Affected markets</legend>
          <Switch label="Affected markets" value={input.affected} options={options} onChange={affected => change({ affected })} />
        </fieldset>
        <div className="exposure"><span>Exposed share of Ecuador’s exports</span><strong title={exact(result?.sharePct, '%')}>{pct(result?.sharePct)}</strong></div>
        <PriceCutComparison selected={input.decline} indexAt={result?.indexAt} onSelect={decline => change({ decline })} />
        <button type="button" className="button" onClick={save} disabled={!result}><Download size={15} />Download filtered data (.csv)</button>
      </Panel>
      <Panel title="Revenue sensitivity" subtitle={`Revenue index · ${input.year} base · ${affectedMarkets[input.affected]}`}
        className={`sensitivity ${tone}`} details={<>
          {chart}
          {result && <DataTable label="Current scenario results" rows={[{ ...result, ...input }]} rowKey={row => row.year} columns={[
            { label: 'Base year', value: row => row.year }, { label: 'Volume growth', value: row => exact(row.growth, '%'), numeric: true },
            { label: 'Share exposed', value: row => exact(row.sharePct, '%'), numeric: true },
            { label: 'Price decline', value: row => exact(row.decline, '%'), numeric: true },
            { label: 'Index', value: row => exact(row.index, ''), numeric: true },
            { label: 'Break-even', value: row => exact(row.breakEven, '%'), numeric: true },
          ]} />}
          <SourceNote dataset={dataset} ids={[source]}>{modelDefinition} Formula and benchmark inputs are documented in Revenue Scenario.</SourceNote>
        </>}>
        {chart}
        <div className={`scenario-interpretation ${tone}`} aria-live="polite">
          <span className="status-icon">{result?.state === 'below' ? <CircleAlert size={21} /> : <FlaskConical size={21} />}</span>
          <div><strong>{status}</strong>
            <p>{result ? `With the ${input.year} export mix and ${signed(input.growth, 1)}% volume growth, a ${pct(input.decline, 1)} price cut in ${affected} ${effect}.`
              : 'Choose a base year with data for the affected markets.'}</p></div>
        </div>
      </Panel>
    </div>
    <div className="two-grid">
      <Panel title="Model assumptions" subtitle="Hypothetical Santa Priscila case · Revenue before costs">
        <div className="formula"><code>R₁ / R₀ = (1 + g) × (1 − s × d)</code><code>d* = g / [(1 + g) × s]</code></div>
        <p className="body-note">{modelDefinition}</p>
        <p className="body-note">g is volume growth, s is the combined FOB share of the affected markets and d is the same price decline in each affected market. Inputs enter the formula as decimals. “Near baseline” covers changes within ±{nearBaseTolerance} percentage points of zero.</p>
      </Panel>
      <Panel title="Report scenario checks" subtitle={`${matching} of ${benchmark.length} workbook results reproduced`}>
        {matching < benchmark.length && <Notice warning>Some workbook benchmarks differ from the formula or annual trade shares.</Notice>}
        <DataTable label="Workbook scenario reproduction" rows={benchmark} rowKey={entry => `${entry.row.base_year}-${entry.row.price_decline_d}-${entry.row.volume_growth_g}`} columns={[
          { label: 'Base year', value: entry => entry.row.base_year },
          { label: 'Price decline', value: entry => pct(entry.row.price_decline_d * 100), numeric: true },
          { label: 'Workbook index', value: entry => num(entry.row.final_revenue_index), numeric: true },
          { label: 'Calculated index', value: entry => num(entry.index), numeric: true },
          { label: 'Check', value: entry => <span className={entry.matches ? 'text-lime' : 'text-amber'}>{entry.matches ? 'Match' : 'Review'}</span> },
        ]} />
      </Panel>
    </div>
  </>
}
