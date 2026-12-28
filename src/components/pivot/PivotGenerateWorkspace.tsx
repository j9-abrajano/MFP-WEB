'use client'

import { useMemo, useState, useSyncExternalStore } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeftRight,
  BarChart3,
  BookmarkPlus,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  LayoutGrid,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  Table2,
  Trash2,
} from 'lucide-react'
import {
  computePivot,
  formatPivotValue,
  getDrilldownRows,
  matrixToCsv,
  matrixToTsv,
  PIVOT_SHOW_AS_LABELS,
  pivotResultToMatrix,
  type PivotConfig,
  type PivotRecord,
  type PivotShowAs,
  type PivotSortMode,
} from '@/lib/pivot-engine'
import {
  PIVOT_SOURCE_LIST,
  PIVOT_SOURCES,
  type PivotSourceId,
} from '@/lib/pivot-schema'
import { PivotChart } from '@/components/pivot/PivotChart'
import { PivotDrilldownModal } from '@/components/pivot/PivotDrilldownModal'
import { PivotFieldPanel } from '@/components/pivot/PivotFieldPanel'
import {
  PivotTableGrid,
  type InCellVisualMode,
} from '@/components/pivot/PivotTableGrid'

type ViewMode = 'split' | 'table' | 'chart'

type SavedPreset = {
  id: string
  label: string
  config: PivotConfig
}

type DrilldownState = {
  rowKey: string
  colKey: string
  rowLabel: string
  colLabel: string
  valueLabel: string
  formattedValue: string
}

function storageKey(source: PivotSourceId): string {
  return `mfp-pivot-presets-v1:${source}`
}

const presetListeners = new Set<() => void>()

function subscribePresets(listener: () => void): () => void {
  presetListeners.add(listener)
  if (typeof window === 'undefined') return () => { presetListeners.delete(listener) }
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key.startsWith('mfp-pivot-presets-v1:')) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    presetListeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

function readPresetsRaw(source: PivotSourceId): string {
  try {
    return window.localStorage.getItem(storageKey(source)) || '[]'
  } catch {
    return '[]'
  }
}

