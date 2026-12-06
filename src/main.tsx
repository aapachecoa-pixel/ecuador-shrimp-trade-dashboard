import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity, ArrowLeftRight, Database, FileSpreadsheet, FlaskConical, LayoutDashboard, RotateCcw, Upload, Waves,
} from 'lucide-react'
import '@fontsource-variable/geist'
import { MacroRisk, Sources, type MacroMode } from './evidence.tsx'
import { LiveDataControl } from './live-data.tsx'
import { OverviewContext } from './overview-context.tsx'
import { initialScenario, initialTradeYear, markets, period, type ScenarioInputs } from './model.ts'
import { ScenarioLab } from './scenario.tsx'
import { Overview, Trade, type RankMode } from './trade.tsx'
import { FullscreenControl, Notice, YearField } from './ui.tsx'
import { useGoogleSheets } from './use-google-sheets.ts'
import type { Dataset, LiveDataset } from './workbook.ts'
import './style.css'

const defaultFile = 'Ecuador_Shrimp_Master_Dataset_2022-2025.xlsx'
const workbookUrl = `${import.meta.env.BASE_URL}data/${defaultFile}`
const views = [
  { id: 'overview', name: 'Overview', icon: LayoutDashboard, description: 'Export concentration and price exposure | Santa Priscila case' },
  { id: 'trade', name: 'Trade & Partners', icon: ArrowLeftRight, description: 'Compare Ecuador’s export destinations with importer-reported supplier positions.' },
  { id: 'macro', name: 'Macro & Risk', icon: Activity, description: 'Track demand, exchange rates and import unit values in key markets.' },
  { id: 'scenario', name: 'Scenario Lab', icon: FlaskConical, description: 'See how far prices could fall before a hypothetical volume increase loses its revenue gain.' },
  { id: 'sources', name: 'Data & Sources', icon: Database, description: 'Inspect coverage, definitions and the original extraction parameters.' },
] as const
type View = (typeof views)[number]['id']

