/**
 * Pure Excel-style Pivot Table engine.
 * Zero React or Supabase dependencies so it can be unit-tested with node:test.
 */

export type PivotRowValue = string | number | boolean | null | undefined
export type PivotRecord = Record<string, PivotRowValue>

export type PivotFieldType = 'dimension' | 'number'
export type PivotFormat = 'number' | 'integer' | 'currency' | 'decimal' | 'percent' | 'text'

export type PivotFieldDef = {
  id: string
  label: string
  group: string
  type: PivotFieldType
  format?: PivotFormat
  defaultAgg?: PivotAgg
  /** Optional description shown in field list tooltip */
  description?: string
}

export type PivotAgg = 'sum' | 'avg' | 'count' | 'count_distinct' | 'min' | 'max'

export const PIVOT_AGG_LABELS: Record<PivotAgg, string> = {
  sum: 'Sum',
  avg: 'Average',
  count: 'Count',
  count_distinct: 'Distinct Count',
  min: 'Min',
  max: 'Max',
}

export const PIVOT_AGG_SHORT: Record<PivotAgg, string> = {
  sum: 'SUM',
  avg: 'AVG',
  count: 'CNT',
  count_distinct: 'UNIQ',
  min: 'MIN',
  max: 'MAX',
}

export type PivotShowAs = 'normal' | 'pct_grand' | 'pct_row' | 'pct_col'

export const PIVOT_SHOW_AS_LABELS: Record<PivotShowAs, string> = {
  normal: 'No Calculation (Value)',
  pct_grand: '% of Grand Total',
  pct_row: '% of Row Total',
  pct_col: '% of Column Total',
}

export type PivotSortMode = 'label_asc' | 'label_desc' | 'value_desc' | 'value_asc'

export type PivotValueConfig = {
  /** Unique entry id (allows placing the same field twice with different aggregations) */
  id: string
  field: string
  agg: PivotAgg
  /** Optional per-value display label override */
  label?: string
}

export type PivotConfig = {
  rows: string[]
  cols: string[]
  values: PivotValueConfig[]
  /** Report-level filters: fieldId -> allowed string values (absent or undefined means All) */
  filters: Record<string, string[]>
  showAs: PivotShowAs
  showRowGrandTotal: boolean
  showColGrandTotal: boolean
  showSubtotals: boolean
  rowSort: PivotSortMode
  colSort: PivotSortMode
  emptyDisplay: 'dash' | 'zero' | 'blank'
}

export type PivotCell = {
  /** Raw aggregated numeric result (null when no numeric data exists) */
  raw: number | null
  /** Transformed value according to showAs (percentage 0-100 or same as raw) */
  display: number | null
  /** Count of underlying source rows in this cell */
  rowCount: number
}

export type PivotRowEntry = {
  key: string
  /** Dimension values for each level (subtotals contain empty strings for deeper levels) */
  path: string[]
  /** Display label for this row */
  label: string
  /** True for intermediate subtotal rows */
  isSubtotal: boolean
  /** 0 = top-level subtotal, 1 = second-level, etc. For leaf rows = rows.length - 1 */
  level: number
  /** Map from colKey -> Map/Record of valueId -> PivotCell */
  cells: Record<string, Record<string, PivotCell>>
  /** Row grand total per valueId */
  rowTotals: Record<string, PivotCell>
  /** Underlying row count for this row */
  totalRowCount: number
}

export type PivotColEntry = {
  key: string
  path: string[]
  label: string
}

export type PivotMaxStats = {
  /** Max absolute display value across body cells (excluding totals), per valueId */
  cellMax: Record<string, number>
  /** Min display value across body cells (excluding totals), per valueId */
  cellMin: Record<string, number>
  /** Max display value per rowTotal, per valueId */
  rowTotalMax: Record<string, number>
  /** Max display value per colTotal, per valueId */
  colTotalMax: Record<string, number>
}

