import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { read, utils, write } from 'xlsx'
import { toCsv } from '../src/download.ts'
import { annualMetrics, destinations, initialScenario, marketTrade, markets, scenario, scenarioChecks } from '../src/model.ts'
import { parseWorkbook } from '../src/workbook.ts'

const name = 'Ecuador_Shrimp_Master_Dataset_2022-2025.xlsx'
const original = readFileSync(new URL(`../public/data/${name}`, import.meta.url))
const dataset = parseWorkbook(Uint8Array.from(original).buffer, name)
const near = (value: number | null | undefined, target: number, tolerance = .006) => {
  assert.ok(value != null && Math.abs(value - target) <= tolerance, `${value} was expected to be near ${target}`)
}

test('annual trade, China + U.S. concentration and HHI use the real workbook', () => {
  assert.deepEqual(dataset.years, [2022, 2023, 2024, 2025])
  const a = annualMetrics(dataset, 2025)
  const b = annualMetrics(dataset, 2022)
  near(a.row.world_shrimp_export_fob_usd / 1e9, 8.21)
  near(a.previous!.world_shrimp_export_fob_usd / 1e9, 6.23)
  near(a.growth, 31.65)
  near(b.row.cr2_pct, 74.09)
  near(a.row.cr2_pct, 65.12)
  near(b.row.destination_hhi, 3425, .5)
  near(a.row.destination_hhi, 2380, .5)
  near(a.cr2Change, -3.24)
  assert.equal(b.growth, null)
  assert.ok(destinations(dataset, 2025).every(row => row.code !== 0 && row.rank != null))
})

test('common price shock, alternate base year, and single-market exposure', () => {
  const defaults = initialScenario(dataset)
  assert.deepEqual(defaults, { year: 2025, growth: 15, decline: 10, affected: 'both' })
  near(scenario(dataset, defaults)?.change, 7.51)
  near(scenario(dataset, defaults)?.breakEven, 20.03)
  near(scenario(dataset, { ...defaults, decline: 20 })?.change, .02)
  assert.equal(scenario(dataset, { ...defaults, decline: 20 })?.state, 'near')
  near(scenario(dataset, { ...defaults, decline: 25 })?.change, -3.72)
  assert.equal(scenario(dataset, { ...defaults, decline: 25 })?.state, 'below')
  near(scenario(dataset, { ...defaults, year: 2022 })?.breakEven, 17.60)
  near(scenario(dataset, { ...defaults, decline: 20, affected: 'china' })?.change, 5.44)
  near(scenario(dataset, { ...defaults, decline: 20, affected: 'us' })?.change, 9.58)
  assert.ok(scenario(dataset, { ...defaults, growth: 100, affected: 'us' })!.breakEven! > 100)
  assert.ok(scenarioChecks(dataset).every(check => check.matches))
})

test('Spain’s 2025 import market and 2024 export series use different coverage and units', () => {
  const spain = markets[2]
  const covered = marketTrade(dataset, 2025, spain)
  near(covered.world!.cif_usd! / 1e9, 1.28)
  near(covered.ecuador!.import_cif_share_pct, 38.62)
  assert.ok(covered.hasRanking)
  assert.equal(covered.ecuador!.supplier_rank, 1)
  const incomplete = marketTrade(dataset, 2024, spain)
  assert.equal(incomplete.world, undefined)
  assert.equal(incomplete.ecuador, undefined)
  assert.ok(incomplete.destination!.amount! > 0)
  const china = marketTrade(dataset, 2024, markets[0])
  assert.ok(china.world && china.ecuador)
  assert.equal(china.ecuador.supplier_rank, null)
  assert.equal(china.hasRanking, false)
})

test('workbook schema reports missing sheets and fields and retains actual blanks', () => {
  const incompatible = utils.book_new()
  utils.book_append_sheet(incompatible, utils.aoa_to_sheet([['field'], ['value']]), 'Placeholder')
  assert.throws(() => parseWorkbook(write(incompatible, { type: 'array', bookType: 'xlsx' }), 'placeholder.xlsx'), /Missing sheet “Annual Trade”/)
  const invalidHeader = read(original)
  invalidHeader.Sheets['Annual Trade'].C1.v = 'invalid_header'
  assert.throws(() => parseWorkbook(write(invalidHeader, { type: 'array', bookType: 'xlsx' }), 'missing-field.xlsx'), /world_shrimp_export_fob_usd/)

  const zeroExposure = read(original)
  zeroExposure.Sheets['Annual Trade'].F5.v = 0
  zeroExposure.Sheets['Annual Trade'].G5.v = 0
  zeroExposure.Sheets['Annual Trade'].H5.v = 0
  const zeroData = parseWorkbook(write(zeroExposure, { type: 'array', bookType: 'xlsx' }), 'zero-exposure.xlsx')
  const zeroResult = scenario(zeroData, initialScenario(zeroData))
  assert.equal(zeroResult?.breakEven, null)
  near(zeroResult?.change, 15)
  assert.match(zeroResult!.thresholdNote, /Zero exposure/)

  const baseOnly = dataset.tables.Macro.find(row => row.year === 2021 && row.country_id === 'CHN')
  assert.equal(baseOnly?.real_gdp_growth_pct, null)
  assert.ok(baseOnly?.official_exchange_rate_cny_per_usd)
  assert.equal(toCsv([[null, 0, -3.72, 'he said "yes"', '=8+2']]), `"","0","-3.72","he said ""yes""","'=8+2"\r\n`)
})
