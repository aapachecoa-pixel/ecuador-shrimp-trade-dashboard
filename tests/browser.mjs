import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import jsQR from 'jsqr'
import * as XLSX from 'xlsx'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const base = process.argv[2] ?? process.env.DASHBOARD_URL ?? 'http://127.0.0.1:5173/'
const screenshots = resolve(root, 'appendix-d')
const reviewCaptures = process.argv[3]
const phonePreview = process.argv[4]
const workbookName = 'Ecuador_Shrimp_Master_Dataset_2022-2025.xlsx'
const bytes = await readFile(resolve(root, 'public/data', workbookName))
const executables = [
  process.env.BROWSER_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]
const executablePath = executables.find(candidate => candidate && existsSync(candidate))
const browser = await chromium.launch({ executablePath, headless: true })
const issues = []
const track = page => {
  page.on('pageerror', error => issues.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') issues.push(message.text())
  })
}
const verify = async (locator, pattern) => {
  const matching = locator.filter({ hasText: pattern })
  await matching.waitFor({ timeout: 8000 })
  assert.match(await matching.innerText(), pattern)
}
const metric = (page, name) => page.locator('.stat').filter({ has: page.getByRole('heading', { name, exact: true }) })
const status = page => page.getByRole('status').filter({ has: page.locator('svg') })
const route = (page, name) => page.getByRole('navigation', { name: 'Dashboard views' }).getByRole('link', { name, exact: true }).click()
const upload = async (page, payload) => {
  const pending = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Load (another )?workbook/ }).click()
  await (await pending).setFiles(payload)
}
const takeDownload = async (page, name) => {
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name, exact: true }).click()
  const download = await pending
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) }
}
const noOverflow = async page => {
  const layout = await page.evaluate(async () => {
    await new Promise(resolveFrame => requestAnimationFrame(() => requestAnimationFrame(resolveFrame)))
    return { viewport: innerWidth, document: document.documentElement.scrollWidth, view: location.hash }
  })
  assert.ok(layout.document <= layout.viewport, `Page-level horizontal overflow: ${JSON.stringify(layout)}`)
}
const file = (name, buffer) => ({ name, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer })
const screenshot = async (page, name) => {
  const viewport = page.viewportSize()
  const height = await page.locator('.workspace').evaluate(node => node.scrollHeight)
  if (height > viewport.height) await page.setViewportSize({ ...viewport, height })
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: resolve(screenshots, name), fullPage: true, animations: 'disabled' })
  if (height > viewport.height) await page.setViewportSize(viewport)
}

