/**
 * Pure ad-hoc Table Generator engine.
 * Zero React or Supabase dependencies so it can be unit-tested with node:test.
 */

export type TableCellValue = string | number | boolean | null | undefined
export type TableRecord = Record<string, TableCellValue>

export type TableColumnKind = 'category' | 'text' | 'number' | 'date' | 'boolean'
export type TableColumnFormat = 'text' | 'integer' | 'decimal' | 'currency' | 'percent' | 'date' | 'boolean'

export type TableColumnDef = {
  id: string
  label: string
  group: string
  kind: TableColumnKind
  format?: TableColumnFormat
  summable?: boolean
  defaultVisible?: boolean
}

export type ColumnFilterValue =
  | { kind: 'values'; selected: string[] }
  | { kind: 'number'; min?: number | null; max?: number | null }
  | { kind: 'date'; from?: string; to?: string }

export type TableSort = {
  columnId: string
  dir: 'asc' | 'desc'
} | null

export type TableViewConfig = {
  columns: string[]
  filters: Record<string, ColumnFilterValue>
  search: string
  sort: TableSort
  uniqueOnly: boolean
  showTotals: boolean
}

export type TableQueryResult = {
  selectedColumns: TableColumnDef[]
  rows: TableRecord[]
  totals: Record<string, number | null>
  totalSourceRows: number
  filteredCount: number
  activeFilterCount: number
}

export const BLANK_VALUE = '(Blank)'

export function normalizeCellLabel(
  value: TableCellValue,
  format?: TableColumnFormat,
): string {
  if (value === null || value === undefined) return BLANK_VALUE
  if (format === 'boolean' || typeof value === 'boolean') {
    return value === true || value === 'true' ? 'Yes' : value === false || value === 'false' ? 'No' : BLANK_VALUE
  }
  const s = String(value).trim()
  return s.length > 0 ? s : BLANK_VALUE
}

