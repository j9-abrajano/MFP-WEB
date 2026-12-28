'use client'

import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  Edit2,
  FileSpreadsheet,
  Milk,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import {
  aggregateIncomeSeries,
  computePeriodComparison,
  coopEntriesToMatrix,
  coopSummaryToMatrix,
  filterCoopIncomeRows,
  formatCompactPhp,
  formatPhp,
  formatWeekRange,
  getCoopRegions,
  matrixToCsv,
  missingCoopsToMatrix,
  MONTH_OPTIONS,
  normalizeToMonday,
  QUARTER_OPTIONS,
  sortRegions,
  summarizeByCooperative,
  summarizeByRegion,
  type CoopIncomeFilter,
  type CoopIncomeRecord,
  type CoopOption,
  type IncomeGranularity,
} from '@/lib/coop-income'

type ChartKind = 'bar' | 'stacked' | 'line' | 'area'
type ActiveTab = 'summary' | 'entries' | 'missing'

type ModalDraft = {
  id: string | null
  cooperative_id: string
  week_start: string
  estimated_income: string
  mfp_income: string
  other_income: string
  active_farmers: string
  milk_volume_liters: string
  remarks: string
}

const REGION_COLORS = [
  '#162d55',
  '#f5a623',
  '#0ea5e9',
  '#16a34a',
  '#7c3aed',
  '#dc2626',
  '#0d9488',
  '#ea580c',
  '#4f46e5',
  '#db2777',
  '#64748b',
  '#ca8a04',
]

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

function styleSheet(XLSX: XlsxStyleModule, matrix: Array<Array<string | number>>): XlsxWorksheet {
  const ws = XLSX.utils.aoa_to_sheet(matrix)
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1')
  for (let R = range.s.r; R <= range.e.r; R++) {
    const isHeader = R === 0
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C })
      const cell = ws[addr] as { v?: unknown; s?: unknown; z?: string } | undefined
      if (!cell) continue
      cell.s = {
        font: {
          name: 'Calibri',
          sz: 10,
          bold: isHeader || C === 0,
          color: { rgb: isHeader ? 'FFFFFF' : '0F172A' },
        },
        fill: {
          fgColor: { rgb: isHeader ? '0A1628' : R % 2 === 0 ? 'F8FAFC' : 'FFFFFF' },
        },
        alignment: {
          horizontal: typeof cell.v === 'number' ? 'right' : 'left',
          vertical: 'center',
        },
        border: {
          top: { style: 'thin', color: { rgb: 'CBD5E1' } },
          bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
          left: { style: 'thin', color: { rgb: 'E2E8F0' } },
          right: { style: 'thin', color: { rgb: 'E2E8F0' } },
        },
      }
      if (!isHeader && typeof cell.v === 'number') {
        cell.z = '#,##0.00'
      }
    }
  }
  ws['!cols'] = (matrix[0] || []).map((hdr, colIdx) => {
    let maxLen = String(hdr ?? '').length
    for (let r = 1; r < matrix.length; r++) {
      const len = String(matrix[r]?.[colIdx] ?? '').length
      if (len > maxLen) maxLen = len
    }
    return { wch: Math.min(40, Math.max(12, maxLen + 3)) }
  })
  return ws
}