function currentView(): View {
  const id = window.location.hash.replace(/^#\/?/, '')
  return views.find(view => view.id === id)?.id ?? 'overview'
}

function App() {
  const [view, setView] = useState(currentView)
  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [year, setYear] = useState<number | null>(null)
  const [market, setMarket] = useState<(typeof markets)[number]>(markets[0])
  const [rankMode, setRankMode] = useState<RankMode>('value')
  const [macroMode, setMacroMode] = useState<MacroMode>('gdp')
  const [input, setInput] = useState<ScenarioInputs | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const currentLoad = useRef(0)
  const initialLoad = useRef<AbortController | null>(null)
  const activeDataset = useRef<Dataset | null>(null)
  const pageTitle = useRef<HTMLHeadingElement>(null)
  const previousView = useRef(view)
  const activeView = views.find(item => item.id === view)!

  function reset(next: Dataset) {
    setYear(initialTradeYear(next))
    setMarket(markets[0])
    setRankMode('value')
    setMacroMode('gdp')
    setInput(initialScenario(next))
    setRevision(value => value + 1)
  }

  function activate(next: Dataset) {
    activeDataset.current = next
    setDataset(next)
    reset(next)
  }

  function applySheet(next: LiveDataset) {
    if (initialLoad.current) {
      initialLoad.current.abort()
      initialLoad.current = null
      setLoading(false)
    }
    setError('')
    const previous = activeDataset.current
    activeDataset.current = next
    const newDefaults = initialScenario(next)
    const previousDefaults = previous ? initialScenario(previous) : null
    setDataset(next)
    setYear(current => current != null && next.years.includes(current) ? current : initialTradeYear(next))
    setInput(current => current ? {
      ...current,
      year: next.years.includes(current.year) ? current.year : newDefaults.year,
      growth: current.growth === previousDefaults?.growth ? newDefaults.growth : current.growth,
    } : newDefaults)
  }

  const sheetSync = useGoogleSheets(applySheet)

  useEffect(() => {
    const controller = new AbortController()
    initialLoad.current = controller
    const attempt = ++currentLoad.current
    async function load() {
      try {
        const response = await fetch(workbookUrl, { signal: controller.signal })
        if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
          throw new Error('The project workbook was not found. Select an .xlsx workbook to begin.')
        }
        const bytes = await response.arrayBuffer()
        const { parseWorkbook } = await import('./workbook.ts')
        if (attempt === currentLoad.current && !controller.signal.aborted) activate(parseWorkbook(bytes, defaultFile))
      } catch (failure) {
        if (attempt === currentLoad.current && !controller.signal.aborted) {
          const message = failure instanceof TypeError ? 'The project workbook could not be fetched. Select an .xlsx workbook to begin.'
            : failure instanceof Error ? failure.message : 'The project workbook could not be loaded.'
          setError(message)
        }
      } finally {
        if (initialLoad.current === controller) initialLoad.current = null
        if (attempt === currentLoad.current && !controller.signal.aborted) setLoading(false)
      }
    }
    void load()
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const changeView = () => setView(currentView())
    window.addEventListener('hashchange', changeView)
    return () => window.removeEventListener('hashchange', changeView)
  }, [])

  useEffect(() => {
    if (previousView.current === view) return
    previousView.current = view
    window.scrollTo({ top: 0, behavior: 'instant' })
    pageTitle.current?.focus({ preventScroll: true })
  }, [view])

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    initialLoad.current?.abort()
    initialLoad.current = null
    const attempt = ++currentLoad.current
    setLoading(true)
    setError('')
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx')) throw new Error('Select a file with the .xlsx extension.')
      const bytes = await file.arrayBuffer()
      const { parseWorkbook } = await import('./workbook.ts')
      if (attempt === currentLoad.current) {
        const next = parseWorkbook(bytes, file.name)
        sheetSync.disconnect()
        activate(next)
      }
    } catch (failure) {
      if (attempt === currentLoad.current) setError(failure instanceof Error ? failure.message : 'The selected workbook could not be read.')
    } finally {
      if (attempt === currentLoad.current) setLoading(false)
    }
  }

  function selectMarket(code: number) {
    const selected = markets.find(item => item.code === code)
    if (selected) {
      setMarket(selected)
      if (view !== 'trade') window.location.hash = '/trade'
    }
  }

  const tradeProps = dataset && year != null ? { dataset, year, rankMode, setRankMode, selectMarket } : null
  const canSelectYear = ['overview', 'trade', 'macro'].includes(view)
  return <>
    <a className="skip" href="#main-content" onClick={event => {
      event.preventDefault()
      pageTitle.current?.focus()
    }}>Skip to content</a>
    <div className="workspace">
      <header className="masthead">
        <div className="masthead-inner">
          <a className="brand" href="#/overview" aria-label="Ecuador Shrimp Trade Dashboard home">
            <span className="brand-mark"><Waves size={23} strokeWidth={2} aria-hidden="true" /></span>
            <strong>Ecuador Shrimp <small>Trade Dashboard</small></strong>
          </a>
          <nav className="desktop-nav" aria-label="Dashboard views">
            {views.map(item => <a key={item.id} href={`#/${item.id}`} aria-current={view === item.id ? 'page' : undefined}>
              <item.icon size={16} strokeWidth={1.8} aria-hidden="true" />{item.name}
            </a>)}
          </nav>
          <label className="mobile-nav"><span className="sr-only">Dashboard view</span>
            <select value={view} onChange={event => { window.location.hash = `/${event.target.value}` }}>
              {views.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
            </select>
          </label>
          <input ref={fileInput} id="workbook-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only" tabIndex={-1} aria-label="Select workbook file" onChange={chooseFile} />
          <div className="masthead-actions">
            <FullscreenControl />
            <button className="button load-button" type="button" onClick={() => fileInput.current?.click()}>
              <Upload size={15} aria-hidden="true" />{dataset ? 'Load another workbook' : 'Load workbook'}
            </button>
          </div>
        </div>
      </header>
      <main id="main-content" className="main">
        <div className="view-head">
          <div><h1 ref={pageTitle} tabIndex={-1}>{activeView.name}</h1><p>{activeView.description}</p></div>
          <div className="view-context">
            <div className="source-line">
              <div className="active-file" role="status" title={dataset?.name}>
                <FileSpreadsheet size={15} aria-hidden="true" />
                <span>{loading ? 'Reading workbook…' : dataset ? dataset.name : 'No active workbook'}</span>
              </div>
              <LiveDataControl sync={sheetSync} />
            </div>
            {dataset && year != null && <div className="filters">
              {canSelectYear && <YearField label="Trade year" years={dataset.years} year={year} onChange={setYear} />}
              <button className="button reset" type="button" onClick={() => reset(dataset)}><RotateCcw size={15} aria-hidden="true" />Reset filters</button>
            </div>}
          </div>
        </div>
        {error && <div className="load-error" role="alert"><Notice warning>
          <strong>Workbook could not be loaded.</strong><p>{error}{dataset && ' The last valid workbook is still active.'}</p>
        </Notice></div>}
        {loading && !dataset && <div className="loading-grid" aria-hidden="true"><i /><i /><i /><i /><i /></div>}
        {!loading && !dataset && <section className="card workbook-empty">
          <FileSpreadsheet size={36} aria-hidden="true" /><h2>Choose the project workbook</h2>
          <p>Load the master workbook to see annual trade, market coverage and the revenue simulator.</p>
          <button className="button primary" type="button" onClick={() => fileInput.current?.click()}><Upload size={16} />Select .xlsx file</button>
        </section>}
        {dataset && tradeProps && input && <div className="view-content" key={`${view}-${revision}`}>
          {view === 'overview' && <><Overview {...tradeProps} setYear={setYear} /><OverviewContext /></>}
          {view === 'trade' && <Trade {...tradeProps} market={market} setYear={setYear} />}
          {view === 'macro' && <MacroRisk dataset={dataset} year={tradeProps.year} mode={macroMode} setMode={setMacroMode} />}
          {view === 'scenario' && <ScenarioLab dataset={dataset} input={input} setInput={setInput} />}
          {view === 'sources' && <Sources dataset={dataset} />}
        </div>}
        <footer className="main-footer"><span>Frozen shrimp and prawns · HS 030617{dataset ? ` · ${period(dataset.years)}` : ''}</span><a href="#/sources">Data & Sources</a></footer>
      </main>
    </div>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