try {
  await mkdir(screenshots, { recursive: true })
  if (reviewCaptures) await mkdir(reviewCaptures, { recursive: true })
  const context = await browser.newContext({ viewport: { width: 1440, height: 1150 }, acceptDownloads: true, reducedMotion: 'reduce' })
  const page = await context.newPage()
  track(page)
  await page.goto(base)
  await verify(status(page), /Ecuador_Shrimp_Master_Dataset_2022-2025\.xlsx/)
  const topNav = page.getByRole('banner').getByRole('navigation', { name: 'Dashboard views' })
  assert.equal(await topNav.getByRole('link', { name: 'Overview', exact: true }).getAttribute('aria-current'), 'page')
  assert.match(await topNav.evaluate(element => getComputedStyle(element).backdropFilter), /blur/)
  await verify(metric(page, 'Ecuador shrimp exports'), /\$8\.21B[\s\S]*\$6\.23B/)
  await verify(metric(page, 'Year-over-year export growth'), /\+31\.65%/)
  await verify(metric(page, 'China + U.S. share'), /65\.12%[\s\S]*−3\.24 pp/)
  await verify(metric(page, 'Destination HHI'), /2,380/)
  const openFullscreen = page.getByRole('button', { name: 'Full screen', exact: true })
  const closeFullscreen = page.getByRole('button', { name: 'Exit full screen', exact: true })
  await openFullscreen.press('Enter')
  await closeFullscreen.waitFor()
  assert.equal(await page.evaluate(() => document.fullscreenElement === document.documentElement), true)
  await closeFullscreen.click()
  await openFullscreen.waitFor()
  assert.equal(await page.evaluate(() => document.fullscreenElement), null)
  await openFullscreen.click()
  await closeFullscreen.waitFor()
  await page.evaluate(() => document.exitFullscreen())
  await openFullscreen.waitFor()
  await verify(metric(page, 'Ecuador shrimp exports'), /\$8\.21B/)
  await page.getByRole('heading', { name: 'Frozen shrimp and prawns', exact: true }).waitFor()
  await verify(page.locator('.overview-context'), /HS 030617/)
  await verify(page.locator('.chart-insight'), /fell 8\.97 percentage points from 2022 to 2025/)
  const mix = page.getByRole('group', { name: 'Destination mix by year' })
  await verify(mix.getByRole('button', { name: 'Select 2022 destination mix' }), /74\.09%/)
  assert.equal(await mix.getByRole('button', { name: 'Select 2025 destination mix' }).getAttribute('aria-pressed'), 'true')
  await noOverflow(page)
  const select = page.getByLabel('Trade year')
  const customPicker = await select.evaluate(element => getComputedStyle(element).appearance === 'base-select')
  if (customPicker) {
    await select.focus()
    await select.press('Space')
    assert.equal(await select.evaluate(element => element.matches(':open')), true)
    assert.match(await select.evaluate(element => getComputedStyle(element, '::picker(select)').backdropFilter), /blur/)
    if (reviewCaptures) await page.screenshot({ path: resolve(reviewCaptures, 'year-picker.png'), animations: 'disabled' })
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    assert.equal(await select.inputValue(), '2024')
    await verify(metric(page, 'Ecuador shrimp exports'), /\$6\.23B/)
    await select.selectOption('2025')
  }
  const mobileLink = page.getByRole('link', { name: 'Open mobile link' })
  if (phonePreview || await mobileLink.isVisible()) {
    const address = await mobileLink.getAttribute('href')
    const expectedUrl = new URL(phonePreview ?? base)
    expectedUrl.search = ''
    expectedUrl.hash = '/overview'
    const explicitShareUrl = phonePreview || !/^127\.|^localhost$/.test(expectedUrl.hostname)
    const expectedAddress = explicitShareUrl ? expectedUrl.href : address
    const image = page.getByRole('img', { name: 'QR code to open the dashboard on your phone' })
    await image.waitFor()
    const raster = await image.evaluate(async img => {
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const context = canvas.getContext('2d')
      context.drawImage(img, 0, 0)
      return { width: canvas.width, height: canvas.height, data: Array.from(context.getImageData(0, 0, canvas.width, canvas.height).data) }
    })
    assert.equal(jsQR(Uint8ClampedArray.from(raster.data), raster.width, raster.height)?.data, expectedAddress)
    assert.equal(address, expectedAddress)
  }
  await screenshot(page, 'D1-Overview.png')

  await select.selectOption('2024')
  await verify(metric(page, 'Ecuador shrimp exports'), /\$6\.23B/)
  await page.getByRole('button', { name: /Ecuador exports · USD FOB · 2022 ·/ }).click()
  assert.equal(await select.inputValue(), '2022')
  assert.equal(await mix.getByRole('button', { name: 'Select 2022 destination mix' }).getAttribute('aria-pressed'), 'true')
  await mix.getByRole('button', { name: 'Select 2023 destination mix' }).click()
  assert.equal(await select.inputValue(), '2023')
  await mix.getByRole('button', { name: 'Select 2022 destination mix' }).click()
  await verify(metric(page, 'China + U.S. share'), /74\.09%/)
  await verify(metric(page, 'Destination HHI'), /3,425/)
  await verify(page.locator('.takeaway'), /74\.09% of 2022/)
  await verify(page.getByRole('list', { name: '2022 shares' }), /54\.66%/)
  await page.getByRole('button', { name: 'Expand Destination mix by year' }).click()
  await verify(page.getByRole('dialog').locator('.donut-center'), /74\.09%/)
  await page.getByRole('dialog').getByRole('table', { name: 'Historical destination shares' }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Share', exact: true }).click()
  await verify(page.locator('.rank-row').first(), /54\.66%/)
  const trigger = page.getByRole('button', { name: /Expand Ecuador’s frozen shrimp exports/ })
  await trigger.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), 'Close chart detail')
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Tab')
    assert.ok(await page.evaluate(() => Boolean(document.activeElement?.closest('dialog'))))
  }
  await dialog.getByRole('table', { name: 'Annual Ecuador export values' }).waitFor()
  await page.keyboard.press('Escape')
  await dialog.waitFor({ state: 'hidden' })
  assert.ok(await trigger.evaluate(element => document.activeElement === element))
  await page.getByRole('button', { name: /Select China\./ }).click()
  await page.getByRole('heading', { name: 'Trade & Partners', exact: true }).waitFor()
  assert.equal(await select.inputValue(), '2022')
  await select.selectOption('2025')
  await page.getByRole('button', { name: 'Spain', exact: true }).click()
  await verify(metric(page, 'Total market imports'), /\$1\.28B/)
  await verify(metric(page, 'Ecuador’s share of market imports'), /38\.62%[\s\S]*#1 supplier/)
  await page.getByRole('heading', { name: 'Spain’s import suppliers' }).waitFor()
  const comparison = page.getByRole('group', { name: 'Ecuador’s exports by market', exact: true })
  await comparison.getByRole('button', { name: /^China · 2025 ·/ }).waitFor()
  await comparison.getByRole('button', { name: /^United States · 2025 ·/ }).waitFor()
  await comparison.getByRole('button', { name: /^Spain · 2024 ·/ }).click()
  assert.equal(await select.inputValue(), '2024')
  await select.selectOption('2025')
  if (reviewCaptures) await comparison.locator('xpath=ancestor::section[1]').screenshot({ path: resolve(reviewCaptures, 'trade-comparison.png') })
  const trade = await takeDownload(page, 'Download filtered data (.csv)')
  assert.equal(trade.name, 'shrimp-trade-724-2025.csv')
  assert.match(trade.bytes.toString(), /"2025","Market imports","724","Spain","0","World"/)
  assert.match(trade.bytes.toString(), /"USD FOB"/)
  assert.match(trade.bytes.toString(), /"USD CIF"/)
  const ranked = page.getByRole('table', { name: 'Ranked export records' })
  await ranked.getByRole('button', { name: 'Partner', exact: true }).click()
  assert.equal(await ranked.getByRole('columnheader', { name: 'Partner' }).getAttribute('aria-sort'), 'ascending')
  await select.selectOption('2024')
  await verify(metric(page, 'Total market imports'), /Not available for the selected year/)
  await verify(metric(page, 'Ecuador exports to market'), /USD FOB/)
  await page.getByRole('button', { name: 'Selected market', exact: true }).click()
  await page.getByRole('heading', { name: 'Ecuador’s exports to Spain', exact: true }).waitFor()
  await page.getByRole('group', { name: 'Ecuador’s exports to Spain', exact: true }).getByRole('button', { name: /^Spain · 2024 ·/ }).waitFor()
  const earlier = await takeDownload(page, 'Download filtered data (.csv)')
  assert.doesNotMatch(earlier.bytes.toString(), /"Market imports"/)

  await route(page, 'Macro & Risk')
  assert.equal(await select.inputValue(), '2024')
  await page.getByRole('button', { name: 'Inflation', exact: true }).click()
  await page.getByRole('heading', { name: 'Consumer price inflation' }).waitFor()
  await page.getByRole('heading', { name: 'Import unit value (CIF, USD/kg)', exact: true }).waitFor()
  await verify(page.getByText('Historical rate in the original order', { exact: false }), /3\.57/)

  await route(page, 'Scenario Lab')
  const price = page.getByRole('slider', { name: 'Price decline' })
  const baseYear = page.getByLabel('Scenario base year')
  assert.equal(await baseYear.inputValue(), '2025')
  assert.equal(await price.inputValue(), '10')
  await verify(metric(page, 'Revenue change'), /\+7\.51%/)
  await verify(metric(page, 'Break-even price decline'), /20\.03%/)
  const shockComparison = page.getByRole('group', { name: 'Compare price cuts by revenue change' })
  await verify(shockComparison.getByRole('button', { name: '10%', exact: true }), /\+7\.51%/)
  await verify(shockComparison.getByRole('button', { name: '20%', exact: true }), /\+0\.02%/)
  await verify(shockComparison.getByRole('button', { name: '25%', exact: true }), /−3\.72%/)
  await verify(page.getByText('7 of 7 workbook results reproduced'), /7 of 7/)
  await price.focus()
  await price.press('ArrowRight')
  assert.equal(await price.inputValue(), '10.1')
  await verify(metric(page, 'Revenue change'), /\+7\.44%/)
  for (const [decline, expected] of [[0, /\+15\.00%/], [20, /\+0\.02%/], [25, /−3\.72%/]]) {
    await page.getByRole('button', { name: `${decline}%`, exact: true }).click()
    await verify(metric(page, 'Revenue change'), expected)
  }
  await verify(page.locator('.scenario-interpretation'), /Below baseline/)
  await verify(page.locator('.scenario-interpretation'), /3\.72% below its starting level/)
  await screenshot(page, 'D2-Scenario-Lab.png')
  await page.getByRole('button', { name: '20%', exact: true }).click()
  await verify(page.locator('.scenario-interpretation'), /Near baseline/)
  await page.getByRole('button', { name: 'China only', exact: true }).click()
  await verify(metric(page, 'Revenue change'), /\+5\.44%/)
  await verify(shockComparison.getByRole('button', { name: '20%', exact: true }), /\+5\.44%/)
  await page.getByRole('button', { name: 'United States only', exact: true }).click()
  await verify(metric(page, 'Revenue change'), /\+9\.58%/)
  const csv = await takeDownload(page, 'Download filtered data (.csv)')
  assert.equal(csv.name, 'shrimp-scenario-2025-us.csv')
  assert.match(csv.bytes.toString(), /"2025","United States only","15","20"/)
  assert.match(csv.bytes.toString(), /"break_even_price_decline_pct"/)
  await page.getByRole('button', { name: 'China + United States', exact: true }).click()
  await baseYear.selectOption('2022')
  await verify(metric(page, 'Break-even price decline'), /17\.60%/)
  await page.getByRole('spinbutton', { name: 'Volume growth' }).fill('25')
  await verify(metric(page, 'Assumed volume growth'), /\+25%/)
  await page.getByRole('button', { name: 'Reset filters' }).click()
  assert.equal(await baseYear.inputValue(), '2025')
  assert.equal(await price.inputValue(), '10')
  await verify(metric(page, 'Revenue change'), /\+7\.51%/)
  await page.getByRole('spinbutton', { name: 'Volume growth' }).fill('100')
  await page.getByRole('button', { name: 'United States only', exact: true }).click()
  await verify(metric(page, 'Break-even price decline'), /Beyond the 0–100%/)

  await route(page, 'Data & Sources')
  const original = await takeDownload(page, 'Download dataset (.xlsx)')
  assert.equal(original.name, workbookName)
  assert.deepEqual(original.bytes, bytes)
  await page.getByRole('searchbox', { name: 'Search sources' }).fill('ecu_shrimp_exports_2025')
  await page.locator('.source-grid summary').click()
  await verify(page.locator('.query'), /reporterCode=218.*cmdCode=030617/)

  const brokenBook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(brokenBook, XLSX.utils.aoa_to_sheet([['placeholder']]), 'Placeholder')
  const invalid = XLSX.write(brokenBook, { bookType: 'xlsx', type: 'buffer' })
  await upload(page, file('incompatible.xlsx', invalid))
  await verify(page.getByRole('alert'), /Missing sheet “Annual Trade”[\s\S]*last valid workbook/)
  const preserved = await takeDownload(page, 'Download dataset (.xlsx)')
  assert.deepEqual(preserved.bytes, bytes)

  const alternate = XLSX.read(bytes)
  alternate.Sheets['Annual Trade'].K5.v = 2345
  const changed = XLSX.write(alternate, { bookType: 'xlsx', type: 'buffer' })
  await upload(page, file('updated-workbook.xlsx', changed))
  await verify(status(page), /updated-workbook\.xlsx/)
  const loaded = await takeDownload(page, 'Download dataset (.xlsx)')
  assert.equal(loaded.name, 'updated-workbook.xlsx')
  assert.deepEqual(loaded.bytes, changed)
  await route(page, 'Overview')
  await verify(metric(page, 'Destination HHI'), /2,345/)

  const mobile = await context.newPage()
  track(mobile)
  await mobile.setViewportSize({ width: 390, height: 844 })
  await mobile.goto(phonePreview ?? base)
  await verify(metric(mobile, 'Ecuador shrimp exports'), /8\.21B/)
  await mobile.getByRole('banner').getByRole('combobox', { name: /^Dashboard view/ }).waitFor()
  await mobile.getByRole('button', { name: 'Full screen', exact: true }).waitFor()
  await noOverflow(mobile)
  if (reviewCaptures) await mobile.screenshot({ path: resolve(reviewCaptures, 'overview-mobile.png'), fullPage: true })
  for (const view of ['trade', 'macro', 'scenario', 'sources', 'overview']) {
    await mobile.getByRole('combobox', { name: /^Dashboard view/ }).selectOption(view)
    await mobile.waitForURL(view === 'overview' ? /#\/overview$/ : new RegExp(`#/${view}$`))
    await mobile.evaluate(() => new Promise(requestAnimationFrame))
    await noOverflow(mobile)
    if (view === 'scenario') {
      await mobile.getByRole('button', { name: '25%', exact: true }).click()
      await verify(metric(mobile, 'Revenue change'), /−3\.72%/)
      if (reviewCaptures) await mobile.screenshot({ path: resolve(reviewCaptures, 'scenario-mobile.png'), fullPage: true })
    }
  }
  await mobile.setViewportSize({ width: 320, height: 780 })
  await noOverflow(mobile)
  await mobile.setViewportSize({ width: 768, height: 1050 })
  await noOverflow(mobile)

  const fallback = await context.newPage()
  await fallback.route('**/data/*.xlsx', request => request.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await fallback.goto(base)
  await verify(fallback.getByRole('alert'), /project workbook was not found/)
  await fallback.getByRole('button', { name: 'Select .xlsx file' }).waitFor()
  await upload(fallback, file(workbookName, bytes))
  await verify(metric(fallback, 'Ecuador shrimp exports'), /8\.21B/)

  const livePage = await context.newPage()
  track(livePage)
  const sourceBook = XLSX.read(bytes)
  const grids = Object.fromEntries(sourceBook.SheetNames.filter(name => name !== 'Dataset Index').map(name => [
    name, XLSX.utils.sheet_to_json(sourceBook.Sheets[name], { header: 1, raw: true, defval: null, blankrows: false }),
  ]))
  await livePage.route('https://accounts.google.com/gsi/client', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.google = { accounts: { oauth2: {
      initTokenClient(options) { return { requestAccessToken() {
        if (options.scope !== 'https://www.googleapis.com/auth/spreadsheets.readonly') throw Error('Expected read-only scope');
        options.callback({ access_token: 'local-test-token', expires_in: 3600 });
      } }; },
      hasGrantedAllScopes() { return true; }
    } } };`,
  }))
  await livePage.route('https://sheets.googleapis.com/v4/spreadsheets/**', async route => {
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization',
      'access-control-allow-methods': 'GET,OPTIONS',
    }
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    assert.equal(request.headers().authorization, 'Bearer local-test-token')
    const url = new URL(request.url())
    if (!url.pathname.endsWith('/values:batchGet')) {
      return route.fulfill({ headers, json: {
        properties: { title: 'Private Shrimp Sheet' },
        sheets: Object.keys(grids).map(title => ({ properties: { title } })),
      } })
    }
    assert.equal(url.searchParams.get('valueRenderOption'), 'UNFORMATTED_VALUE')
    const valueRanges = url.searchParams.getAll('ranges').map(range => ({ values: grids[range.slice(1, -1)] }))
    assert.equal(valueRanges.length, 11)
    return route.fulfill({ headers, json: { valueRanges } })
  })
  await livePage.goto(base)
  await verify(metric(livePage, 'Ecuador shrimp exports'), /8\.21B/)
  await livePage.getByLabel('Trade year').selectOption('2024')
  const sheetButton = livePage.getByRole('button', { name: 'Google Sheets connection' })
  await sheetButton.click()
  await livePage.getByLabel('Google OAuth web client ID').fill('123456789-local-test.apps.googleusercontent.com')
  await livePage.getByRole('button', { name: 'Connect Google Sheets', exact: true }).click()
  await verify(livePage.getByRole('dialog').locator('[aria-live]'), /Google Sheets is live/)
  await livePage.getByRole('button', { name: 'Close Google Sheets connection' }).click()
  assert.equal(await livePage.getByLabel('Trade year').inputValue(), '2024')
  grids['Annual Trade'][3][2] = 7233921804.23
  await verify(metric(livePage, 'Ecuador shrimp exports'), /\$7\.23B/)
  grids['Annual Trade'][3][2] = -1
  await verify(sheetButton, /Check sync/)
  await verify(metric(livePage, 'Ecuador shrimp exports'), /\$7\.23B/)
  await route(livePage, 'Data & Sources')
  const snapshot = await takeDownload(livePage, 'Download snapshot (.xlsx)')
  assert.equal(XLSX.read(snapshot.bytes).Sheets['Annual Trade'].C4.v, 7233921804.23)

  assert.deepEqual(issues, [], 'browser console or page errors')
  console.log('Browser verified: desktop, tablet, mobile, navigation, filters, keyboard details, scenario controls, file workflows, and Google Sheets polling with simulated authentication and edited cell responses.')
  console.log(`Appendix screenshots saved in ${screenshots}`)
} finally {
  await browser.close()
}