function writePresets(source: PivotSourceId, presets: SavedPreset[]): void {
  try {
    window.localStorage.setItem(storageKey(source), JSON.stringify(presets))
    presetListeners.forEach(fn => fn())
  } catch {
    // Ignore storage quota errors
  }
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

export function PivotGenerateWorkspace({
  source,
  includeHistorical,
  records,
  scopedCenter,
  loadError,
}: {
  source: PivotSourceId
  includeHistorical: boolean
  records: PivotRecord[]
  scopedCenter: string | null
  loadError: string | null
}) {
  const router = useRouter()
  const sourceDef = PIVOT_SOURCES[source]

  const [config, setConfig] = useState<PivotConfig>(() => sourceDef.defaultConfig)
  const [viewMode, setViewMode] = useState<ViewMode>('split')
  const [visualMode, setVisualMode] = useState<InCellVisualMode>('bars')
  const [panelOpen, setPanelOpen] = useState(true)
  const [copied, setCopied] = useState(false)
  const [exportingXlsx, setExportingXlsx] = useState(false)
  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null)
  const presetsRaw = useSyncExternalStore(
    subscribePresets,
    () => readPresetsRaw(source),
    () => '[]',
  )
  const savedPresets = useMemo<SavedPreset[]>(() => {
    try {
      const parsed = JSON.parse(presetsRaw)
      return Array.isArray(parsed) ? (parsed as SavedPreset[]) : []
    } catch {
      return []
    }
  }, [presetsRaw])

  const pivotResult = useMemo(
    () => computePivot(records, config, sourceDef.fields),
    [records, config, sourceDef.fields],
  )

  const drilldownRows = useMemo(() => {
    if (!drilldown) return []
    return getDrilldownRows(records, config, drilldown.rowKey, drilldown.colKey)
  }, [drilldown, records, config])

  function navigateSource(nextSource: PivotSourceId, nextHistory = false) {
    const qs = new URLSearchParams()
    qs.set('source', nextSource)
    if (nextSource === 'mfp' && nextHistory) qs.set('history', '1')
    router.push(`/pivot-generate?${qs.toString()}`)
  }

  function swapRowsAndCols() {
    setConfig(prev => ({
      ...prev,
      rows: prev.cols,
      cols: prev.rows,
    }))
  }

  function clearLayout() {
    setConfig({
      ...sourceDef.defaultConfig,
      rows: [],
      cols: [],
      values: [],
      filters: {},
    })
  }

  function handleSavePreset() {
    const name = window.prompt('Name this pivot view preset:')
    if (!name || !name.trim()) return
    const next: SavedPreset[] = [
      ...savedPresets,
      { id: `custom_${savedPresets.length + 1}_${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`, label: name.trim(), config },
    ]
    writePresets(source, next)
  }

  function handleDeletePreset(presetId: string) {
    const next = savedPresets.filter(p => p.id !== presetId)
    writePresets(source, next)
  }

  function handleExportCsv() {
    const matrix = pivotResultToMatrix(pivotResult, config, sourceDef.fields)
    const csv = matrixToCsv(matrix)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pivot_${source}_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleCopyTsv() {
    const matrix = pivotResultToMatrix(pivotResult, config, sourceDef.fields)
    const tsv = matrixToTsv(matrix)
    try {
      await navigator.clipboard.writeText(tsv)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Fallback: ignore if clipboard blocked
    }
  }

  async function handleExportXlsx() {
    setExportingXlsx(true)
    try {
      const mod = (await import('xlsx-js-style')) as unknown as {
        default?: XlsxStyleModule
      } & Partial<XlsxStyleModule>
      const XLSX = (mod.default || mod) as XlsxStyleModule
      const matrix = pivotResultToMatrix(pivotResult, config, sourceDef.fields)
      const ws = XLSX.utils.aoa_to_sheet(matrix)

      const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
      const totalRowIdx = config.showColGrandTotal && pivotResult.rowEntries.length > 0 ? range.e.r : -1
      const numDimCols = Math.max(1, config.rows.length)

      // Match DA-PCC navy/gold styling on header and totals
      for (let R = range.s.r; R <= range.e.r; R++) {
        const isHeader = R === 0
        const isGrandTotal = R === totalRowIdx
        const dataRow = R > 0 && !isGrandTotal ? pivotResult.rowEntries[R - 1] : null
        const isSubtotal = Boolean(dataRow?.isSubtotal)

        for (let C = range.s.c; C <= range.e.c; C++) {
          const addr = XLSX.utils.encode_cell({ r: R, c: C })
          const cell = ws[addr] as { v?: unknown; s?: unknown; z?: string } | undefined
          if (!cell) continue
          cell.s = {
            font: {
              name: 'Calibri',
              sz: 10,
              bold: isHeader || isGrandTotal || isSubtotal || C === 0,
              color: { rgb: isHeader || isGrandTotal ? 'FFFFFF' : '0F172A' },
            },
            fill: {
              fgColor: {
                rgb: isHeader
                  ? '0A1628'
                  : isGrandTotal
                    ? '162D55'
                    : isSubtotal
                      ? 'FEF9C3'
                      : R % 2 === 0
                        ? 'F8FAFC'
                        : 'FFFFFF',
              },
            },
            alignment: {
              horizontal: C < numDimCols ? 'left' : 'right',
              vertical: 'center',
            },
            border: {
              top: { style: isGrandTotal ? 'medium' : 'thin', color: { rgb: isGrandTotal ? 'F5A623' : 'CBD5E1' } },
              bottom: { style: isSubtotal || isGrandTotal ? 'thin' : 'thin', color: { rgb: 'CBD5E1' } },
              left: { style: 'thin', color: { rgb: 'E2E8F0' } },
              right: { style: 'thin', color: { rgb: 'E2E8F0' } },
            },
          }
          if (!isHeader && C >= numDimCols && typeof cell.v === 'number') {
            cell.z = config.showAs !== 'normal' ? '0.0"%"' : '#,##0.##'
          }
        }
      }

      ws['!cols'] = matrix[0].map((hdr, colIdx) => {
        let maxLen = String(hdr ?? '').length
        for (let r = 1; r < matrix.length; r++) {
          const len = String(matrix[r]?.[colIdx] ?? '').length
          if (len > maxLen) maxLen = len
        }
        return { wch: Math.min(38, Math.max(12, maxLen + 3)) }
      })

      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, 'Pivot Table')
      XLSX.writeFile(wb, `pivot_${source}_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } finally {
      setExportingXlsx(false)
    }
  }

  const primaryMeta = pivotResult.valueMeta[0]
  const primaryGrand = primaryMeta ? pivotResult.grandTotals[primaryMeta.id]?.display ?? null : null
  const activeFilterCount = Object.entries(config.filters).filter(([, allowed]) => {
    return Array.isArray(allowed)
  }).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: '2rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ margin: 0 }}>Pivot Generate</h1>
            <span
              className="badge"
              style={{
                background: '#fef3c7',
                color: '#92400e',
                fontSize: '0.7rem',
                fontWeight: 700,
              }}
            >
              Excel-Style Analytics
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
            Build interactive Excel-style pivot tables with in-cell bars/heatmaps, drill-down details, charts, and .xlsx export.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          <button type="button" className="btn btn-outline" style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem' }} onClick={handleCopyTsv}>
            {copied ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
            {copied ? 'Copied!' : 'Copy TSV'}
          </button>
          <button type="button" className="btn btn-outline" style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem' }} onClick={handleExportCsv}>
            <Download size={14} />
            CSV
          </button>
          <button
            type="button"
            className="btn btn-gold"
            style={{ fontSize: '0.78rem', padding: '0.45rem 0.85rem' }}
            disabled={exportingXlsx || pivotResult.filteredRowCount === 0}
            onClick={handleExportXlsx}
          >
            <FileSpreadsheet size={14} />
            {exportingXlsx ? 'Exporting…' : 'Export Excel (.xlsx)'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem' }}
            onClick={() => setPanelOpen(o => !o)}
          >
            {panelOpen ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            {panelOpen ? 'Hide Fields' : 'Show Fields'}
          </button>
        </div>
      </div>

      {/* Data source tabs */}
      <div className="card" style={{ padding: '0.65rem 0.85rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', marginRight: 4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Data Source:
          </span>
          {PIVOT_SOURCE_LIST.map(src => {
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

      {/* Quick Presets */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', marginRight: 2 }}>
          Templates:
        </span>
        {sourceDef.presets.map(p => (
          <button
            key={p.id}
            type="button"
            onClick={() => setConfig(p.config)}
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

        {savedPresets.map(p => (
          <span
            key={p.id}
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
              onClick={() => setConfig(p.config)}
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
              ★ {p.label}
            </button>
            <button
              type="button"
              onClick={() => handleDeletePreset(p.id)}
              aria-label={`Delete preset ${p.label}`}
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
          onClick={handleSavePreset}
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
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.75rem' }}>
        <div className="card" style={{ padding: '0.8rem 1rem' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>Source Rows</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--navy)', marginTop: 2 }}>
            {pivotResult.filteredRowCount.toLocaleString('en-PH')}
            {pivotResult.filteredRowCount !== pivotResult.totalSourceRows && (
              <span style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 500 }}>
                {' '}/ {pivotResult.totalSourceRows.toLocaleString('en-PH')}
              </span>
            )}
          </div>
        </div>
        <div className="card" style={{ padding: '0.8rem 1rem' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {primaryMeta?.label || 'Grand Total'}
          </div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--navy)', marginTop: 2 }}>
            {primaryMeta
              ? formatPivotValue(primaryGrand, primaryMeta.format, config.emptyDisplay)
              : '—'}
          </div>
        </div>
        <div className="card" style={{ padding: '0.8rem 1rem' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>Pivot Matrix Size</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--navy)', marginTop: 2 }}>
            {pivotResult.rowEntries.filter(r => !r.isSubtotal).length} × {pivotResult.colEntries.length}
          </div>
        </div>
        <div className="card" style={{ padding: '0.8rem 1rem' }}>
          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 600 }}>Active Filters</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 800, color: activeFilterCount > 0 ? '#b45309' : 'var(--navy)', marginTop: 2 }}>
            {activeFilterCount}
          </div>
        </div>
      </div>

      {/* Main workspace: Left (Toolbar + Pivot + Chart) | Right (PivotTable Fields) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: panelOpen ? 'minmax(0, 1fr) 310px' : 'minmax(0, 1fr)',
          gap: '1rem',
          alignItems: 'start',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', minWidth: 0 }}>
          {/* Controls bar */}
          <div className="card" style={{ padding: '0.65rem 0.85rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem', fontSize: '0.74rem' }}>
            {/* View Mode */}
            <div style={{ display: 'inline-flex', border: '1px solid #cbd5e1', borderRadius: 8, overflow: 'hidden' }}>
              {(
                [
                  { id: 'split', label: 'Split', icon: LayoutGrid },
                  { id: 'table', label: 'Table', icon: Table2 },
                  { id: 'chart', label: 'Chart', icon: BarChart3 },
                ] as const
              ).map(m => {
                const Icon = m.icon
                const active = viewMode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '0.32rem 0.6rem',
                      border: 'none',
                      background: active ? 'var(--navy)' : '#fff',
                      color: active ? '#fff' : '#475569',
                      fontWeight: 600,
                      fontSize: '0.73rem',
                      cursor: 'pointer',
                    }}
                  >
                    <Icon size={13} /> {m.label}
                  </button>
                )
              })}
            </div>

            {/* In-cell formatting */}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: '#475569' }}>
              Cells:
              <select
                value={visualMode}
                onChange={e => setVisualMode(e.target.value as InCellVisualMode)}
                className="form-input form-input-sm"
                style={{ width: 'auto' }}
              >
                <option value="bars">Data Bars</option>
                <option value="heatmap">Heatmap</option>
                <option value="plain">Plain Numbers</option>
              </select>
            </label>

            {/* Show Values As */}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: '#475569' }}>
              Show As:
              <select
                value={config.showAs}
                onChange={e => setConfig({ ...config, showAs: e.target.value as PivotShowAs })}
                className="form-input form-input-sm"
                style={{ width: 'auto' }}
              >
                {(Object.keys(PIVOT_SHOW_AS_LABELS) as PivotShowAs[]).map(key => (
                  <option key={key} value={key}>
                    {PIVOT_SHOW_AS_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>

            {/* Sort Rows */}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 600, color: '#475569' }}>
              Sort Rows:
              <select
                value={config.rowSort}
                onChange={e => setConfig({ ...config, rowSort: e.target.value as PivotSortMode })}
                className="form-input form-input-sm"
                style={{ width: 'auto' }}
              >
                <option value="value_desc">Value (High → Low)</option>
                <option value="value_asc">Value (Low → High)</option>
                <option value="label_asc">Label (A → Z)</option>
                <option value="label_desc">Label (Z → A)</option>
              </select>
            </label>

            {/* Toggles */}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#475569', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.showSubtotals}
                onChange={e => setConfig({ ...config, showSubtotals: e.target.checked })}
              />
              Subtotals
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#475569', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.showRowGrandTotal}
                onChange={e => setConfig({ ...config, showRowGrandTotal: e.target.checked })}
              />
              Row Total
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#475569', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.showColGrandTotal}
                onChange={e => setConfig({ ...config, showColGrandTotal: e.target.checked })}
              />
              Col Total
            </label>

            {/* Actions */}
            <div style={{ display: 'inline-flex', gap: 4, marginLeft: 'auto' }}>
              <button
                type="button"
                onClick={swapRowsAndCols}
                title="Swap Rows and Columns"
                className="btn btn-outline"
                style={{ padding: '0.28rem 0.55rem', fontSize: '0.72rem' }}
              >
                <ArrowLeftRight size={12} /> Swap
              </button>
              <button
                type="button"
                onClick={clearLayout}
                title="Clear all fields"
                className="btn btn-outline"
                style={{ padding: '0.28rem 0.55rem', fontSize: '0.72rem' }}
              >
                <RotateCcw size={12} /> Clear
              </button>
            </div>
          </div>

          {/* Pivot Table */}
          {(viewMode === 'split' || viewMode === 'table') && (
            <PivotTableGrid
              result={pivotResult}
              config={config}
              fields={sourceDef.fields}
              visualMode={visualMode}
              onCellClick={setDrilldown}
            />
          )}

          {/* Chart Representation */}
          {(viewMode === 'split' || viewMode === 'chart') && (
            <PivotChart
              result={pivotResult}
              config={config}
              height={viewMode === 'chart' ? 480 : 360}
            />
          )}
        </div>

        {/* Right PivotTable Fields Pane */}
        {panelOpen && (
          <PivotFieldPanel
            fields={sourceDef.fields}
            records={records}
            config={config}
            onChange={setConfig}
          />
        )}
      </div>

      {/* Cell Drilldown Modal */}
      {drilldown && (
        <PivotDrilldownModal
          title={`${drilldown.rowLabel} · ${drilldown.colLabel}`}
          subtitle={`${drilldown.valueLabel}: ${drilldown.formattedValue} (${drilldownRows.length} contributing row${drilldownRows.length === 1 ? '' : 's'})`}
          rows={drilldownRows}
          fields={sourceDef.fields}
          onClose={() => setDrilldown(null)}
        />
      )}
    </div>
  )
}
