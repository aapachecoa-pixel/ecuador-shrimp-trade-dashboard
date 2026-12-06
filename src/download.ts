export type CsvCell = string | number | null | undefined

export function toCsv(rows: CsvCell[][]) {
  return rows.map(row => row.map(value => {
    const safe = typeof value === 'string' && /^[\s]*[=+\-@\t\r\n]/.test(value) ? `'${value}` : value
    return `"${String(safe ?? '').replaceAll('"', '""')}"`
  }).join(',')).join('\r\n') + '\r\n'
}

export function download(name: string, contents: BlobPart, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const downloadCsv = (name: string, rows: CsvCell[][]) => download(name, toCsv(rows), 'text/csv;charset=utf-8')