function RegionPills({ regions }: { regions: string[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center', maxWidth: 220, margin: '0 auto' }}>
      {regions.map(reg => {
        const unassigned = reg === 'Unassigned'
        return (
          <span
            key={reg}
            style={{
              display: 'inline-block',
              padding: '0.12rem 0.45rem',
              borderRadius: 999,
              fontSize: '0.68rem',
              fontWeight: 600,
              whiteSpace: 'nowrap',
              background: unassigned ? '#f1f5f9' : '#e0e7ff',
              color: unassigned ? '#64748b' : '#3730a3',
            }}
          >
            {reg}
          </span>
        )
      })}
    </div>
  )
}

export function CoopIncomeTracker({
  cooperatives,
  initialEntries,
  currentWeekStart,
  canEdit,
  userRole,
  loadError,
  missingMigration,
}: {
  cooperatives: CoopOption[]
  initialEntries: CoopIncomeRecord[]
  currentWeekStart: string
  canEdit: boolean
  userRole: string
  loadError: string | null
  missingMigration: boolean
}) {
  const defaultYear = Number(currentWeekStart.slice(0, 4)) || 2026
  const [entries, setEntries] = useState<CoopIncomeRecord[]>(initialEntries)
  const [granularity, setGranularity] = useState<IncomeGranularity>('monthly')
  const [selectedYear, setSelectedYear] = useState<number | null>(defaultYear)
  const [selectedMonth, setSelectedMonth] = useState<number | null>(null)
  const [selectedQuarter, setSelectedQuarter] = useState<number | null>(null)
  const [selectedWeek, setSelectedWeek] = useState<string>('')
  const [selectedRegion, setSelectedRegion] = useState<string>('')
  const [selectedCoopId, setSelectedCoopId] = useState<string>('')
  const [search, setSearch] = useState<string>('')
  const [chartKind, setChartKind] = useState<ChartKind>('bar')
  const [activeTab, setActiveTab] = useState<ActiveTab>('summary')
  const [exporting, setExporting] = useState(false)

  // Admin add/edit modal state
  const [modalDraft, setModalDraft] = useState<ModalDraft | null>(null)
  const [modalSaving, setModalSaving] = useState(false)
  const [modalError, setModalError] = useState('')
  const [banner, setBanner] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const availableYears = useMemo(() => {
    const set = new Set<number>([defaultYear])
    for (const e of entries) set.add(e.year)
    return Array.from(set).sort((a, b) => b - a)
  }, [entries, defaultYear])

  const availableRegions = useMemo(() => {
    const set = new Set<string>()
    for (const c of cooperatives) {
      for (const r of getCoopRegions(c)) {
        set.add(r)
      }
    }
    return sortRegions(set)
  }, [cooperatives])

  const availableWeeks = useMemo(() => {
    const map = new Map<string, { week_start: string; week_end: string; week_number: number }>()
    for (const e of entries) {
      if (selectedYear && e.year !== selectedYear) continue
      if (!map.has(e.week_start)) {
        map.set(e.week_start, {
          week_start: e.week_start,
          week_end: e.week_end,
          week_number: e.week_number,
        })
      }
    }
    return Array.from(map.values()).sort((a, b) => b.week_start.localeCompare(a.week_start))
  }, [entries, selectedYear])

  const activeFilter: CoopIncomeFilter = useMemo(
    () => ({
      year: granularity === 'yearly' ? null : selectedYear,
      month: granularity === 'monthly' ? selectedMonth : null,
      quarter: granularity === 'quarterly' ? selectedQuarter : null,
      weekStart: granularity === 'weekly' && selectedWeek ? selectedWeek : null,
      region: selectedRegion || null,
      cooperativeId: selectedCoopId || null,
      search: search || null,
    }),
    [granularity, selectedYear, selectedMonth, selectedQuarter, selectedWeek, selectedRegion, selectedCoopId, search],
  )

  const filteredEntries = useMemo(
    () => filterCoopIncomeRows(entries, activeFilter),
    [entries, activeFilter],
  )

  const trendSeries = useMemo(
    () => aggregateIncomeSeries(filteredEntries, granularity, activeFilter.year),
    [filteredEntries, granularity, activeFilter.year],
  )

  const { submitted: coopSummary, missing: missingCoops } = useMemo(
    () => summarizeByCooperative(filteredEntries, cooperatives, selectedRegion, search),
    [filteredEntries, cooperatives, selectedRegion, search],
  )

  const regionSummary = useMemo(
    () => summarizeByRegion(filteredEntries),
    [filteredEntries],
  )

  const comparison = useMemo(
    () => computePeriodComparison(entries, granularity, activeFilter),
    [entries, granularity, activeFilter],
  )

  const totals = useMemo(() => {
    let totalIncome = 0
    let mfpIncome = 0
    let otherIncome = 0
    let milkVolume = 0
    let farmerIncomeSum = 0
    let farmerSum = 0
    const reportingCoops = new Set<string>()
    for (const r of filteredEntries) {
      totalIncome += r.estimated_income
      mfpIncome += r.mfp_income || 0
      otherIncome += r.other_income || 0
      milkVolume += r.milk_volume_liters || 0
      reportingCoops.add(r.cooperative_id)
      if (r.active_farmers && r.active_farmers > 0) {
        farmerIncomeSum += r.estimated_income
        farmerSum += r.active_farmers
      }
    }
    const activeScopedCoops = cooperatives.filter(c => {
      if (c.is_active === false) return false
      if (selectedRegion && !getCoopRegions(c).includes(selectedRegion)) return false
      return true
    }).length
    const avgPerCoop = reportingCoops.size > 0 ? totalIncome / reportingCoops.size : 0
    const avgPerFarmer = farmerSum > 0 ? farmerIncomeSum / farmerSum : null
    const compliancePct =
      activeScopedCoops > 0
        ? Math.min(100, Math.round((reportingCoops.size / activeScopedCoops) * 1000) / 10)
        : 0
    return {
      totalIncome,
      mfpIncome,
      otherIncome,
      milkVolume,
      reportingCount: reportingCoops.size,
      activeScopedCoops,
      compliancePct,
      avgPerCoop,
      avgPerFarmer,
      topCoop: coopSummary[0] || null,
    }
  }, [filteredEntries, cooperatives, selectedRegion, coopSummary])

  const topCoopChartData = useMemo(
    () =>
      coopSummary.slice(0, 10).map(r => ({
        name: r.shortName.length > 20 ? `${r.shortName.slice(0, 19)}…` : r.shortName,
        fullName: r.name,
        income: r.totalIncome,
      })),
    [coopSummary],
  )

  function handleGranularityChange(next: IncomeGranularity) {
    setGranularity(next)
    if (next === 'yearly') {
      setSelectedYear(null)
    } else if (selectedYear === null) {
      setSelectedYear(defaultYear)
    }
    if (next !== 'monthly') setSelectedMonth(null)
    if (next !== 'quarterly') setSelectedQuarter(null)
    if (next !== 'weekly') setSelectedWeek('')
  }

  function resetFilters() {
    setGranularity('monthly')
    setSelectedYear(defaultYear)
    setSelectedMonth(null)
    setSelectedQuarter(null)
    setSelectedWeek('')
    setSelectedRegion('')
    setSelectedCoopId('')
    setSearch('')
  }

  function openNewModal(coopId = '') {
    setModalError('')
    setModalDraft({
      id: null,
      cooperative_id: coopId || (cooperatives[0]?.id ?? ''),
      week_start: selectedWeek || currentWeekStart,
      estimated_income: '',
      mfp_income: '',
      other_income: '',
      active_farmers: '',
      milk_volume_liters: '',
      remarks: '',
    })
  }

  function openEditModal(row: CoopIncomeRecord) {
    setModalError('')
    setModalDraft({
      id: row.id,
      cooperative_id: row.cooperative_id,
      week_start: row.week_start,
      estimated_income: String(row.estimated_income),
      mfp_income: row.mfp_income === null ? '' : String(row.mfp_income),
      other_income: row.other_income === null ? '' : String(row.other_income),
      active_farmers: row.active_farmers === null ? '' : String(row.active_farmers),
      milk_volume_liters: row.milk_volume_liters === null ? '' : String(row.milk_volume_liters),
      remarks: row.remarks || '',
    })
  }

  async function handleSaveModal(e: React.FormEvent) {
    e.preventDefault()
    if (!modalDraft) return
    setModalSaving(true)
    setModalError('')
    setBanner(null)
    try {
      const normalizedWeek = normalizeToMonday(modalDraft.week_start).week_start
      const isEdit = Boolean(modalDraft.id)
      const res = await fetch(
        isEdit ? `/api/coop-income/${modalDraft.id}` : '/api/coop-income',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cooperative_id: modalDraft.cooperative_id,
            week_start: normalizedWeek,
            estimated_income: modalDraft.estimated_income,
            mfp_income: modalDraft.mfp_income === '' ? null : modalDraft.mfp_income,
            other_income: modalDraft.other_income === '' ? null : modalDraft.other_income,
            active_farmers: modalDraft.active_farmers === '' ? null : modalDraft.active_farmers,
            milk_volume_liters: modalDraft.milk_volume_liters === '' ? null : modalDraft.milk_volume_liters,
            remarks: modalDraft.remarks,
          }),
        },
      )
      const json = (await res.json()) as { entry?: CoopIncomeRecord; error?: string }
      if (!res.ok || !json.entry) {
        setModalError(json.error || 'Could not save entry.')
        return
      }
      const saved = json.entry
      setEntries(prev => {
        const filtered = prev.filter(
          item => item.id !== saved.id && !(item.cooperative_id === saved.cooperative_id && item.week_start === saved.week_start),
        )
        return [saved, ...filtered].sort((a, b) => b.week_start.localeCompare(a.week_start))
      })
      setModalDraft(null)
      setBanner({
        kind: 'success',
        text: `Saved weekly income for ${saved.cooperatives?.short_name || saved.cooperatives?.name || 'cooperative'} (${formatWeekRange(saved.week_start, saved.week_end, saved.week_number)}).`,
      })
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Network error.')
    } finally {
      setModalSaving(false)
    }
  }

  async function handleDelete(row: CoopIncomeRecord) {
    const label = `${row.cooperatives?.short_name || row.cooperatives?.name || 'this cooperative'} (${formatWeekRange(row.week_start, row.week_end, row.week_number)})`
    if (!window.confirm(`Delete weekly income record for ${label}?`)) return
    setBanner(null)
    try {
      const res = await fetch(`/api/coop-income/${row.id}`, { method: 'DELETE' })
      const json = (await res.json()) as { error?: string }
      if (!res.ok) {
        setBanner({ kind: 'error', text: json.error || 'Failed to delete entry.' })
        return
      }
      setEntries(prev => prev.filter(item => item.id !== row.id))
      setBanner({ kind: 'success', text: `Deleted entry for ${label}.` })
    } catch (err) {
      setBanner({ kind: 'error', text: err instanceof Error ? err.message : 'Network error.' })
    }
  }

  function handleExportCsv() {
    const matrix =
      activeTab === 'entries'
        ? coopEntriesToMatrix(filteredEntries)
        : activeTab === 'missing'
          ? missingCoopsToMatrix(missingCoops)
          : coopSummaryToMatrix(coopSummary)
    const csv = matrixToCsv(matrix)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `coop_income_${activeTab}_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  async function handleExportXlsx() {
    setExporting(true)
    try {
      const mod = (await import('xlsx-js-style')) as unknown as {
        default?: XlsxStyleModule
      } & Partial<XlsxStyleModule>
      const XLSX = (mod.default || mod) as XlsxStyleModule
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, styleSheet(XLSX, coopSummaryToMatrix(coopSummary)), 'Coop Summary')
      XLSX.utils.book_append_sheet(wb, styleSheet(XLSX, coopEntriesToMatrix(filteredEntries)), 'Weekly Entries')
      XLSX.utils.book_append_sheet(wb, styleSheet(XLSX, missingCoopsToMatrix(missingCoops)), 'Not Yet Submitted')
      XLSX.writeFile(wb, `coop_income_tracker_${granularity}_${new Date().toISOString().slice(0, 10)}.xlsx`)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', paddingBottom: '2.5rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ margin: 0 }}>Coop / Farmer Income Tracker</h1>
            <span
              className="badge"
              style={{
                background: canEdit ? '#fef3c7' : '#e0e7ff',
                color: canEdit ? '#92400e' : '#3730a3',
                fontSize: '0.7rem',
                fontWeight: 700,
              }}
            >
              {canEdit ? 'Super Admin · Full Access' : `${userRole.replace('_', ' ').toUpperCase()} · Read-Only`}
            </span>
          </div>
          <p className="page-subtitle" style={{ marginTop: 4 }}>
            Track estimated weekly, monthly, quarterly, and yearly income submitted by dairy cooperatives.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
          <button type="button" className="btn btn-outline" style={{ fontSize: '0.78rem', padding: '0.45rem 0.75rem' }} onClick={handleExportCsv}>
            <Download size={14} /> CSV
          </button>
          <button
            type="button"
            className="btn btn-outline"
            style={{ fontSize: '0.78rem', padding: '0.45rem 0.85rem' }}
            disabled={exporting}
            onClick={handleExportXlsx}
          >
            <FileSpreadsheet size={14} />
            {exporting ? 'Exporting…' : 'Export Excel (.xlsx)'}
          </button>
          {canEdit && (
            <button
              type="button"
              className="btn btn-gold"
              style={{ fontSize: '0.78rem', padding: '0.45rem 0.9rem' }}
              disabled={missingMigration}
              onClick={() => openNewModal()}
            >
              <Plus size={15} /> Record Weekly Income
            </button>
          )}
        </div>
      </div>

      {missingMigration ? (
        <div role="alert" className="card" style={{ padding: '1rem 1.25rem', borderColor: '#fcd34d', background: '#fffbeb', color: '#92400e', fontSize: '0.86rem' }}>
          <strong>Database migration pending:</strong> Apply{' '}
          <code>supabase/migrations/20261228110000_cooperative_weekly_income.sql</code> in Supabase SQL Editor to create the{' '}
          <code>cooperative_weekly_income</code> table and enable cooperative login accounts.
        </div>
      ) : loadError ? (
        <div role="alert" className="card" style={{ padding: '1rem 1.25rem', borderColor: '#fca5a5', background: '#fef2f2', color: '#991b1b', fontSize: '0.86rem' }}>
          Failed to load data: {loadError}
        </div>
      ) : null}

      {banner && (
        <div
          role="status"
          style={{
            padding: '0.65rem 1rem',
            borderRadius: 10,
            fontSize: '0.82rem',
            fontWeight: 600,
            background: banner.kind === 'success' ? '#dcfce7' : '#fee2e2',
            color: banner.kind === 'success' ? '#166534' : '#991b1b',
            border: `1px solid ${banner.kind === 'success' ? '#86efac' : '#fca5a5'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'inherit' }}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="card" style={{ padding: '0.8rem 1rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.65rem', fontSize: '0.78rem' }}>
        <div style={{ display: 'inline-flex', border: '1px solid #cbd5e1', borderRadius: 8, overflow: 'hidden' }}>
          {(['weekly', 'monthly', 'quarterly', 'yearly'] as IncomeGranularity[]).map(mode => {
            const active = granularity === mode
            return (
              <button
                key={mode}
                type="button"
                onClick={() => handleGranularityChange(mode)}
                style={{
                  padding: '0.36rem 0.7rem',
                  border: 'none',
                  background: active ? 'var(--navy)' : '#fff',
                  color: active ? '#fff' : '#475569',
                  fontWeight: active ? 700 : 600,
                  fontSize: '0.75rem',
                  cursor: 'pointer',
                  textTransform: 'capitalize',
                }}
              >
                {mode}
              </button>
            )
          })}
        </div>

        {granularity !== 'yearly' && (
          <select
            className="form-input form-input-sm"
            style={{ width: 'auto' }}
            value={selectedYear ?? defaultYear}
            onChange={e => setSelectedYear(Number(e.target.value))}
            aria-label="Filter year"
          >
            {availableYears.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        )}

        {granularity === 'monthly' && (
          <select
            className="form-input form-input-sm"
            style={{ width: 'auto' }}
            value={selectedMonth ?? ''}
            onChange={e => setSelectedMonth(e.target.value ? Number(e.target.value) : null)}
            aria-label="Filter month"
          >
            <option value="">All Months</option>
            {MONTH_OPTIONS.map(m => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
        )}

        {granularity === 'quarterly' && (
          <select
            className="form-input form-input-sm"
            style={{ width: 'auto' }}
            value={selectedQuarter ?? ''}
            onChange={e => setSelectedQuarter(e.target.value ? Number(e.target.value) : null)}
            aria-label="Filter quarter"
          >
            <option value="">All Quarters</option>
            {QUARTER_OPTIONS.map(q => (
              <option key={q.value} value={q.value}>{q.label}</option>
            ))}
          </select>
        )}

        {granularity === 'weekly' && (
          <select
            className="form-input form-input-sm"
            style={{ width: 'auto' }}
            value={selectedWeek}
            onChange={e => setSelectedWeek(e.target.value)}
            aria-label="Filter week"
          >
            <option value="">All Weeks</option>
            {availableWeeks.map(w => (
              <option key={w.week_start} value={w.week_start}>
                {formatWeekRange(w.week_start, w.week_end, w.week_number)}
              </option>
            ))}
          </select>
        )}

        <select
          className="form-input form-input-sm"
          style={{ width: 'auto' }}
          value={selectedRegion}
          onChange={e => setSelectedRegion(e.target.value)}
          aria-label="Filter region"
        >
          <option value="">All Regions</option>
          {availableRegions.map(r => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        <select
          className="form-input form-input-sm"
          style={{ width: 'auto', maxWidth: 230 }}
          value={selectedCoopId}
          onChange={e => setSelectedCoopId(e.target.value)}
          aria-label="Filter cooperative"
        >
          <option value="">All Cooperatives</option>
          {cooperatives.map(c => (
            <option key={c.id} value={c.id}>{c.short_name || c.name}</option>
          ))}
        </select>

        <div className="dash-search" style={{ minWidth: 160, flex: '1 1 180px', maxWidth: 260, background: '#f8fafc' }}>
          <Search size={13} color="#64748b" />
          <input
            type="text"
            placeholder="Search coop or remark…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>

        <button
          type="button"
          className="btn btn-outline"
          style={{ padding: '0.3rem 0.6rem', fontSize: '0.73rem', marginLeft: 'auto' }}
          onClick={resetFilters}
        >
          <RotateCcw size={12} /> Reset
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b' }}>Total Est. Income</span>
            <Wallet size={17} color="var(--navy)" />
          </div>
          <div style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--navy)', marginTop: 6 }}>
            {formatPhp(totals.totalIncome)}
          </div>
          <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: '0.72rem' }}>
            {comparison.deltaPct !== null && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  fontWeight: 700,
                  color: comparison.deltaPct >= 0 ? '#15803d' : '#dc2626',
                }}
              >
                {comparison.deltaPct >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                {Math.abs(comparison.deltaPct).toFixed(1)}% {comparison.label}
              </span>
            )}
            {(totals.mfpIncome > 0 || totals.otherIncome > 0) && (
              <span style={{ color: '#64748b' }}>
                MFP {formatCompactPhp(totals.mfpIncome)} · Other {formatCompactPhp(totals.otherIncome)}
              </span>
            )}
          </div>
        </div>

        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b' }}>Avg Income / Coop & Farmer</span>
            <Users size={17} color="#15803d" />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--navy)', marginTop: 6 }}>
            {formatPhp(totals.avgPerCoop)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 6 }}>
            Est. / farmer:{' '}
            <strong style={{ color: '#15803d' }}>
              {totals.avgPerFarmer !== null ? formatPhp(totals.avgPerFarmer) : '—'}
            </strong>
          </div>
        </div>

        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b' }}>Reporting Compliance</span>
            <Building2 size={17} color="#d97706" />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--navy)', marginTop: 6 }}>
            {totals.reportingCount} / {totals.activeScopedCoops}
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#64748b', marginLeft: 6 }}>
              ({totals.compliancePct.toFixed(1)}%)
            </span>
          </div>
          <div style={{ height: 6, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden', marginTop: 8 }}>
            <div style={{ height: '100%', width: `${totals.compliancePct}%`, background: '#16a34a' }} />
          </div>
        </div>

        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#64748b' }}>Milk Volume & Top Coop</span>
            <Milk size={17} color="#0284c7" />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--navy)', marginTop: 6 }}>
            {totals.milkVolume.toLocaleString('en-PH', { maximumFractionDigits: 1 })} L
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Top:{' '}
            <strong style={{ color: 'var(--navy)' }}>
              {totals.topCoop ? `${totals.topCoop.shortName} (${formatCompactPhp(totals.topCoop.totalIncome)})` : '—'}
            </strong>
          </div>
        </div>
      </div>

      {/* Charts Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
        {/* Trend Chart */}
        <div className="card" style={{ padding: '1rem 1.15rem', gridColumn: 'span 1' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--navy)', margin: 0, textTransform: 'capitalize' }}>
                {granularity} Income Trend
              </h2>
              <p style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2 }}>
                {filteredEntries.length} submission{filteredEntries.length === 1 ? '' : 's'} in current filter
              </p>
            </div>
            <div style={{ display: 'inline-flex', gap: 4 }}>
              {(
                [
                  { id: 'bar', label: 'Bar' },
                  { id: 'stacked', label: 'MFP/Other' },
                  { id: 'line', label: 'Line' },
                  { id: 'area', label: 'Area' },
                ] as const
              ).map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setChartKind(c.id)}
                  style={{
                    padding: '0.25rem 0.55rem',
                    borderRadius: 6,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    border: chartKind === c.id ? '1px solid var(--navy)' : '1px solid #cbd5e1',
                    background: chartKind === c.id ? 'var(--navy)' : '#fff',
                    color: chartKind === c.id ? '#fff' : '#475569',
                    cursor: 'pointer',
                  }}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ width: '100%', height: 300 }}>
            {trendSeries.length === 0 ? (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                No income data for the selected filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {chartKind === 'line' ? (
                  <LineChart data={trendSeries} margin={{ top: 8, right: 16, bottom: 16, left: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={v => formatCompactPhp(Number(v))} />
                    <Tooltip formatter={(val: unknown, name: unknown) => [formatPhp(Number(val)), String(name)]} />
                    <Legend wrapperStyle={{ fontSize: '0.72rem' }} />
                    <Line type="monotone" dataKey="estimatedIncome" name="Total Est. Income" stroke="#162d55" strokeWidth={2.5} dot={{ r: 3.5 }} />
                  </LineChart>
                ) : chartKind === 'area' ? (
                  <AreaChart data={trendSeries} margin={{ top: 8, right: 16, bottom: 16, left: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={v => formatCompactPhp(Number(v))} />
                    <Tooltip formatter={(val: unknown, name: unknown) => [formatPhp(Number(val)), String(name)]} />
                    <Legend wrapperStyle={{ fontSize: '0.72rem' }} />
                    <Area type="monotone" dataKey="estimatedIncome" name="Total Est. Income" stroke="#162d55" fill="#162d55" fillOpacity={0.18} strokeWidth={2} />
                  </AreaChart>
                ) : chartKind === 'stacked' ? (
                  <BarChart data={trendSeries} margin={{ top: 8, right: 16, bottom: 16, left: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={v => formatCompactPhp(Number(v))} />
                    <Tooltip formatter={(val: unknown, name: unknown) => [formatPhp(Number(val)), String(name)]} />
                    <Legend wrapperStyle={{ fontSize: '0.72rem' }} />
                    <Bar dataKey="mfpIncome" name="MFP Income" stackId="a" fill="#162d55" />
                    <Bar dataKey="otherIncome" name="Other / Commercial" stackId="a" fill="#f5a623" radius={[4, 4, 0, 0]} />
                  </BarChart>
                ) : (
                  <BarChart data={trendSeries} margin={{ top: 8, right: 16, bottom: 16, left: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={v => formatCompactPhp(Number(v))} />
                    <Tooltip formatter={(val: unknown, name: unknown) => [formatPhp(Number(val)), String(name)]} />
                    <Bar dataKey="estimatedIncome" name="Total Est. Income" fill="#162d55" radius={[4, 4, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Top Cooperatives */}
        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--navy)', margin: 0 }}>
            Top Cooperatives
          </h2>
          <p style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2, marginBottom: '0.75rem' }}>
            Ranked by total estimated income (top 10)
          </p>
          <div style={{ width: '100%', height: 300 }}>
            {topCoopChartData.length === 0 ? (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                No cooperative submissions yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topCoopChartData} layout="vertical" margin={{ top: 4, right: 20, bottom: 4, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={v => formatCompactPhp(Number(v))} />
                  <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip
                    formatter={(val: unknown) => [formatPhp(Number(val)), 'Est. Income']}
                    labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullName ?? '')}
                  />
                  <Bar dataKey="income" fill="#f5a623" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Income Share by Region */}
        <div className="card" style={{ padding: '1rem 1.15rem' }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--navy)', margin: 0 }}>
            Income Share by Region
          </h2>
          <p style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 2, marginBottom: '0.75rem' }}>
            Multi-region coops are split evenly across participating regions
          </p>
          <div style={{ width: '100%', height: 300 }}>
            {regionSummary.length === 0 ? (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
                No regional breakdown yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={regionSummary}
                    dataKey="totalIncome"
                    nameKey="region"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={96}
                    paddingAngle={1.5}
                  >
                    {regionSummary.map((r, idx) => (
                      <Cell key={r.region} fill={REGION_COLORS[idx % REGION_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown, name: unknown) => [formatPhp(Number(val)), `Region ${String(name)}`]} />
                  <Legend wrapperStyle={{ fontSize: '0.72rem' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Tabbed Tables */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.65rem 1rem', borderBottom: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', background: '#f8fafc' }}>
          {(
            [
              { id: 'summary', label: `Cooperative Summary (${coopSummary.length})`, icon: CheckCircle2 },
              { id: 'entries', label: `Weekly Entries (${filteredEntries.length})`, icon: Wallet },
              { id: 'missing', label: `Not Yet Submitted (${missingCoops.length})`, icon: AlertCircle },
            ] as const
          ).map(tab => {
            const Icon = tab.icon
            const active = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '0.42rem 0.8rem',
                  borderRadius: 8,
                  border: active ? '1px solid var(--navy)' : '1px solid #cbd5e1',
                  background: active ? 'var(--navy)' : '#fff',
                  color: active ? '#fff' : '#334155',
                  fontSize: '0.76rem',
                  fontWeight: active ? 700 : 600,
                  cursor: 'pointer',
                }}
              >
                <Icon size={14} /> {tab.label}
              </button>
            )
          })}
        </div>

        <div style={{ overflowX: 'auto' }}>
          {activeTab === 'summary' && (
            <table className="data-table" style={{ fontSize: '0.8rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Cooperative</th>
                  <th>Region</th>
                  <th style={{ textAlign: 'right' }}>Total Est. Income</th>
                  <th style={{ textAlign: 'right' }}>MFP</th>
                  <th style={{ textAlign: 'right' }}>Other</th>
                  <th style={{ textAlign: 'right' }}>Avg / Week</th>
                  <th>Weeks</th>
                  <th style={{ textAlign: 'right' }}>Avg Farmers</th>
                  <th style={{ textAlign: 'right' }}>Est. / Farmer</th>
                  <th style={{ textAlign: 'right' }}>Milk (L)</th>
                  <th>Latest Week</th>
                </tr>
              </thead>
              <tbody>
                {coopSummary.length === 0 ? (
                  <tr>
                    <td colSpan={11} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No cooperative submissions match the current filters.
                    </td>
                  </tr>
                ) : (
                  coopSummary.map(row => (
                    <tr
                      key={row.cooperativeId}
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        setSelectedCoopId(row.cooperativeId)
                        setActiveTab('entries')
                      }}
                      title="Click to view weekly entries for this cooperative"
                    >
                      <td style={{ textAlign: 'left', fontWeight: 700, color: 'var(--navy)' }}>
                        <div>{row.shortName}</div>
                        {row.shortName !== row.name && (
                          <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 400 }}>{row.name}</div>
                        )}
                      </td>
                      <td><RegionPills regions={row.regions} /></td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatPhp(row.totalIncome)}</td>
                      <td style={{ textAlign: 'right' }}>{formatPhp(row.mfpIncome)}</td>
                      <td style={{ textAlign: 'right' }}>{formatPhp(row.otherIncome)}</td>
                      <td style={{ textAlign: 'right' }}>{formatPhp(row.avgWeeklyIncome)}</td>
                      <td>{row.weeksSubmitted}</td>
                      <td style={{ textAlign: 'right' }}>{row.avgActiveFarmers ?? '—'}</td>
                      <td style={{ textAlign: 'right', color: '#15803d', fontWeight: 600 }}>
                        {formatPhp(row.estIncomePerFarmer)}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {row.totalMilkVolume.toLocaleString('en-PH', { maximumFractionDigits: 1 })}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{row.latestWeekStart}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'entries' && (
            <table className="data-table" style={{ fontSize: '0.8rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Week</th>
                  <th style={{ textAlign: 'left' }}>Cooperative</th>
                  <th>Region</th>
                  <th style={{ textAlign: 'right' }}>Est. Income</th>
                  <th style={{ textAlign: 'right' }}>MFP</th>
                  <th style={{ textAlign: 'right' }}>Other</th>
                  <th style={{ textAlign: 'right' }}>Farmers</th>
                  <th style={{ textAlign: 'right' }}>Est. / Farmer</th>
                  <th style={{ textAlign: 'right' }}>Milk (L)</th>
                  <th style={{ textAlign: 'left' }}>Remarks</th>
                  {canEdit && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 11 : 10} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No weekly entries match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map(row => (
                    <tr key={row.id}>
                      <td style={{ textAlign: 'left', fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {formatWeekRange(row.week_start, row.week_end, row.week_number)}
                      </td>
                      <td style={{ textAlign: 'left', fontWeight: 600 }}>
                        {row.cooperatives?.short_name || row.cooperatives?.name || row.cooperative_id}
                      </td>
                      <td><RegionPills regions={getCoopRegions(row.cooperatives)} /></td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--navy)' }}>
                        {formatPhp(row.estimated_income)}
                      </td>
                      <td style={{ textAlign: 'right' }}>{formatPhp(row.mfp_income)}</td>
                      <td style={{ textAlign: 'right' }}>{formatPhp(row.other_income)}</td>
                      <td style={{ textAlign: 'right' }}>{row.active_farmers ?? '—'}</td>
                      <td style={{ textAlign: 'right' }}>
                        {row.active_farmers && row.active_farmers > 0
                          ? formatPhp(row.estimated_income / row.active_farmers)
                          : '—'}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        {row.milk_volume_liters !== null
                          ? row.milk_volume_liters.toLocaleString('en-PH', { maximumFractionDigits: 1 })
                          : '—'}
                      </td>
                      <td style={{ textAlign: 'left', maxWidth: 200 }}>{row.remarks || '—'}</td>
                      {canEdit && (
                        <td>
                          <div style={{ display: 'inline-flex', gap: 4 }}>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '0.25rem 0.45rem', color: '#2563eb' }}
                              title="Edit entry"
                              onClick={() => openEditModal(row)}
                            >
                              <Edit2 size={12} />
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '0.25rem 0.45rem', color: '#dc2626' }}
                              title="Delete entry"
                              onClick={() => void handleDelete(row)}
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'missing' && (
            <table className="data-table" style={{ fontSize: '0.8rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Cooperative</th>
                  <th style={{ textAlign: 'left' }}>Short Name</th>
                  <th>Region</th>
                  {canEdit && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {missingCoops.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 4 : 3} style={{ textAlign: 'center', padding: '2rem', color: '#15803d', fontWeight: 600 }}>
                      Every active cooperative in this scope has submitted for the selected period!
                    </td>
                  </tr>
                ) : (
                  missingCoops.map(c => (
                    <tr key={c.id}>
                      <td style={{ textAlign: 'left', fontWeight: 600 }}>{c.name}</td>
                      <td style={{ textAlign: 'left' }}>{c.short_name || '—'}</td>
                      <td><RegionPills regions={getCoopRegions(c)} /></td>
                      {canEdit && (
                        <td>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.25rem 0.6rem', fontSize: '0.72rem' }}
                            onClick={() => openNewModal(c.id)}
                          >
                            <Plus size={12} /> Record
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Super Admin Add / Edit Modal */}
      {canEdit && modalDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={modalDraft.id ? 'Edit Weekly Income' : 'Record Weekly Income'}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9000,
            background: 'rgba(10, 22, 40, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.25rem',
          }}
          onClick={() => setModalDraft(null)}
        >
          <form
            onSubmit={handleSaveModal}
            className="card"
            style={{ width: 'min(520px, 100%)', padding: '1.4rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy)', margin: 0 }}>
                {modalDraft.id ? 'Edit Weekly Income' : 'Record Weekly Income'}
              </h2>
              <button type="button" onClick={() => setModalDraft(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }}>
                <X size={18} />
              </button>
            </div>

            {modalError && (
              <div role="alert" style={{ background: '#fee2e2', color: '#991b1b', padding: '0.6rem 0.75rem', borderRadius: 8, fontSize: '0.78rem' }}>
                {modalError}
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Cooperative *</label>
              <select
                required
                disabled={Boolean(modalDraft.id)}
                className="form-input"
                value={modalDraft.cooperative_id}
                onChange={e => setModalDraft({ ...modalDraft, cooperative_id: e.target.value })}
              >
                <option value="">— Select Cooperative —</option>
                {cooperatives.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}{c.short_name ? ` (${c.short_name})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className="form-group">
                <label className="form-label">Reporting Week Date *</label>
                <input
                  type="date"
                  required
                  className="form-input"
                  value={modalDraft.week_start}
                  onChange={e => setModalDraft({ ...modalDraft, week_start: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Total Est. Income (₱) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  className="form-input"
                  value={modalDraft.estimated_income}
                  onChange={e => setModalDraft({ ...modalDraft, estimated_income: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className="form-group">
                <label className="form-label">MFP Income (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  value={modalDraft.mfp_income}
                  onChange={e => setModalDraft({ ...modalDraft, mfp_income: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Other / Commercial (₱)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  value={modalDraft.other_income}
                  onChange={e => setModalDraft({ ...modalDraft, other_income: e.target.value })}
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className="form-group">
                <label className="form-label">Active Farmers</label>
                <input
                  type="number"
                  step="1"
                  min="0"
                  className="form-input"
                  value={modalDraft.active_farmers}
                  onChange={e => setModalDraft({ ...modalDraft, active_farmers: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Milk Volume (L)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  className="form-input"
                  value={modalDraft.milk_volume_liters}
                  onChange={e => setModalDraft({ ...modalDraft, milk_volume_liters: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Remarks</label>
              <textarea
                rows={2}
                className="form-input"
                maxLength={1000}
                value={modalDraft.remarks}
                onChange={e => setModalDraft({ ...modalDraft, remarks: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', marginTop: 4 }}>
              <button type="button" className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setModalDraft(null)}>
                Cancel
              </button>
              <button type="submit" disabled={modalSaving} className="btn btn-gold" style={{ flex: 1, justifyContent: 'center' }}>
                {modalSaving ? 'Saving…' : 'Save Entry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