export type PivotResult = {
  totalSourceRows: number
  filteredRowCount: number
  colEntries: PivotColEntry[]
  rowEntries: PivotRowEntry[]
  colTotals: Record<string, Record<string, PivotCell>>
  grandTotals: Record<string, PivotCell>
  maxStats: PivotMaxStats
  valueMeta: Array<{
    id: string
    field: string
    agg: PivotAgg
    label: string
    format: PivotFormat
  }>
  /** Unique values per dimension field from the unfiltered dataset (for filter dropdowns) */
  hasCols: boolean
  hasRows: boolean
}

const KEY_SEP = '\u001F'
export const TOTAL_KEY = '__TOTAL__'
export const ALL_COL_KEY = '__ALL__'
export const BLANK_LABEL = '(Blank)'

export function normalizeDimensionValue(val: PivotRowValue): string {
  if (val === null || val === undefined) return BLANK_LABEL
  const s = String(val).trim()
  return s.length > 0 ? s : BLANK_LABEL
}

export function tupleKey(path: string[]): string {
  if (path.length === 0) return ALL_COL_KEY
  return path.join(KEY_SEP)
}

export function valueEntryLabel(
  valueCfg: PivotValueConfig,
  fieldsById: Map<string, PivotFieldDef>,
): string {
  if (valueCfg.label && valueCfg.label.trim()) return valueCfg.label.trim()
  const field = fieldsById.get(valueCfg.field)
  const fieldLabel = field?.label || valueCfg.field
  return `${PIVOT_AGG_LABELS[valueCfg.agg]} of ${fieldLabel}`
}

export function filterPivotRecords(
  records: PivotRecord[],
  filters: Record<string, string[]>,
): PivotRecord[] {
  const activeEntries = Object.entries(filters).filter(([, allowed]) => Array.isArray(allowed))
  if (activeEntries.length === 0) return records

  const sets = activeEntries.map(([field, allowed]) => ({
    field,
    allowedSet: new Set(allowed),
  }))

  return records.filter(row => {
    for (const { field, allowedSet } of sets) {
      // An explicitly empty array means user deselected every value → show 0 rows
      if (allowedSet.size === 0) return false
      if (!allowedSet.has(normalizeDimensionValue(row[field]))) return false
    }
    return true
  })
}

export function computeAggregation(
  rows: PivotRecord[],
  field: string,
  agg: PivotAgg,
): number | null {
  if (rows.length === 0) {
    return agg === 'count' ? 0 : null
  }

  if (agg === 'count') {
    return rows.length
  }

  if (agg === 'count_distinct') {
    const unique = new Set<string>()
    for (const r of rows) {
      const v = r[field]
      if (v === null || v === undefined) continue
      const s = String(v).trim()
      if (s.length > 0) unique.add(s)
    }
    return unique.size
  }

  let sum = 0
  let count = 0
  let min = Infinity
  let max = -Infinity

  for (const r of rows) {
    const raw = r[field]
    if (raw === null || raw === undefined || raw === '') continue
    const num = typeof raw === 'number' ? raw : Number(raw)
    if (!Number.isFinite(num)) continue
    sum += num
    count += 1
    if (num < min) min = num
    if (num > max) max = num
  }

  if (count === 0) return null
  if (agg === 'sum') return sum
  if (agg === 'avg') return sum / count
  if (agg === 'min') return min
  return max
}

