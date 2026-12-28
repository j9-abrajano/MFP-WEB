'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Check,
  Copy,
  FileSpreadsheet,
  PanelRightClose,
  PanelRightOpen,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  applyTableQuery,
  formatTableCell,
  isFilterActive,
  matrixToTsv,
  tableResultToMatrix,
  type ColumnFilterValue,
  type TableColumnDef,
  type TableRecord,
  type TableViewConfig,
} from '@/lib/table-generator-engine'
import {
  buildDefaultTableConfig,
  TABLE_SOURCE_LIST,
  TABLE_SOURCES,
  type TableSourceId,
} from '@/lib/table-generator-schema'
import { TableColumnPanel } from '@/components/table-generator/TableColumnPanel'

type SavedView = {
  id: string
  label: string
  config: TableViewConfig
}

type XlsxWorksheet = {
  '!ref'?: string
  '!cols'?: Array<{ wch: number }>
  [cell: string]: unknown
}

type XlsxStyleModule = {
  utils: {
    aoa_to_sheet: (data: Array<Array<string | number>>) => XlsxWorksheet
    decode_range: (ref: string) => { s: { r: number; c: number }; e: { r: number; c: number } }
    encode_cell: (cell: { r: number; c: number }) => string
    book_new: () => unknown
    book_append_sheet: (wb: unknown, ws: XlsxWorksheet, name: string) => void
  }
  writeFile: (wb: unknown, filename: string) => void
}

function storageKey(source: TableSourceId): string {
  return `mfp-table-gen-views-v1:${source}`
}

const viewListeners = new Set<() => void>()

function subscribeViews(listener: () => void): () => void {
  viewListeners.add(listener)
  if (typeof window === 'undefined') return () => { viewListeners.delete(listener) }
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key.startsWith('mfp-table-gen-views-v1:')) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    viewListeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function readViewsRaw(source: TableSourceId): string {
  try {
    return window.localStorage.getItem(storageKey(source)) || '[]'
  } catch {
    return '[]'
  }
}

function writeViews(source: TableSourceId, views: SavedView[]): void {
  try {
    window.localStorage.setItem(storageKey(source), JSON.stringify(views))
    viewListeners.forEach(fn => fn())
  } catch {
    // Ignore storage quota errors
  }
}

function describeFilterChip(col: TableColumnDef, filter: ColumnFilterValue): string {
  if (filter.kind === 'values') {
    if (filter.selected.length === 0) return `${col.label}: None`
    if (filter.selected.length <= 2) return `${col.label}: ${filter.selected.join(', ')}`
    return `${col.label}: ${filter.selected.length} selected`
  }
  if (filter.kind === 'number') {
    const parts: string[] = []
    if (filter.min !== null && filter.min !== undefined) parts.push(`≥ ${filter.min}`)
    if (filter.max !== null && filter.max !== undefined) parts.push(`≤ ${filter.max}`)
    return `${col.label}: ${parts.join(' & ')}`
  }
  const parts: string[] = []
  if (filter.from) parts.push(`from ${filter.from}`)
  if (filter.to) parts.push(`to ${filter.to}`)
  return `${col.label}: ${parts.join(' ')}`
}

