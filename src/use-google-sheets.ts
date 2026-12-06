import { useEffect, useRef, useState } from 'react'
import {
  authorizeSheet, pollInterval, readLiveDataset, readSheetGrids, SheetsReadError, sheetTitle, type SheetSession,
} from './google-sheets.ts'
import type { LiveDataset } from './workbook.ts'

type SyncStatus = {
  phase: 'idle' | 'authorizing' | 'connecting' | 'live' | 'retrying' | 'paused'
  checkedAt?: number
  error?: string
}

export function useGoogleSheets(onDataset: (dataset: LiveDataset) => void) {
  const [status, setStatus] = useState<SyncStatus>({ phase: 'idle' })
  const [session, setSession] = useState<SheetSession | null>(null)
  const authorizeAttempt = useRef(0)
  const publish = useRef(onDataset)
  const cancelPolling = useRef<(() => void) | null>(null)
  const refresh = useRef<(() => void) | null>(null)
  publish.current = onDataset

  function disconnect() {
    authorizeAttempt.current++
    cancelPolling.current?.()
    setSession(null)
    setStatus({ phase: 'idle' })
  }

  async function connect(id: string, clientId: string) {
    disconnect()
    const attempt = authorizeAttempt.current
    setStatus({ phase: 'authorizing' })
    try {
      const authorized = await authorizeSheet(id, clientId)
      if (attempt === authorizeAttempt.current) {
        setStatus({ phase: 'connecting' })
        setSession(authorized)
      }
    } catch (error) {
      if (attempt === authorizeAttempt.current) {
        setStatus({ phase: 'paused', error: error instanceof Error ? error.message : 'Google sign-in could not finish.' })
      }
    }
  }

  useEffect(() => {
    if (!session) return
    let active = true
    let pending: AbortController | undefined
    let timer: number | undefined
    let title: string | undefined
    let publishedValues: string | undefined

    async function sync(force = false) {
      if (!active || pending || (document.hidden && !force)) return
      window.clearTimeout(timer)
      if (session!.expiresAt <= Date.now()) {
        pause('Google authorization expired. Connect again to resume updates.')
        return
      }

      pending = new AbortController()
      const signal = AbortSignal.any([pending.signal, AbortSignal.timeout(14000)])
      let nextCheck = pollInterval
      try {
        const [name, grids] = await Promise.all([
          title ?? sheetTitle(session!, signal),
          readSheetGrids(session!, signal),
        ])
        title = name
        if (!active) return
        const signature = JSON.stringify(grids)
        if (signature !== publishedValues) {
          const dataset = await readLiveDataset(grids, name, session!.id)
          if (!active) return
          publish.current(dataset)
          publishedValues = signature
        }
        setStatus({ phase: 'live', checkedAt: Date.now() })
      } catch (error) {
        if (!active) return
        const message = error instanceof Error ? error.message : 'Google Sheets could not be read.'
        if (error instanceof SheetsReadError && [401, 403, 404].includes(error.status)) {
          pause(message)
        } else {
          if (error instanceof SheetsReadError && error.status === 429) nextCheck = 15000
          setStatus(previous => ({ phase: 'retrying', checkedAt: previous.checkedAt, error: message }))
        }
      } finally {
        pending?.abort()
        pending = undefined
        if (active && !document.hidden) timer = window.setTimeout(() => void sync(), nextCheck)
      }
    }

    function stop() {
      active = false
      window.clearTimeout(timer)
      pending?.abort()
      refresh.current = null
    }

    function pause(message: string) {
      stop()
      setSession(null)
      setStatus(previous => ({ phase: 'paused', checkedAt: previous.checkedAt, error: message }))
    }

    function onVisibility() {
      if (!document.hidden) void sync()
    }

    cancelPolling.current = stop
    refresh.current = () => void sync(true)
    document.addEventListener('visibilitychange', onVisibility)
    void sync(true)

    return () => {
      stop()
      cancelPolling.current = null
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [session])

  return { status, connect, disconnect, refresh: () => refresh.current?.() }
}

export type SheetSync = ReturnType<typeof useGoogleSheets>