function compareLabels(a: string, b: string): number {
  if (a === BLANK_LABEL && b !== BLANK_LABEL) return 1
  if (b === BLANK_LABEL && a !== BLANK_LABEL) return -1
  const na = Number(a)
  const nb = Number(b)
  if (Number.isFinite(na) && Number.isFinite(nb) && a.trim() !== '' && b.trim() !== '') {
    return na - nb
  }
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

function compareBySortMode(
  aLabel: string,
  bLabel: string,
  aVal: number | null,
  bVal: number | null,
  mode: PivotSortMode,
): number {
  if (mode === 'label_asc') return compareLabels(aLabel, bLabel)
  if (mode === 'label_desc') return -compareLabels(aLabel, bLabel)
  const av = aVal ?? (mode === 'value_desc' ? -Infinity : Infinity)
  const bv = bVal ?? (mode === 'value_desc' ? -Infinity : Infinity)
  if (av !== bv) return mode === 'value_desc' ? bv - av : av - bv
  return compareLabels(aLabel, bLabel)
}

function applyShowAs(
  raw: number | null,
  showAs: PivotShowAs,
  rowTotal: number | null,
  colTotal: number | null,
  grandTotal: number | null,
): number | null {
  if (raw === null) return null
  if (showAs === 'normal') return raw
  const denom =
    showAs === 'pct_grand' ? grandTotal : showAs === 'pct_row' ? rowTotal : colTotal
  if (denom === null || !Number.isFinite(denom) || denom === 0) return null
  return (raw / denom) * 100
}

function buildValueRecord(
  rows: PivotRecord[],
  values: PivotValueConfig[],
): Record<string, PivotCell> {
  const out: Record<string, PivotCell> = {}
  for (const v of values) {
    const raw = computeAggregation(rows, v.field, v.agg)
    out[v.id] = { raw, display: raw, rowCount: rows.length }
  }
  return out
}

export function getDistinctDimensionValues(
  records: PivotRecord[],
  field: string,
): string[] {
  const set = new Set<string>()
  for (const r of records) {
    set.add(normalizeDimensionValue(r[field]))
  }
  return Array.from(set).sort(compareLabels)
}

export function computePivot(
  records: PivotRecord[],
  config: PivotConfig,
  fields: PivotFieldDef[],
): PivotResult {
  const fieldsById = new Map(fields.map(f => [f.id, f]))
  const activeValues: PivotValueConfig[] =
    config.values.length > 0
      ? config.values
      : [{ id: '__count__', field: fields[0]?.id || 'id', agg: 'count', label: 'Count of Records' }]

  const valueMeta = activeValues.map(v => {
    const field = fieldsById.get(v.field)
    let format: PivotFormat = field?.format || 'number'
    if (v.agg === 'count' || v.agg === 'count_distinct') format = 'integer'
    if (config.showAs !== 'normal') format = 'percent'
    return {
      id: v.id,
      field: v.field,
      agg: v.agg,
      label: valueEntryLabel(v, fieldsById),
      format,
    }
  })

  const filtered = filterPivotRecords(records, config.filters)
  const primaryValueId = activeValues[0].id
  const hasCols = config.cols.length > 0
  const hasRows = config.rows.length > 0

  // 1. Collect column buckets
  const colBuckets = new Map<string, { path: string[]; rows: PivotRecord[] }>()
  if (!hasCols) {
    colBuckets.set(ALL_COL_KEY, { path: [], rows: filtered })
  } else {
    for (const r of filtered) {
      const path = config.cols.map(c => normalizeDimensionValue(r[c]))
      const key = tupleKey(path)
      let bucket = colBuckets.get(key)
      if (!bucket) {
        bucket = { path, rows: [] }
        colBuckets.set(key, bucket)
      }
      bucket.rows.push(r)
    }
  }

  // 2. Column totals & grand total (computed from exact buckets)
  const grandTotals = buildValueRecord(filtered, activeValues)
  const colTotalsRaw: Record<string, Record<string, PivotCell>> = {}
  const colEntries: PivotColEntry[] = []

  for (const [key, bucket] of colBuckets.entries()) {
    colTotalsRaw[key] = buildValueRecord(bucket.rows, activeValues)
    colEntries.push({
      key,
      path: bucket.path,
      label: hasCols ? bucket.path.join(' / ') : 'Total',
    })
  }

  if (hasCols) {
    colEntries.sort((a, b) =>
      compareBySortMode(
        a.label,
        b.label,
        colTotalsRaw[a.key]?.[primaryValueId]?.raw ?? null,
        colTotalsRaw[b.key]?.[primaryValueId]?.raw ?? null,
        config.colSort,
      ),
    )
  }

  // 3. Build row tree (supports multi-level sorting and exact subtotals)
  type RowNode = {
    label: string
    path: string[]
    rows: PivotRecord[]
    children: Map<string, RowNode>
  }

  const root: RowNode = { label: 'All', path: [], rows: filtered, children: new Map() }

  if (hasRows) {
    for (const r of filtered) {
      let node = root
      const currentPath: string[] = []
      for (const dim of config.rows) {
        const val = normalizeDimensionValue(r[dim])
        currentPath.push(val)
        let child = node.children.get(val)
        if (!child) {
          child = { label: val, path: [...currentPath], rows: [], children: new Map() }
          node.children.set(val, child)
        }
        child.rows.push(r)
        node = child
      }
    }
  }

  const rowEntries: PivotRowEntry[] = []

  function finalizeNode(
    node: RowNode,
    isSubtotal: boolean,
    level: number,
  ): PivotRowEntry {
    const rowTotals = buildValueRecord(node.rows, activeValues)
    const cells: Record<string, Record<string, PivotCell>> = {}

    if (!hasCols) {
      cells[ALL_COL_KEY] = buildValueRecord(node.rows, activeValues)
    } else {
      const groupedByCol = new Map<string, PivotRecord[]>()
      for (const r of node.rows) {
        const cKey = tupleKey(config.cols.map(c => normalizeDimensionValue(r[c])))
        let arr = groupedByCol.get(cKey)
        if (!arr) {
          arr = []
          groupedByCol.set(cKey, arr)
        }
        arr.push(r)
      }
      for (const col of colEntries) {
        const bucketRows = groupedByCol.get(col.key) || []
        cells[col.key] = buildValueRecord(bucketRows, activeValues)
      }
    }

    const paddedPath = [...node.path]
    while (paddedPath.length < config.rows.length) paddedPath.push('')

    return {
      key: isSubtotal
        ? `SUB${KEY_SEP}${tupleKey(node.path)}`
        : hasRows
          ? tupleKey(node.path)
          : ALL_COL_KEY,
      path: paddedPath,
      label: isSubtotal ? `${node.label} Total` : hasRows ? node.label : 'All Records',
      isSubtotal,
      level,
      cells,
      rowTotals,
      totalRowCount: node.rows.length,
    }
  }

  if (!hasRows) {
    if (filtered.length > 0) {
      rowEntries.push(finalizeNode(root, false, 0))
    }
  } else {
    const walk = (node: RowNode, depth: number) => {
      const children = Array.from(node.children.values())
      // Sort sibling nodes
      const childMetricCache = new Map<string, number | null>()
      if (config.rowSort === 'value_asc' || config.rowSort === 'value_desc') {
        for (const ch of children) {
          childMetricCache.set(
            ch.label,
            computeAggregation(ch.rows, activeValues[0].field, activeValues[0].agg),
          )
        }
      }
      children.sort((a, b) =>
        compareBySortMode(
          a.label,
          b.label,
          childMetricCache.get(a.label) ?? null,
          childMetricCache.get(b.label) ?? null,
          config.rowSort,
        ),
      )

      for (const ch of children) {
        if (depth === config.rows.length - 1) {
          rowEntries.push(finalizeNode(ch, false, depth))
        } else {
          walk(ch, depth + 1)
          if (config.showSubtotals && ch.children.size > 0) {
            rowEntries.push(finalizeNode(ch, true, depth))
          }
        }
      }
    }
    walk(root, 0)
  }

  // 4. Apply Show Values As across body cells, row totals, col totals, and grand totals
  const maxStats: PivotMaxStats = {
    cellMax: {},
    cellMin: {},
    rowTotalMax: {},
    colTotalMax: {},
  }
  for (const v of activeValues) {
    maxStats.cellMax[v.id] = 0
    maxStats.cellMin[v.id] = Infinity
    maxStats.rowTotalMax[v.id] = 0
    maxStats.colTotalMax[v.id] = 0
  }

  const colTotals: Record<string, Record<string, PivotCell>> = {}
  for (const col of colEntries) {
    colTotals[col.key] = {}
    for (const v of activeValues) {
      const cell = colTotalsRaw[col.key][v.id]
      const gt = grandTotals[v.id].raw
      const display = applyShowAs(cell.raw, config.showAs, gt, cell.raw, gt)
      colTotals[col.key][v.id] = { ...cell, display }
      if (display !== null && Math.abs(display) > maxStats.colTotalMax[v.id]) {
        maxStats.colTotalMax[v.id] = Math.abs(display)
      }
    }
  }

  for (const row of rowEntries) {
    for (const v of activeValues) {
      const gt = grandTotals[v.id].raw
      const rt = row.rowTotals[v.id].raw
      const rtDisplay = applyShowAs(rt, config.showAs, rt, gt, gt)
      row.rowTotals[v.id].display = rtDisplay
      if (!row.isSubtotal && rtDisplay !== null && Math.abs(rtDisplay) > maxStats.rowTotalMax[v.id]) {
        maxStats.rowTotalMax[v.id] = Math.abs(rtDisplay)
      }

      for (const col of colEntries) {
        const cell = row.cells[col.key][v.id]
        const ct = colTotalsRaw[col.key][v.id].raw
        const display = applyShowAs(cell.raw, config.showAs, rt, ct, gt)
        cell.display = display
        if (!row.isSubtotal && display !== null) {
          if (Math.abs(display) > maxStats.cellMax[v.id]) {
            maxStats.cellMax[v.id] = Math.abs(display)
          }
          if (display < maxStats.cellMin[v.id]) {
            maxStats.cellMin[v.id] = display
          }
        }
      }
    }
  }

  const finalGrandTotals: Record<string, PivotCell> = {}
  for (const v of activeValues) {
    const gt = grandTotals[v.id].raw
    finalGrandTotals[v.id] = {
      ...grandTotals[v.id],
      display: applyShowAs(gt, config.showAs, gt, gt, gt),
    }
    if (maxStats.cellMin[v.id] === Infinity) {
      maxStats.cellMin[v.id] = 0
    }
  }

  return {
    totalSourceRows: records.length,
    filteredRowCount: filtered.length,
    colEntries,
    rowEntries,
    colTotals,
    grandTotals: finalGrandTotals,
    maxStats,
    valueMeta,
    hasCols,
    hasRows,
  }
}

/**
 * Returns the exact underlying source rows that contributed to a clicked pivot cell.
 */
export function getDrilldownRows(
  records: PivotRecord[],
  config: PivotConfig,
  rowKey: string,
  colKey: string,
): PivotRecord[] {
  const filtered = filterPivotRecords(records, config.filters)
  const isGrandRow = rowKey === TOTAL_KEY
  const isSubtotal = rowKey.startsWith(`SUB${KEY_SEP}`)
  const rowPath =
    isGrandRow || !config.rows.length
      ? null
      : isSubtotal
        ? rowKey.slice(4).split(KEY_SEP)
        : rowKey.split(KEY_SEP)

  const isGrandCol = colKey === TOTAL_KEY || colKey === ALL_COL_KEY || !config.cols.length
  const colPath = isGrandCol ? null : colKey.split(KEY_SEP)

  return filtered.filter(r => {
    if (rowPath) {
      for (let i = 0; i < rowPath.length; i++) {
        if (normalizeDimensionValue(r[config.rows[i]]) !== rowPath[i]) return false
      }
    }
    if (colPath) {
      for (let i = 0; i < colPath.length; i++) {
        if (normalizeDimensionValue(r[config.cols[i]]) !== colPath[i]) return false
      }
    }
    return true
  })
}

export function formatPivotValue(
  value: number | null,
  format: PivotFormat,
  emptyDisplay: PivotConfig['emptyDisplay'] = 'dash',
): string {
  if (value === null || !Number.isFinite(value)) {
    if (emptyDisplay === 'zero') return format === 'percent' ? '0.0%' : format === 'currency' ? '₱0.00' : '0'
    if (emptyDisplay === 'blank') return ''
    return '—'
  }
  switch (format) {
    case 'integer':
      return Math.round(value).toLocaleString('en-PH')
    case 'currency':
      return `${value < 0 ? '-' : ''}₱${Math.abs(value).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    case 'decimal':
      return value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    case 'percent':
      return `${value.toFixed(1)}%`
    default:
      return Number.isInteger(value)
        ? value.toLocaleString('en-PH')
        : value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  }
}

/**
 * Flatten the computed pivot table into a 2D array suitable for XLSX, CSV, or TSV export.
 */
export function pivotResultToMatrix(
  result: PivotResult,
  config: PivotConfig,
  fields: PivotFieldDef[],
): Array<Array<string | number>> {
  const fieldsById = new Map(fields.map(f => [f.id, f]))
  const rowHeaderLabels = config.rows.length > 0
    ? config.rows.map(r => fieldsById.get(r)?.label || r)
    : ['Scope']

  const multiVal = result.valueMeta.length > 1
  const header: string[] = [...rowHeaderLabels]

  if (result.hasCols) {
    for (const col of result.colEntries) {
      for (const vm of result.valueMeta) {
        header.push(multiVal ? `${col.label} — ${vm.label}` : col.label)
      }
    }
  } else {
    for (const vm of result.valueMeta) {
      header.push(vm.label)
    }
  }

  if (config.showRowGrandTotal && result.hasCols) {
    for (const vm of result.valueMeta) {
      header.push(multiVal ? `Grand Total — ${vm.label}` : 'Grand Total')
    }
  }

  const rows: Array<Array<string | number>> = [header]

  for (const row of result.rowEntries) {
    const outRow: Array<string | number> = []
    if (config.rows.length > 0) {
      for (let i = 0; i < config.rows.length; i++) {
        if (row.isSubtotal && i === row.level) {
          outRow.push(`${row.path[i]} Total`)
        } else {
          outRow.push(row.path[i] || '')
        }
      }
    } else {
      outRow.push(row.label)
    }

    for (const col of result.colEntries) {
      for (const vm of result.valueMeta) {
        const val = row.cells[col.key]?.[vm.id]?.display
        outRow.push(val === null || val === undefined || !Number.isFinite(val) ? '' : Number(val.toFixed(4)))
      }
    }

    if (config.showRowGrandTotal && result.hasCols) {
      for (const vm of result.valueMeta) {
        const val = row.rowTotals[vm.id]?.display
        outRow.push(val === null || val === undefined || !Number.isFinite(val) ? '' : Number(val.toFixed(4)))
      }
    }
    rows.push(outRow)
  }

  if (config.showColGrandTotal && result.rowEntries.length > 0) {
    const gtRow: Array<string | number> = rowHeaderLabels.map((_, idx) =>
      idx === 0 ? 'Grand Total' : '',
    )
    for (const col of result.colEntries) {
      for (const vm of result.valueMeta) {
        const val = result.colTotals[col.key]?.[vm.id]?.display
        gtRow.push(val === null || val === undefined || !Number.isFinite(val) ? '' : Number(val.toFixed(4)))
      }
    }
    if (config.showRowGrandTotal && result.hasCols) {
      for (const vm of result.valueMeta) {
        const val = result.grandTotals[vm.id]?.display
        gtRow.push(val === null || val === undefined || !Number.isFinite(val) ? '' : Number(val.toFixed(4)))
      }
    }
    rows.push(gtRow)
  }

  return rows
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function matrixToCsv(matrix: Array<Array<string | number>>): string {
  return matrix.map(row => row.map(escapeCsvCell).join(',')).join('\r\n')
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