export function formatTableCell(
  value: TableCellValue,
  format: TableColumnFormat = 'text',
): string {
  if (value === null || value === undefined || value === '') return '—'
  if (format === 'boolean' || typeof value === 'boolean') {
    return value === true || value === 'true' ? 'Yes' : 'No'
  }
  if (format === 'integer') {
    const n = typeof value === 'number' ? value : Number(value)
    return Number.isFinite(n) ? Math.round(n).toLocaleString('en-PH') : String(value)
  }
  if (format === 'decimal') {
    const n = typeof value === 'number' ? value : Number(value)
    return Number.isFinite(n)
      ? n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : String(value)
  }
  if (format === 'currency') {
    const n = typeof value === 'number' ? value : Number(value)
    return Number.isFinite(n)
      ? `${n < 0 ? '-' : ''}₱${Math.abs(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      : String(value)
  }
  if (format === 'percent') {
    const n = typeof value === 'number' ? value : Number(value)
    return Number.isFinite(n) ? `${n.toFixed(1)}%` : String(value)
  }
  if (format === 'date') {
    const s = String(value).trim()
    return s.length >= 10 ? s.slice(0, 10) : s || '—'
  }
  const s = String(value).trim()
  return s.length > 0 ? s : '—'
}

function compareStringsNatural(a: string, b: string): number {
  if (a === BLANK_VALUE && b !== BLANK_VALUE) return 1
  if (b === BLANK_VALUE && a !== BLANK_VALUE) return -1
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

export function getDistinctColumnValues(
  records: TableRecord[],
  columnId: string,
  format?: TableColumnFormat,
): string[] {
  const unique = new Set<string>()
  for (const r of records) {
    unique.add(normalizeCellLabel(r[columnId], format))
  }
  return Array.from(unique).sort(compareStringsNatural)
}

export function isFilterActive(
  filter: ColumnFilterValue | undefined,
  totalDistinct?: number,
): boolean {
  if (!filter) return false
  if (filter.kind === 'values') {
    if (totalDistinct === undefined) return true
    return filter.selected.length < totalDistinct
  }
  if (filter.kind === 'number') {
    return (
      (filter.min !== null && filter.min !== undefined && Number.isFinite(filter.min)) ||
      (filter.max !== null && filter.max !== undefined && Number.isFinite(filter.max))
    )
  }
  return Boolean((filter.from && filter.from.trim()) || (filter.to && filter.to.trim()))
}

function rowMatchesFilter(
  row: TableRecord,
  columnId: string,
  colDef: TableColumnDef | undefined,
  filter: ColumnFilterValue,
): boolean {
  const raw = row[columnId]

  if (filter.kind === 'values') {
    if (filter.selected.length === 0) return false
    const label = normalizeCellLabel(raw, colDef?.format)
    return filter.selected.includes(label)
  }

  if (filter.kind === 'number') {
    const hasMin = filter.min !== null && filter.min !== undefined && Number.isFinite(filter.min)
    const hasMax = filter.max !== null && filter.max !== undefined && Number.isFinite(filter.max)
    if (!hasMin && !hasMax) return true
    if (raw === null || raw === undefined || raw === '') return false
    const num = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isFinite(num)) return false
    if (hasMin && num < (filter.min as number)) return false
    if (hasMax && num > (filter.max as number)) return false
    return true
  }

  // date range filter (YYYY-MM-DD lexical comparison)
  const from = (filter.from || '').trim()
  const to = (filter.to || '').trim()
  if (!from && !to) return true
  if (raw === null || raw === undefined || raw === '') return false
  const dateStr = String(raw).trim().slice(0, 10)
  if (!dateStr) return false
  if (from && dateStr < from) return false
  if (to && dateStr > to) return false
  return true
}

function compareCells(
  a: TableCellValue,
  b: TableCellValue,
  col: TableColumnDef,
  dir: 'asc' | 'desc',
): number {
  const aEmpty = a === null || a === undefined || a === ''
  const bEmpty = b === null || b === undefined || b === ''
  if (aEmpty && bEmpty) return 0
  if (aEmpty) return 1
  if (bEmpty) return -1

  let cmp = 0
  if (col.kind === 'number') {
    const na = typeof a === 'number' ? a : Number(a)
    const nb = typeof b === 'number' ? b : Number(b)
    if (Number.isFinite(na) && Number.isFinite(nb)) {
      cmp = na - nb
    } else {
      cmp = String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
    }
  } else if (col.kind === 'date') {
    cmp = String(a).slice(0, 10).localeCompare(String(b).slice(0, 10))
  } else if (col.kind === 'boolean') {
    const ba = a === true || a === 'true' ? 1 : 0
    const bb = b === true || b === 'true' ? 1 : 0
    cmp = ba - bb
  } else {
    cmp = String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' })
  }

  return dir === 'asc' ? cmp : -cmp
}

export function applyTableQuery(
  records: TableRecord[],
  config: TableViewConfig,
  allColumns: TableColumnDef[],
): TableQueryResult {
  const colById = new Map(allColumns.map(c => [c.id, c]))
  const seenCols = new Set<string>()
  const selectedColumns: TableColumnDef[] = []
  for (const id of config.columns) {
    if (seenCols.has(id)) continue
    const def = colById.get(id)
    if (def) {
      seenCols.add(id)
      selectedColumns.push(def)
    }
  }

  // Count and apply active column filters
  const filterEntries = Object.entries(config.filters).filter(([, val]) => isFilterActive(val))
  const search = config.search.trim().toLowerCase()

  let rows = records.filter(row => {
    for (const [colId, filter] of filterEntries) {
      if (!rowMatchesFilter(row, colId, colById.get(colId), filter)) {
        return false
      }
    }
    if (search) {
      const searchCols = selectedColumns.length > 0 ? selectedColumns : allColumns
      const matched = searchCols.some(col => {
        const v = row[col.id]
        if (v === null || v === undefined) return false
        return String(v).toLowerCase().includes(search)
      })
      if (!matched) return false
    }
    return true
  })

  // Optional deduplication across selected columns
  if (config.uniqueOnly && selectedColumns.length > 0) {
    const seen = new Set<string>()
    const deduped: TableRecord[] = []
    for (const row of rows) {
      const sig = selectedColumns
        .map(col => normalizeCellLabel(row[col.id], col.format))
        .join('\u001F')
      if (seen.has(sig)) continue
      seen.add(sig)
      deduped.push(row)
    }
    rows = deduped
  }

  // Sorting (nulls/blanks always last)
  if (config.sort) {
    const sortCol = colById.get(config.sort.columnId)
    if (sortCol) {
      const dir = config.sort.dir
      rows = [...rows].sort((a, b) => compareCells(a[sortCol.id], b[sortCol.id], sortCol, dir))
    }
  }

  // Totals across filtered (and optionally deduplicated) rows
  const totals: Record<string, number | null> = {}
  for (const col of selectedColumns) {
    if (!col.summable) {
      totals[col.id] = null
      continue
    }
    let sum = 0
    let hasAny = false
    for (const row of rows) {
      const raw = row[col.id]
      if (raw === null || raw === undefined || raw === '') continue
      const num = typeof raw === 'number' ? raw : Number(raw)
      if (!Number.isFinite(num)) continue
      sum += num
      hasAny = true
    }
    totals[col.id] = hasAny ? Math.round(sum * 100) / 100 : null
  }

  return {
    selectedColumns,
    rows,
    totals,
    totalSourceRows: records.length,
    filteredCount: rows.length,
    activeFilterCount: filterEntries.length,
  }
}

export function tableResultToMatrix(
  selectedColumns: TableColumnDef[],
  rows: TableRecord[],
  totals: Record<string, number | null>,
  showTotals: boolean,
): Array<Array<string | number>> {
  const header = selectedColumns.map(c => c.label)
  const body = rows.map(row =>
    selectedColumns.map(col => {
      const raw = row[col.id]
      if (raw === null || raw === undefined || raw === '') return ''
      if (col.format === 'boolean' || typeof raw === 'boolean') {
        return raw === true || raw === 'true' ? 'Yes' : 'No'
      }
      if (col.kind === 'number') {
        const n = typeof raw === 'number' ? raw : Number(raw)
        return Number.isFinite(n) ? Number(n.toFixed(4)) : String(raw)
      }
      if (col.format === 'date') {
        return String(raw).trim().slice(0, 10)
      }
      return String(raw)
    }),
  )

  const matrix: Array<Array<string | number>> = [header, ...body]
  if (showTotals && rows.length > 0 && selectedColumns.some(c => c.summable)) {
    const totalRow: Array<string | number> = selectedColumns.map((col, idx) => {
      if (col.summable) {
        const val = totals[col.id]
        return val === null || val === undefined ? '' : val
      }
      return idx === 0 ? 'TOTAL' : ''
    })
    matrix.push(totalRow)
  }
  return matrix
}

export function matrixToTsv(matrix: Array<Array<string | number>>): string {
  return matrix
    .map(row =>
      row
        .map(cell => String(cell ?? '').replace(/[\t\r\n]+/g, ' '))
        .join('\t'),
    )
    .join('\r\n')
}