export function TableGeneratorWorkspace({
  source,
  includeHistorical,
  allowCoopIncome,
  records,
  scopedCenter,
  loadError,
}: {
  source: TableSourceId
  includeHistorical: boolean
  allowCoopIncome: boolean
  records: TableRecord[]
  scopedCenter: string | null
  loadError: string | null
}) {
  const router = useRouter()
  const sourceDef = TABLE_SOURCES[source]
  const defaultCols = useMemo(
    () => buildDefaultTableConfig(source).columns,
    [source],
  )

  const [config, setConfig] = useState<TableViewConfig>(() => buildDefaultTableConfig(source))
  const [panelOpen, setPanelOpen] = useState(true)
  const [pageSize, setPageSize] = useState<number>(50)
  const [page, setPage] = useState<number>(0)
  const [copied, setCopied] = useState(false)
  const [exporting, setExporting] = useState(false)

  const viewsRaw = useSyncExternalStore(
    subscribeViews,
    () => readViewsRaw(source),
    () => '[]',
  )
  const savedViews = useMemo<SavedView[]>(() => {
    try {
      const parsed = JSON.parse(viewsRaw)
      return Array.isArray(parsed) ? (parsed as SavedView[]) : []
    } catch {
      return []
    }
  }, [viewsRaw])

  const visibleSources = useMemo(
    () => TABLE_SOURCE_LIST.filter(s => !s.restrictFromViewer || allowCoopIncome),
    [allowCoopIncome],
  )

  const queryResult = useMemo(
    () => applyTableQuery(records, config, sourceDef.columns),
    [records, config, sourceDef.columns],
  )

  const totalPages =
    pageSize <= 0 ? 1 : Math.max(1, Math.ceil(queryResult.rows.length / pageSize))
  const safePage = Math.min(page, totalPages - 1)
  const displayedRows =
    pageSize <= 0
      ? queryResult.rows
      : queryResult.rows.slice(safePage * pageSize, (safePage + 1) * pageSize)

  const colById = useMemo(
    () => new Map(sourceDef.columns.map(c => [c.id, c])),
    [sourceDef.columns],
  )

  const firstSummableCol = useMemo(
    () => queryResult.selectedColumns.find(c => c.summable) || null,
    [queryResult.selectedColumns],
  )

  const activeFilterChips = useMemo(
    () =>
      Object.entries(config.filters)
        .filter(([, f]) => isFilterActive(f))
        .map(([colId, f]) => {
          const def = colById.get(colId)
          if (!def) return null
          return { colId, label: describeFilterChip(def, f) }
        })
        .filter((x): x is { colId: string; label: string } => x !== null),
    [config.filters, colById],
  )

  function navigateSource(nextSource: TableSourceId, nextHistory = false) {
    const qs = new URLSearchParams()
    qs.set('source', nextSource)
    if (nextSource === 'mfp' && nextHistory) qs.set('history', '1')
    router.push(`/table-generator?${qs.toString()}`)
  }

  function updateConfig(next: TableViewConfig) {
    setConfig(next)
    setPage(0)
  }

  function handleSort(columnId: string) {
    if (!config.sort || config.sort.columnId !== columnId) {
      updateConfig({ ...config, sort: { columnId, dir: 'asc' } })
    } else if (config.sort.dir === 'asc') {
      updateConfig({ ...config, sort: { columnId, dir: 'desc' } })
    } else {
      updateConfig({ ...config, sort: null })
    }
  }

  function clearAllFilters() {
    updateConfig({ ...config, filters: {}, search: '' })
  }

  function removeFilterChip(colId: string) {
    const next = { ...config.filters }
    delete next[colId]
    updateConfig({ ...config, filters: next })
  }

  function applyPreset(presetColumns: string[], uniqueOnly?: boolean, showTotals?: boolean) {
    updateConfig({
      ...config,
      columns: [...presetColumns],
      uniqueOnly: uniqueOnly ?? config.uniqueOnly,
      showTotals: showTotals ?? config.showTotals,
    })
  }

  function handleSaveView() {
    const name = window.prompt('Name this custom table view:')
    if (!name || !name.trim()) return
    const next: SavedView[] = [
      ...savedViews,
      {
        id: `view_${savedViews.length + 1}_${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        label: name.trim(),
        config,
      },
    ]
    writeViews(source, next)
  }

  function handleDeleteView(viewId: string) {
    writeViews(source, savedViews.filter(v => v.id !== viewId))
  }

  async function handleCopyTsv() {
    const matrix = tableResultToMatrix(
      queryResult.selectedColumns,
      queryResult.rows,
      queryResult.totals,
      config.showTotals,
    )
    try {
      await navigator.clipboard.writeText(matrixToTsv(matrix))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore if clipboard unavailable
    }
  }

  async function handleExportXlsx() {
    if (queryResult.selectedColumns.length === 0) return
    setExporting(true)
    try {
      const mod = (await import('xlsx-js-style')) as unknown as {
        default?: XlsxStyleModule
      } & Partial<XlsxStyleModule>
      const XLSX = (mod.default || mod) as XlsxStyleModule
      const matrix = tableResultToMatrix(
        queryResult.selectedColumns,
        queryResult.rows,
        queryResult.totals,
        config.showTotals,
      )
      const ws = XLSX.utils.aoa_to_sheet(matrix)
      const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
      const hasTotalRow =
        config.showTotals &&
        queryResult.rows.length > 0 &&
        queryResult.selectedColumns.some(c => c.summable)
      const totalRowIdx = hasTotalRow ? range.e.r : -1

      for (let R = range.s.r; R <= range.e.r; R++) {
        const isHeader = R === 0
        const isTotal = R === totalRowIdx
        for (let C = range.s.c; C <= range.e.c; C++) {
          const addr = XLSX.utils.encode_cell({ r: R, c: C })
          const cell = ws[addr] as { v?: unknown; s?: unknown; z?: string } | undefined
          if (!cell) continue
          const col = queryResult.selectedColumns[C]
          const isNum = col?.kind === 'number'
          cell.s = {
            font: {
              name: 'Calibri',
              sz: 10,
              bold: isHeader || isTotal || C === 0,
              color: {
                rgb: isHeader
                  ? 'FFFFFF'
                  : isTotal
                    ? C === 0
                      ? 'FBBF24'
                      : 'FFFFFF'
                    : '0F172A',
              },
            },
            fill: {
              fgColor: {
                rgb: isHeader
                  ? '0A1628'
                  : isTotal
                    ? '0F2040'
                    : R % 2 === 0
                      ? 'F8FAFC'
                      : 'FFFFFF',
              },
            },
            alignment: {
              horizontal: isNum ? 'right' : 'left',
              vertical: 'center',
            },
            border: {
              top: { style: isTotal ? 'medium' : 'thin', color: { rgb: isTotal ? 'F5A623' : 'CBD5E1' } },
              bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
              left: { style: 'thin', color: { rgb: 'E2E8F0' } },
              right: { style: 'thin', color: { rgb: 'E2E8F0' } },
            },
          }
          if (!isHeader && typeof cell.v === 'number') {
            if (col?.format === 'currency') cell.z = '₱#,##0.00'
            else if (col?.format === 'integer') cell.z = '#,##0'
            else if (col?.format === 'percent') cell.z = '0.0"%"'
            else cell.z = '#,##0.00'
          }
        }
      }

      ws['!cols'] = queryResult.selectedColumns.map((col, colIdx) => {
        let maxLen = col.label.length
        for (let r = 1; r < Math.min(matrix.length, 300); r++) {
          const len = String(matrix[r]?.[colIdx] ?? '').length
          if (len > maxLen) maxLen = len
        }
        return { wch: Math.min(42, Math.max(12, maxLen + 3)) }
      })

      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Custom Table')
      XLSX.writeFile(wb, `custom_table_${source}_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: '2.5rem' }}>
      {/* Header */}
      <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ margin: 0 }}>Table Generator</h1>
            <span
              className="badge"
              style={{
                background: '#fef3c7',
                color: '#92400e',
                fontSize: '0.7rem',
                fontWeight: 700,
              }}
            >
              Custom Report Builder
            </span>
            {scopedCenter && (
              <span
                className="badge"
                style={{
                  background: '#dbeafe',
                  color: '#1e40af',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                }}
              >
                Center Scope: {scopedCenter}
              </span>
            )}
          </div>
          <p className="page-subtitle" style={{ marginTop: 4 }}>
            Pick only the exact columns you need, filter any field, reorder columns, and export straight to Excel.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem' }}
            disabled={queryResult.selectedColumns.length === 0}
            onClick={handleCopyTsv}
          >
            {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
            {copied ? 'Copied!' : 'Copy TSV'}
          </button>
          <button
            type="button"
            className="btn btn-gold"
            style={{ fontSize: '0.78rem', padding: '0.45rem 0.85rem' }}
            disabled={exporting || queryResult.selectedColumns.length === 0 || queryResult.rows.length === 0}
            onClick={handleExportXlsx}
          >
            <FileSpreadsheet size={14} />
            {exporting ? 'Exporting…' : 'Export Excel (.xlsx)'}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem' }}
            onClick={() => window.print()}
          >
            <Printer size={14} /> Print
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem' }}
            onClick={() => setPanelOpen(o => !o)}
          >
            {panelOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            {panelOpen ? 'Hide Columns' : 'Show Columns'}
          </button>
        </div>
      </div>

      {/* Data Source Tabs */}
      <div className="card no-print" style={{ padding: '0.65rem 0.85rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', marginRight: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Data Source:
          </span>
          {visibleSources.map(src => {
            const active = src.id === source
            return (
              <button
                key={src.id}
                type="button"
                onClick={() => navigateSource(src.id, src.id === 'mfp' ? includeHistorical : false)}
                title={src.description}
                style={{
                  padding: '0.35rem 0.7rem',
                  borderRadius: 8,
                  border: active ? '1px solid var(--navy)' : '1px solid #e2e8f0',
                  background: active ? 'var(--navy)' : '#f8fafc',
                  color: active ? '#fff' : '#334155',
                  fontSize: '0.76rem',
                  fontWeight: active ? 700 : 600,
                  cursor: 'pointer',
                }}
              >
                {src.shortLabel}
              </button>
            )
          })}
        </div>

        {source === 'mfp' && (
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', color: '#475569', fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeHistorical}
              onChange={e => navigateSource('mfp', e.target.checked)}
            />
            Include historical 2019–2025
          </label>
        )}
      </div>

      {loadError && (
        <div role="alert" className="card" style={{ padding: '0.9rem 1rem', borderColor: '#fca5a5', background: '#fef2f2', color: '#991b1b', fontSize: '0.84rem' }}>
          Failed to load dataset: {loadError}
        </div>
      )}

      {/* Templates & Saved Views */}
      <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginRight: 2 }}>
          Presets:
        </span>
        {sourceDef.presets.map(p => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyPreset(p.columns, p.uniqueOnly, p.showTotals)}
            style={{
              padding: '0.28rem 0.65rem',
              borderRadius: 999,
              border: '1px solid #cbd5e1',
              background: '#fff',
              color: '#334155',
              fontSize: '0.72rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {p.label}
          </button>
        ))}

        {savedViews.map(v => (
          <span
            key={v.id}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              borderRadius: 999,
              border: '1px solid #f59e0b',
              background: '#fffbeb',
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              onClick={() => updateConfig(v.config)}
              style={{
                padding: '0.26rem 0.55rem',
                border: 'none',
                background: 'transparent',
                color: '#92400e',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              ★ {v.label}
            </button>
            <button
              type="button"
              onClick={() => handleDeleteView(v.id)}
              aria-label={`Delete view ${v.label}`}
              style={{
                padding: '0.26rem 0.45rem 0.26rem 0.1rem',
                border: 'none',
                background: 'transparent',
                color: '#b45309',
                cursor: 'pointer',
                display: 'inline-flex',
              }}
            >
              <Trash2 size={11} />
            </button>
          </span>
        ))}

        <button
          type="button"
          onClick={handleSaveView}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            padding: '0.28rem 0.6rem',
            borderRadius: 999,
            border: '1px dashed #64748b',
            background: 'transparent',
            color: '#475569',
            fontSize: '0.72rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <BookmarkPlus size={12} /> Save View
        </button>
      </div>

      {/* KPI Strip */}
      <div className="no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.75rem' }}>
        <div className="card" style={{ padding: '0.85rem 1.05rem' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>Matching Rows</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--navy)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
            {queryResult.filteredCount.toLocaleString('en-PH')}
            {queryResult.filteredCount !== queryResult.totalSourceRows && (
              <span style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 500 }}>
                {' '}/ {queryResult.totalSourceRows.toLocaleString('en-PH')}
              </span>
            )}
          </div>
        </div>
        <div className="card" style={{ padding: '0.85rem 1.05rem' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>Selected Columns</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--navy)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
            {queryResult.selectedColumns.length}
            <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 500 }}> / {sourceDef.columns.length}</span>
          </div>
        </div>
        <div className="card" style={{ padding: '0.85rem 1.05rem' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>Active Filters</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: queryResult.activeFilterCount > 0 ? '#b45309' : 'var(--navy)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
            {queryResult.activeFilterCount}
          </div>
        </div>
        <div className="card" style={{ padding: '0.85rem 1.05rem' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {firstSummableCol ? `Total ${firstSummableCol.label}` : 'Table Summary'}
          </div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
            {firstSummableCol
              ? formatTableCell(queryResult.totals[firstSummableCol.id], firstSummableCol.format)
              : '—'}
          </div>
        </div>
      </div>

      {/* Main Layout: Table Canvas | Right Columns & Filters Panel */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: panelOpen ? 'minmax(0, 1fr) 330px' : 'minmax(0, 1fr)',
          gap: '1rem',
          alignItems: 'start',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', minWidth: 0 }}>
          {/* Controls & Active Chips */}
          <div className="card no-print" style={{ padding: '0.65rem 0.9rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.65rem', fontSize: '0.76rem' }}>
              <div className="dash-search" style={{ minWidth: 180, flex: '1 1 220px', maxWidth: 320, background: '#f8fafc', padding: '0.28rem 0.65rem' }}>
                <Search size={13} color="#64748b" />
                <input
                  type="text"
                  placeholder="Quick search visible columns…"
                  value={config.search}
                  onChange={e => updateConfig({ ...config, search: e.target.value })}
                />
              </div>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#475569', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.uniqueOnly}
                  onChange={e => updateConfig({ ...config, uniqueOnly: e.target.checked })}
                />
                Unique rows only
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#475569', fontWeight: 600, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={config.showTotals}
                  onChange={e => updateConfig({ ...config, showTotals: e.target.checked })}
                />
                Totals row
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#475569', fontWeight: 600 }}>
                Rows:
                <select
                  className="form-input form-input-sm"
                  style={{ width: 'auto' }}
                  value={pageSize}
                  onChange={e => {
                    setPageSize(Number(e.target.value))
                    setPage(0)
                  }}
                >
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={250}>250</option>
                  <option value={0}>All</option>
                </select>
              </label>

              {(queryResult.activeFilterCount > 0 || config.search.trim()) && (
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.26rem 0.6rem', fontSize: '0.72rem', marginLeft: 'auto' }}
                  onClick={clearAllFilters}
                >
                  <RotateCcw size={12} /> Clear Filters
                </button>
              )}
            </div>

            {activeFilterChips.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, paddingTop: 4, borderTop: '1px solid #f1f5f9' }}>
                {activeFilterChips.map(chip => (
                  <span
                    key={chip.colId}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '0.16rem 0.5rem',
                      borderRadius: 999,
                      background: '#fef3c7',
                      color: '#92400e',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      border: '1px solid #fcd34d',
                    }}
                  >
                    {chip.label}
                    <button
                      type="button"
                      onClick={() => removeFilterChip(chip.colId)}
                      aria-label={`Remove filter ${chip.label}`}
                      style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#92400e', display: 'inline-flex', padding: 0 }}
                    >
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Live Generated Table */}
          <div className="card" style={{ padding: 0, overflow: 'hidden', border: '1px solid #cbd5e1' }}>
            {queryResult.selectedColumns.length === 0 ? (
              <div style={{ padding: '3rem 1.5rem', textAlign: 'center', color: '#64748b', fontSize: '0.9rem' }}>
                No columns selected. Check one or more columns in the <strong>Columns &amp; Filters</strong> panel to generate your table.
              </div>
            ) : (
              <>
                <div style={{ overflow: 'auto', maxHeight: '66vh' }}>
                  <table
                    style={{
                      width: '100%',
                      borderCollapse: 'separate',
                      borderSpacing: 0,
                      fontSize: '0.8rem',
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    <thead>
                      <tr>
                        {queryResult.selectedColumns.map(col => {
                          const isSorted = config.sort?.columnId === col.id
                          return (
                            <th
                              key={col.id}
                              onClick={() => handleSort(col.id)}
                              title={`Click to sort by ${col.label}`}
                              style={{
                                position: 'sticky',
                                top: 0,
                                zIndex: 10,
                                background: 'var(--navy)',
                                color: '#fff',
                                padding: '0.58rem 0.72rem',
                                textAlign: col.kind === 'number' ? 'right' : 'left',
                                fontWeight: 700,
                                whiteSpace: 'nowrap',
                                cursor: 'pointer',
                                borderRight: '1px solid rgba(255,255,255,0.16)',
                                borderBottom: '1px solid rgba(255,255,255,0.2)',
                                userSelect: 'none',
                              }}
                            >
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                {col.label}
                                {isSorted &&
                                  (config.sort?.dir === 'asc' ? (
                                    <ArrowUp size={12} color="#fbbf24" />
                                  ) : (
                                    <ArrowDown size={12} color="#fbbf24" />
                                  ))}
                              </span>
                            </th>
                          )
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {displayedRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={queryResult.selectedColumns.length}
                            style={{ textAlign: 'center', padding: '2.5rem', color: '#64748b' }}
                          >
                            No rows match the active filters.
                          </td>
                        </tr>
                      ) : (
                        displayedRows.map((row, rIdx) => (
                          <tr key={safePage * Math.max(1, pageSize) + rIdx}>
                            {queryResult.selectedColumns.map(col => (
                              <td
                                key={col.id}
                                style={{
                                  padding: '0.45rem 0.72rem',
                                  textAlign: col.kind === 'number' ? 'right' : 'left',
                                  whiteSpace: col.id === 'remarks' ? 'normal' : 'nowrap',
                                  maxWidth: col.id === 'remarks' ? 280 : undefined,
                                  background: rIdx % 2 === 1 ? '#f8fafc' : '#ffffff',
                                  color: '#1e293b',
                                  borderBottom: '1px solid #e2e8f0',
                                  borderRight: '1px solid #e2e8f0',
                                }}
                              >
                                {formatTableCell(row[col.id], col.format)}
                              </td>
                            ))}
                          </tr>
                        ))
                      )}
                    </tbody>

                    {config.showTotals &&
                      queryResult.rows.length > 0 &&
                      queryResult.selectedColumns.some(c => c.summable) && (
                        <tfoot>
                          <tr>
                            {queryResult.selectedColumns.map((col, idx) => (
                              <td
                                key={`tot-${col.id}`}
                                style={{
                                  position: 'sticky',
                                  bottom: 0,
                                  zIndex: 8,
                                  background: 'var(--navy-800)',
                                  color: idx === 0 && !col.summable ? 'var(--gold-light)' : '#ffffff',
                                  fontWeight: 800,
                                  padding: '0.55rem 0.72rem',
                                  textAlign: col.kind === 'number' ? 'right' : 'left',
                                  whiteSpace: 'nowrap',
                                  borderTop: '2px solid var(--gold)',
                                  borderRight: '1px solid rgba(255,255,255,0.14)',
                                }}
                              >
                                {col.summable
                                  ? formatTableCell(queryResult.totals[col.id], col.format)
                                  : idx === 0
                                    ? `TOTAL (${queryResult.filteredCount.toLocaleString('en-PH')})`
                                    : ''}
                              </td>
                            ))}
                          </tr>
                        </tfoot>
                      )}
                  </table>
                </div>

                {/* Pagination footer */}
                <div
                  className="no-print"
                  style={{
                    padding: '0.5rem 0.85rem',
                    background: '#f8fafc',
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                    fontSize: '0.73rem',
                    color: '#475569',
                  }}
                >
                  <span>
                    Showing{' '}
                    <strong>
                      {displayedRows.length === 0
                        ? 0
                        : pageSize <= 0
                          ? `1–${displayedRows.length}`
                          : `${safePage * pageSize + 1}–${safePage * pageSize + displayedRows.length}`}
                    </strong>{' '}
                    of <strong>{queryResult.rows.length.toLocaleString('en-PH')}</strong> row(s)
                    {config.uniqueOnly ? ' (deduplicated)' : ''}
                  </span>
                  {totalPages > 1 && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={safePage === 0}
                        style={{ padding: '0.22rem 0.6rem', fontSize: '0.72rem' }}
                        onClick={() => setPage(p => Math.max(0, p - 1))}
                      >
                        Prev
                      </button>
                      <span>
                        Page {safePage + 1} / {totalPages}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline"
                        disabled={safePage >= totalPages - 1}
                        style={{ padding: '0.22rem 0.6rem', fontSize: '0.72rem' }}
                        onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right Columns & Filters Panel */}
        {panelOpen && (
          <TableColumnPanel
            columns={sourceDef.columns}
            records={records}
            config={config}
            defaultColumns={defaultCols}
            onChange={updateConfig}
          />
        )}
      </div>
    </div>
  )
}
