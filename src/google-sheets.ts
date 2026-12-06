import type { SheetGrid, SheetName } from './workbook.ts'

export const readOnlyScope = 'https://www.googleapis.com/auth/spreadsheets.readonly'
export const pollInterval = 5000
export const projectSheetUrl = 'https://docs.google.com/spreadsheets/d/1XXvPrawFzFz5C05bwgKpWkL9afRsJiQf0fdJT6d7mJY/edit'
export const clientIdPattern = /^\d+-[a-z\d_-]+\.apps\.googleusercontent\.com$/i

const sheetIdPattern = /^[a-z\d_-]{10,}$/i
export function sheetIdFrom(value: string) {
  const input = value.trim()
  if (sheetIdPattern.test(input)) return input
  const match = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-z\d_-]{10,})(?:[/?#]|$)/i.exec(input)
  if (!match) throw new Error('Enter a Google Sheets link or spreadsheet ID.')
  return match[1]
}

export function sheetEditUrl(id: string) {
  return `https://docs.google.com/spreadsheets/d/${id}/edit`
}

type TokenResponse = { access_token?: string; expires_in?: number | string; error?: string }
type GoogleOAuth = {
  initTokenClient(options: {
    client_id: string; scope: string; include_granted_scopes: boolean
    callback: (response: TokenResponse) => void
    error_callback: (error: { type?: string }) => void
  }): { requestAccessToken(options: { prompt: string }): void }
  hasGrantedAllScopes(response: TokenResponse, ...scopes: string[]): boolean
}

function googleOAuth() {
  return (window as Window & { google?: { accounts?: { oauth2?: GoogleOAuth } } }).google?.accounts?.oauth2
}

let identityLoad: Promise<GoogleOAuth> | undefined
export function prepareGoogleIdentity() {
  const existing = googleOAuth()
  if (existing) return Promise.resolve(existing)
  identityLoad ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    const fail = () => {
      script.remove()
      reject(new Error('Google sign-in could not load. Check your connection and try again.'))
    }
    script.onerror = fail
    script.onload = () => {
      const oauth = googleOAuth()
      if (oauth) resolve(oauth)
      else fail()
    }
    document.head.append(script)
  }).catch(error => {
    identityLoad = undefined
    throw error
  }) as Promise<GoogleOAuth>
  return identityLoad
}

export type SheetSession = { id: string; token: string; expiresAt: number }
export function authorizeSheet(id: string, clientId: string): Promise<SheetSession> {
  const oauth = googleOAuth()
  if (!oauth) return Promise.reject(new Error('Google sign-in is still loading. Try again in a moment.'))
  return new Promise((resolve, reject) => {
    const client = oauth.initTokenClient({
      client_id: clientId,
      scope: readOnlyScope,
      include_granted_scopes: false,
      callback(response) {
        const expiresIn = Number(response.expires_in)
        if (!response.access_token || !oauth.hasGrantedAllScopes(response, readOnlyScope) || !Number.isFinite(expiresIn) || expiresIn <= 0) {
          reject(new Error('Google did not grant read-only Sheets access. Sign in again to connect.'))
          return
        }
        resolve({ id, token: response.access_token, expiresAt: Date.now() + expiresIn * 1000 })
      },
      error_callback(error) {
        reject(new Error(error.type === 'popup_failed_to_open'
          ? 'The Google sign-in window was blocked. Allow pop-ups and try again.'
          : 'Google sign-in closed before the connection completed.'))
      },
    })
    client.requestAccessToken({ prompt: 'select_account' })
  })
}

export class SheetsReadError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

async function requestSheet<T>(session: SheetSession, suffix: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${session.id}${suffix}`, {
    headers: { Authorization: `Bearer ${session.token}` },
    cache: 'no-store',
    signal,
  })
  if (!response.ok) {
    const payload: { error?: { message?: string } } = await response.json().catch(() => ({}))
    const message = response.status === 401
      ? 'Google authorization expired. Connect again to resume updates.'
      : payload.error?.message ?? `Google Sheets returned HTTP ${response.status}.`
    throw new SheetsReadError(message, response.status)
  }
  return response.json()
}

export async function sheetTitle(session: SheetSession, signal: AbortSignal) {
  const { sheetNames } = await import('./workbook.ts')
  const data = await requestSheet<{
    properties?: { title?: string }
    sheets?: { properties?: { title?: string } }[]
  }>(session, '?fields=properties(title),sheets(properties(title))', signal)
  const titles = new Set(data.sheets?.map(sheet => sheet.properties?.title))
  const missing = sheetNames.filter(name => !titles.has(name))
  if (missing.length) throw new Error(`Missing Google Sheets tabs: ${missing.join(', ')}.`)
  return data.properties?.title || 'Google Sheets dataset'
}

export async function readSheetGrids(session: SheetSession, signal: AbortSignal) {
  const { sheetNames } = await import('./workbook.ts')
  const params = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE', majorDimension: 'ROWS' })
  for (const name of sheetNames) params.append('ranges', `'${name}'`)
  const payload = await requestSheet<{ valueRanges?: { values?: SheetGrid }[] }>(
    session, `/values:batchGet?${params}`, signal,
  )
  if (payload.valueRanges?.length !== sheetNames.length) {
    throw new Error('Google Sheets did not return all dashboard tabs.')
  }
  return Object.fromEntries(sheetNames.map((name, index) =>
    [name, payload.valueRanges?.[index]?.values ?? []],
  )) as Record<SheetName, SheetGrid>
}

export async function readLiveDataset(grids: Record<SheetName, SheetGrid>, title: string, id: string) {
  const { parseLiveGrids } = await import('./workbook.ts')
  return parseLiveGrids(grids, title, sheetEditUrl(id))
}
