'use client'

import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Edit2,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import {
  formatCompactPhp,
  formatWeekRange,
  getCoopRegions,
  MONTH_OPTIONS,
  normalizeToMonday,
  QUARTER_OPTIONS,
  sortRegions,
  type CoopOption,
  type IncomeGranularity,
} from '@/lib/coop-income'
import {
  aggregateFarmerIncomeSeries,
  buildFarmerMonthlyRecords,
  computeHeadlineKpis,
  filterMonthlyRecords,
  filterWeeklyEntries,
  findUnsubmittedCoops,
  formatPercent,
  formatSignedPhp,
  summarizeByCooperativeFromMonthly,
  summarizeCostBreakdown,
  summarizeFarmerIncomeByRegion,
  type FarmerIncomeEntry,
  type FarmerMonthlyRecord,
  type FarmerProfile,
} from '@/lib/farmer-income'
import {
  FarmerIncomeEntryModal,
  type EntryModalInitial,
} from '@/components/farmer-income/FarmerIncomeEntryModal'
import { exportFarmerIncomeWorkbook } from '@/components/farmer-income/excel-export'
import { CooperativeModal } from '@/components/cooperatives/CooperativeModal'

type ActiveTab = 'farmers' | 'coops' | 'weekly' | 'missing'
type TrendChartKind = 'bar' | 'line'

const REGION_COLORS = [
  '#162d55', '#f5a623', '#0ea5e9', '#16a34a', '#7c3aed',
  '#dc2626', '#0d9488', '#ea580c', '#4f46e5', '#db2777',
]

function RegionBadges({ regions }: { regions: string[] }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, justifyContent: 'center', maxWidth: 180, margin: '0 auto' }}>
      {regions.map(reg => (
        <span
          key={reg}
          style={{
            display: 'inline-block',
            padding: '0.1rem 0.42rem',
            borderRadius: 999,
            fontSize: '0.66rem',
            fontWeight: 600,
            whiteSpace: 'nowrap',
            background: reg === 'Unassigned' ? '#f1f5f9' : '#e0e7ff',
            color: reg === 'Unassigned' ? '#64748b' : '#3730a3',
          }}
        >
          {reg}
        </span>
      ))}
    </div>
  )
}

export function AdminFarmerIncomeTracker({
  cooperatives,
  initialFarmers,
  initialEntries,
  currentWeekStart,
  canEdit,
  userRole,
  scopedCenter,
  loadError,
  missingMigration,
}: {
  cooperatives: CoopOption[]
  initialFarmers: FarmerProfile[]
  initialEntries: FarmerIncomeEntry[]
  currentWeekStart: string
  canEdit: boolean
  userRole: string
  scopedCenter: string | null
  loadError: string | null
  missingMigration: boolean
}) {
  const currMeta = useMemo(() => normalizeToMonday(currentWeekStart), [currentWeekStart])
  const [coopList, setCoopList] = useState<CoopOption[]>(cooperatives)
  const [entries, setEntries] = useState<FarmerIncomeEntry[]>(initialEntries)
  const [granularity, setGranularity] = useState<IncomeGranularity>('monthly')
  const [year, setYear] = useState<number | ''>(currMeta.year)
  const [month, setMonth] = useState<number | ''>('')
  const [quarter, setQuarter] = useState<number | ''>('')
  const [region, setRegion] = useState('')
  const [coopId, setCoopId] = useState('')
  const [search, setSearch] = useState('')
  const [chartKind, setChartKind] = useState<TrendChartKind>('bar')
  const [activeTab, setActiveTab] = useState<ActiveTab>('farmers')
  const [modalInitial, setModalInitial] = useState<EntryModalInitial | null>(null)
  const [coopModalState, setCoopModalState] = useState<{ open: boolean; target: CoopOption | null }>({ open: false, target: null })
  const [coopNotice, setCoopNotice] = useState<{ kind: 'success' | 'warning'; text: string } | null>(null)
  const [exporting, setExporting] = useState(false)

  const farmersById = useMemo(() => new Map(initialFarmers.map(f => [f.id, f])), [initialFarmers])
  const coopsById = useMemo(() => new Map(coopList.map(c => [c.id, c])), [coopList])

  const availableYears = useMemo(() => {
    const s = new Set<number>([currMeta.year])
    for (const e of entries) if (e.year >= 2020) s.add(e.year)
    return Array.from(s).sort((a, b) => b - a)
  }, [entries, currMeta.year])

  const availableRegions = useMemo(() => {
    const regs = new Set<string>()
    for (const c of coopList) {
      for (const r of getCoopRegions(c)) regs.add(r)
    }
    return sortRegions(regs)
  }, [coopList])

  const allMonthly = useMemo(
    () => buildFarmerMonthlyRecords(entries, initialFarmers, coopList),
    [entries, initialFarmers, coopList],
  )

  const filter = useMemo(
    () => ({
      year: granularity === 'yearly' ? null : (year === '' ? null : Number(year)),
      month: month === '' ? null : Number(month),
      quarter: quarter === '' ? null : Number(quarter),
      region: region || null,
      cooperativeId: coopId || null,
      search: search || null,
    }),
    [granularity, year, month, quarter, region, coopId, search],
  )

  const filteredMonthly = useMemo(() => filterMonthlyRecords(allMonthly, filter), [allMonthly, filter])
  const filteredWeekly = useMemo(
    () =>
      filterWeeklyEntries(entries, filter, farmersById, coopsById).sort((a, b) =>
        (b.week_start || '').localeCompare(a.week_start || ''),
      ),
    [entries, filter, farmersById, coopsById],
  )

  const scopedCoopsForCompliance = useMemo(() => {
    return coopList.filter(c => {
      if (coopId && c.id !== coopId) return false
      if (region && !getCoopRegions(c).includes(region)) return false
      return true
    })
  }, [coopList, coopId, region])

  const kpis = useMemo(() => computeHeadlineKpis(filteredMonthly), [filteredMonthly])
  const coopSummary = useMemo(
    () => summarizeByCooperativeFromMonthly(filteredMonthly, coopList, initialFarmers),
    [filteredMonthly, coopList, initialFarmers],
  )
  const costBreakdown = useMemo(() => summarizeCostBreakdown(filteredMonthly), [filteredMonthly])
  const regionSummary = useMemo(
    () => summarizeFarmerIncomeByRegion(filteredMonthly, coopList),
    [filteredMonthly, coopList],
  )
  const trendSeries = useMemo(
    () => aggregateFarmerIncomeSeries(filteredWeekly, filteredMonthly, granularity, filter),
    [filteredWeekly, filteredMonthly, granularity, filter],
  )
  const missingCoops = useMemo(
    () => findUnsubmittedCoops(scopedCoopsForCompliance, filteredMonthly),
    [scopedCoopsForCompliance, filteredMonthly],
  )

  const activeCoopsTotal = scopedCoopsForCompliance.filter(c => c.is_active !== false).length
  const coopCompliancePct = activeCoopsTotal > 0 ? Math.min(100, (kpis.coopsCount / activeCoopsTotal) * 100) : 0

  function resetFilters() {
    setGranularity('monthly')
    setYear(currMeta.year)
    setMonth('')
    setQuarter('')
    setRegion('')
    setCoopId('')
    setSearch('')
  }

  function openNewEntry() {
    setModalInitial({
      entryScope: 'weekly',
      farmerId: '',
      cooperativeId: coopId || '',
      weekStart: currentWeekStart,
      year: year === '' ? currMeta.year : Number(year),
      month: month === '' ? currMeta.month : Number(month),
      lactatingCows: '',
      milkVolumeLiters: '',
      pricePerLiter: '',
      costFeedsForage: '',
      costBiologics: '',
      costLabor: '',
      costOther: '',
      remarks: '',
    })
  }

  function openEditMonthly(rec: FarmerMonthlyRecord) {
    setModalInitial({
      id: rec.overrideEntryId,
      entryScope: 'monthly_override',
      farmerId: rec.farmerId,
      cooperativeId: rec.cooperativeId,
      weekStart: currentWeekStart,
      year: rec.year,
      month: rec.month,
      lactatingCows: String(rec.lactatingCows),
      milkVolumeLiters: String(rec.milkVolumeLiters),
      pricePerLiter: String(rec.pricePerLiter),
      costFeedsForage: String(rec.costFeedsForage),
      costBiologics: String(rec.costBiologics),
      costLabor: String(rec.costLabor),
      costOther: String(rec.costOther),
      remarks: rec.sourceKind === 'monthly_override' ? (rec.remarks || '') : '',
    })
  }

  function openEditWeekly(w: FarmerIncomeEntry) {
    setModalInitial({
      id: w.id,
      entryScope: 'weekly',
      farmerId: w.farmer_id,
      cooperativeId: w.cooperative_id,
      weekStart: w.week_start || currentWeekStart,
      year: w.year,
      month: w.month,
      lactatingCows: String(w.lactating_cows),
      milkVolumeLiters: String(w.milk_volume_liters),
      pricePerLiter: String(w.price_per_liter),
      costFeedsForage: String(w.cost_feeds_forage),
      costBiologics: String(w.cost_biologics),
      costLabor: String(w.cost_labor),
      costOther: String(w.cost_other),
      remarks: w.remarks || '',
    })
  }

  async function handleDeleteEntry(id: string) {
    if (!window.confirm('Delete this income entry?')) return
    const res = await fetch(`/api/farmer-income/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      const data = (await res.json()) as { error?: string }
      window.alert(data.error || 'Failed to delete entry.')
      return
    }
    setEntries(prev => prev.filter(e => e.id !== id))
  }

  async function handleExport() {
    setExporting(true)
    try {
      await exportFarmerIncomeWorkbook({
        filename: `mfp-farmer-coop-income-${scopedCenter || 'all'}-${year || 'all'}.xlsx`,
        monthlyRecords: filteredMonthly,
        weeklyEntries: filteredWeekly,
        farmers: initialFarmers,
        cooperatives: coopList,
        coopSummary,
      })
    } finally {
      setExporting(false)
    }
  }

  return (
    <div style={{ padding: '1.25rem 1.5rem 2.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1 className="page-title">Coop &amp; Farmer Income Tracker</h1>
            <span
              className="badge"
              style={{
                background: userRole === 'super_admin' ? '#fef3c7' : '#e0f2fe',
                color: userRole === 'super_admin' ? '#92400e' : '#0369a1',
                fontSize: '0.7rem',
                fontWeight: 700,
              }}
            >
              {userRole === 'super_admin' ? 'Super Admin · Full Access' : 'Read-Only View'}
            </span>
            {scopedCenter && (
              <span
                className="badge"
                style={{ background: '#dbeafe', color: '#1e40af', fontSize: '0.7rem', fontWeight: 700 }}
              >
                Center Scope: {scopedCenter}
              </span>
            )}
          </div>
          <p className="page-subtitle" style={{ marginTop: 4 }}>
            {scopedCenter
              ? `Monitoring only cooperatives participating in SDOs belonging to ${scopedCenter}.`
              : 'Monitor weekly farmer submissions rolled up into monthly farmer & cooperative MFP income totals.'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={exporting || filteredMonthly.length === 0}
            onClick={() => void handleExport()}
            className="btn btn-outline"
            style={{ fontSize: '0.78rem' }}
          >
            <FileSpreadsheet size={14} /> {exporting ? 'Exporting…' : 'Export Excel (.xlsx)'}
          </button>
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => {
                  setCoopNotice(null)
                  setCoopModalState({ open: true, target: null })
                }}
                className="btn btn-outline"
                style={{ fontSize: '0.78rem', fontWeight: 700, borderColor: 'var(--navy)', color: 'var(--navy)' }}
              >
                <Building2 size={14} /> Add Cooperative
              </button>
              <button
                type="button"
                onClick={openNewEntry}
                disabled={initialFarmers.length === 0}
                className="btn btn-gold"
                style={{ fontSize: '0.78rem', fontWeight: 700 }}
              >
                <Plus size={15} /> Record Income
              </button>
            </>
          )}
        </div>
      </div>

      {coopNotice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: coopNotice.kind === 'warning' ? '#fef3c7' : '#dcfce7',
            border: `1px solid ${coopNotice.kind === 'warning' ? '#fcd34d' : '#86efac'}`,
            color: coopNotice.kind === 'warning' ? '#92400e' : '#15803d',
            borderRadius: 8,
            padding: '0.6rem 0.9rem',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          {coopNotice.kind === 'warning' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
          <span>{coopNotice.text}</span>
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="card"
          style={{
            padding: '0.85rem 1.1rem',
            borderColor: '#fca5a5',
            background: '#fef2f2',
            color: '#991b1b',
            fontSize: '0.84rem',
            display: 'flex',
            gap: '0.6rem',
            alignItems: 'center',
          }}
        >
          <AlertCircle size={17} />
          <span>
            {missingMigration
              ? 'Database migration required: please run supabase/migrations/20261229140000_farmer_coop_income_hierarchy.sql in Supabase SQL Editor.'
              : loadError}
          </span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="card" style={{ padding: '0.7rem 0.9rem', display: 'flex', flexWrap: 'wrap', gap: '0.55rem', alignItems: 'center' }}>
        <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: 3, borderRadius: 8 }}>
          {(['weekly', 'monthly', 'quarterly', 'yearly'] as IncomeGranularity[]).map(g => (
            <button
              key={g}
              type="button"
              onClick={() => setGranularity(g)}
              style={{
                padding: '0.32rem 0.65rem',
                borderRadius: 6,
                border: 'none',
                cursor: 'pointer',
                fontSize: '0.76rem',
                fontWeight: 700,
                textTransform: 'capitalize',
                background: granularity === g ? 'var(--navy)' : 'transparent',
                color: granularity === g ? 'white' : '#475569',
              }}
            >
              {g}
            </button>
          ))}
        </div>

        {granularity !== 'yearly' && (
          <select
            className="form-input form-input-sm"
            style={{ width: 'auto' }}
            value={year}
            onChange={e => setYear(e.target.value === '' ? '' : Number(e.target.value))}
          >
            <option value="">All Years</option>
            {availableYears.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        )}

        {(granularity === 'monthly' || granularity === 'weekly') && (
          <select
            className="form-input form-input-sm"
            style={{ width: 'auto' }}
            value={month}
            onChange={e => setMonth(e.target.value === '' ? '' : Number(e.target.value))}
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
            value={quarter}
            onChange={e => setQuarter(e.target.value === '' ? '' : Number(e.target.value))}
          >
            <option value="">All Quarters</option>
            {QUARTER_OPTIONS.map(q => (
              <option key={q.value} value={q.value}>{q.label}</option>
            ))}
          </select>
        )}

        <select className="form-input form-input-sm" style={{ width: 'auto' }} value={region} onChange={e => setRegion(e.target.value)}>
          <option value="">All Regions ({availableRegions.length})</option>
          {availableRegions.map(r => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>

        <select className="form-input form-input-sm" style={{ width: 'auto', maxWidth: 240 }} value={coopId} onChange={e => setCoopId(e.target.value)}>
          <option value="">All Cooperatives ({coopList.length})</option>
          {coopList.map(c => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>

        <div className="dash-search" style={{ minWidth: 180, flex: '1 1 180px', maxWidth: 240, background: '#f8fafc', padding: '0.26rem 0.6rem' }}>
          <Search size={14} color="#64748b" />
          <input type="text" placeholder="Search farmer or coop…" value={search} onChange={e => setSearch(e.target.value)} />
        </div>

        <button type="button" onClick={resetFilters} className="btn btn-outline" style={{ marginLeft: 'auto', fontSize: '0.76rem', padding: '0.32rem 0.65rem' }}>
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      {/* KPI Tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
        <div className="card" style={{ padding: '0.9rem 1.05rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Gross Income (Vol × Price)</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--navy)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {formatSignedPhp(kpis.grossIncome)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
            Avg Price/L: <strong>{kpis.weightedPricePerLiter !== null ? formatSignedPhp(kpis.weightedPricePerLiter) : '—'}</strong>
          </div>
        </div>

        <div className="card" style={{ padding: '0.9rem 1.05rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Total Costs</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#b45309', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {formatSignedPhp(kpis.totalCosts)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
            Cost ratio: <strong>{formatPercent(kpis.costRatioPct)}</strong> of gross
          </div>
        </div>

        <div className="card" style={{ padding: '0.9rem 1.05rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Net Income (Gross − Costs)</div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: 800,
              color: kpis.netIncome >= 0 ? '#15803d' : '#dc2626',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatSignedPhp(kpis.netIncome)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
            Margin: <strong>{formatPercent(kpis.marginPct)}</strong> · Avg/farmer: <strong>{kpis.avgNetPerFarmer !== null ? formatSignedPhp(kpis.avgNetPerFarmer) : '—'}</strong>
          </div>
        </div>

        <div className="card" style={{ padding: '0.9rem 1.05rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Coops &amp; Farmers Reporting</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--navy)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {kpis.coopsCount} / {activeCoopsTotal}
            <span style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600, marginLeft: 6 }}>
              ({kpis.farmersCount} {kpis.farmersCount === 1 ? 'farmer' : 'farmers'} · {kpis.lactatingCows.toLocaleString()} {kpis.lactatingCows === 1 ? 'cow' : 'cows'})
            </span>
          </div>
          <div style={{ height: 5, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden', marginTop: 6 }}>
            <div style={{ height: '100%', width: `${coopCompliancePct}%`, background: '#16a34a' }} />
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 4 }}>
            Volume: <strong>{kpis.volumeLiters.toLocaleString(undefined, { maximumFractionDigits: 2 })} L</strong>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '0.9rem' }}>
        <div className="card" style={{ padding: '1rem 1.1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem' }}>
            <h2 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--navy)', textTransform: 'capitalize' }}>
              {granularity} Income vs. Costs
            </h2>
            <div style={{ display: 'flex', gap: 4 }}>
              {(['bar', 'line'] as TrendChartKind[]).map(k => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setChartKind(k)}
                  style={{
                    padding: '0.2rem 0.5rem',
                    borderRadius: 6,
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    textTransform: 'capitalize',
                    border: '1px solid #cbd5e1',
                    cursor: 'pointer',
                    background: chartKind === k ? 'var(--navy)' : 'white',
                    color: chartKind === k ? 'white' : '#475569',
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          <div style={{ width: '100%', height: 240 }}>
            <ResponsiveContainer>
              {chartKind === 'bar' ? (
                <BarChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
                    tickFormatter={formatCompactPhp}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    width={66}
                  />
                  <Tooltip formatter={(val: unknown) => formatSignedPhp(Number(val) || 0)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <ReferenceLine y={0} stroke="#64748b" strokeWidth={1} />
                  <Bar dataKey="grossIncome" name="Gross" fill="#162d55" radius={[3, 3, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="totalCosts" name="Costs" fill="#f5a623" radius={[3, 3, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="netIncome" name="Net" fill="#16a34a" radius={[3, 3, 0, 0]} maxBarSize={36} />
                </BarChart>
              ) : (
                <LineChart data={trendSeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
                    tickFormatter={formatCompactPhp}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    width={66}
                  />
                  <Tooltip formatter={(val: unknown) => formatSignedPhp(Number(val) || 0)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="grossIncome" name="Gross" stroke="#162d55" strokeWidth={2} />
                  <Line type="monotone" dataKey="totalCosts" name="Costs" stroke="#f5a623" strokeWidth={2} />
                  <Line type="monotone" dataKey="netIncome" name="Net" stroke="#16a34a" strokeWidth={2} />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card" style={{ padding: '1rem 1.1rem' }}>
          <h2 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--navy)', marginBottom: '0.6rem' }}>
            Cost Breakdown
          </h2>
          {kpis.totalCosts <= 0 ? (
            <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.82rem' }}>
              No production costs recorded yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={costBreakdown} dataKey="amount" nameKey="label" innerRadius={52} outerRadius={82} paddingAngle={2}>
                    {costBreakdown.map(item => (
                      <Cell key={item.key} fill={item.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => formatSignedPhp(Number(val) || 0)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card" style={{ padding: '1rem 1.1rem' }}>
          <h2 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--navy)', marginBottom: '0.6rem' }}>
            Top Cooperatives (Net Income)
          </h2>
          {coopSummary.length === 0 ? (
            <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.82rem' }}>
              No cooperative submissions yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={coopSummary.slice(0, 8)} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
                    tickFormatter={formatCompactPhp}
                    tick={{ fontSize: 10, fill: '#475569' }}
                  />
                  <YAxis type="category" dataKey="shortName" width={95} tick={{ fontSize: 10, fill: '#334155' }} />
                  <Tooltip formatter={(val: unknown) => formatSignedPhp(Number(val) || 0)} />
                  <ReferenceLine x={0} stroke="#64748b" strokeWidth={1} />
                  <Bar dataKey="netIncome" name="Net Income" radius={[0, 4, 4, 0]} maxBarSize={32}>
                    {coopSummary.slice(0, 8).map(c => (
                      <Cell key={c.cooperativeId} fill={c.netIncome < 0 ? '#dc2626' : '#16a34a'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card" style={{ padding: '1rem 1.1rem' }}>
          <h2 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--navy)', marginBottom: '0.6rem' }}>
            Gross Share by Region
          </h2>
          {regionSummary.length === 0 ? (
            <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.82rem' }}>
              No regional breakdown yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={regionSummary} dataKey="grossIncome" nameKey="region" innerRadius={48} outerRadius={80} paddingAngle={2}>
                    {regionSummary.map((r, i) => (
                      <Cell key={r.region} fill={REGION_COLORS[i % REGION_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: unknown) => formatSignedPhp(Number(val) || 0)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
        {([
          { id: 'farmers', label: `Farmers' Monthly Income (${filteredMonthly.length})` },
          { id: 'coops', label: `Cooperative Summary (${coopSummary.length})` },
          { id: 'weekly', label: `Weekly Entries (${filteredWeekly.length})` },
          { id: 'missing', label: `Not Yet Submitted Coops (${missingCoops.length})` },
        ] as Array<{ id: ActiveTab; label: string }>).map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            style={{
              padding: '0.42rem 0.85rem',
              borderRadius: 8,
              border: activeTab === t.id ? '1px solid var(--navy)' : '1px solid #cbd5e1',
              background: activeTab === t.id ? 'var(--navy)' : 'white',
              color: activeTab === t.id ? 'white' : '#334155',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Exact 13 Boss Columns */}
      {activeTab === 'farmers' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', minWidth: 1400, fontSize: '0.75rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Month and Year</th>
                  <th style={{ textAlign: 'left' }}>Name of Farmer</th>
                  <th style={{ textAlign: 'left' }}>Name of Cooperative/Enterprise</th>
                  <th>Region</th>
                  <th>No. of lactating cows</th>
                  <th>Volume of Milk Delivered (L)</th>
                  <th>Price/L</th>
                  <th>Gross Income</th>
                  <th>Cost of Feeds/Forage</th>
                  <th>Cost of Biologics</th>
                  <th>Cost of Labor</th>
                  <th>Other Costs</th>
                  <th>Total Costs</th>
                  <th>Net Income</th>
                  <th>Source</th>
                  {canEdit && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredMonthly.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 16 : 15} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No farmer income entries match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredMonthly.map(r => (
                    <tr key={r.key} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ textAlign: 'left', fontWeight: 700, whiteSpace: 'nowrap', padding: '0.5rem 0.65rem', color: 'var(--navy)' }}>{r.monthYearLabel}</td>
                      <td style={{ textAlign: 'left', fontWeight: 600, padding: '0.5rem 0.65rem' }}>{r.farmerName}</td>
                      <td style={{ textAlign: 'left', color: '#475569', padding: '0.5rem 0.65rem' }}>{r.cooperativeName}</td>
                      <td style={{ padding: '0.45rem 0.5rem' }}><RegionBadges regions={r.regions} /></td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{r.lactatingCows.toLocaleString()}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{r.milkVolumeLiters.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(r.pricePerLiter)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, padding: '0.5rem 0.55rem' }}>{formatSignedPhp(r.grossIncome)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(r.costFeedsForage)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(r.costBiologics)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(r.costLabor)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(r.costOther)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontWeight: 700, color: '#b45309', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(r.totalCosts)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', fontWeight: 800, color: r.netIncome >= 0 ? '#15803d' : '#dc2626', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(r.netIncome)}</td>
                      <td style={{ textAlign: 'center', padding: '0.45rem 0.45rem' }}>
                        <span
                          className="badge"
                          style={{
                            fontSize: '0.64rem',
                            whiteSpace: 'nowrap',
                            background: r.sourceKind === 'monthly_override' ? '#fef3c7' : '#e0f2fe',
                            color: r.sourceKind === 'monthly_override' ? '#92400e' : '#0369a1',
                          }}
                        >
                          {r.sourceKind === 'monthly_override' ? 'Coop Monthly' : `Weekly (${r.weeksCount})`}
                        </span>
                      </td>
                      {canEdit && (
                        <td style={{ textAlign: 'center', padding: '0.45rem 0.5rem', whiteSpace: 'nowrap' }}>
                          <button type="button" className="btn btn-outline" style={{ padding: '0.2rem 0.45rem', fontSize: '0.68rem' }} onClick={() => openEditMonthly(r)}>
                            <Edit2 size={11} /> Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
              {filteredMonthly.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--navy-800)', color: 'white', borderTop: '2px solid var(--gold)', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                    <td colSpan={4} style={{ padding: '0.6rem 0.7rem', color: 'var(--gold-light)', textAlign: 'left' }}>GRAND TOTAL</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.55rem' }}>{kpis.lactatingCows.toLocaleString()}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.55rem' }}>{kpis.volumeLiters.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.55rem' }}>{kpis.weightedPricePerLiter !== null ? formatSignedPhp(kpis.weightedPricePerLiter) : '—'}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.55rem' }}>{formatSignedPhp(kpis.grossIncome)}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.55rem' }}>{formatSignedPhp(kpis.costFeeds)}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.55rem' }}>{formatSignedPhp(kpis.costBiologics)}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.55rem' }}>{formatSignedPhp(kpis.costLabor)}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.55rem' }}>{formatSignedPhp(kpis.costOther)}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap', padding: '0.6rem 0.55rem', color: '#fbbf24' }}>{formatSignedPhp(kpis.totalCosts)}</td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap', padding: '0.6rem 0.55rem', color: kpis.netIncome >= 0 ? '#4ade80' : '#f87171' }}>{formatSignedPhp(kpis.netIncome)}</td>
                    <td colSpan={canEdit ? 2 : 1} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Cooperative Summary */}
      {activeTab === 'coops' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', minWidth: 1180, fontSize: '0.76rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Cooperative / Enterprise</th>
                  <th>Region</th>
                  <th>Farmers</th>
                  <th>Lactating Cows</th>
                  <th>Volume (L)</th>
                  <th>Avg Price/L</th>
                  <th>Gross Income</th>
                  <th>Total Costs</th>
                  <th>Net Income</th>
                  <th>Avg Net / Farmer</th>
                  <th>Margin</th>
                  <th>Latest</th>
                </tr>
              </thead>
              <tbody>
                {coopSummary.length === 0 ? (
                  <tr>
                    <td colSpan={12} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No cooperative submissions match the current filters.
                    </td>
                  </tr>
                ) : (
                  coopSummary.map(c => (
                    <tr key={c.cooperativeId} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ textAlign: 'left', fontWeight: 700, color: 'var(--navy)', padding: '0.55rem 0.7rem' }}>{c.name}</td>
                      <td style={{ padding: '0.45rem 0.5rem' }}><RegionBadges regions={c.regions} /></td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{c.farmersCount} / {c.totalFarmersInCoop}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{c.lactatingCows.toLocaleString()}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{c.volumeLiters.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{c.weightedPricePerLiter !== null ? formatSignedPhp(c.weightedPricePerLiter) : '—'}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, padding: '0.55rem 0.6rem' }}>{formatSignedPhp(c.grossIncome)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#b45309', padding: '0.55rem 0.6rem' }}>{formatSignedPhp(c.totalCosts)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: c.netIncome >= 0 ? '#15803d' : '#dc2626', padding: '0.55rem 0.6rem' }}>{formatSignedPhp(c.netIncome)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{c.avgNetPerFarmer !== null ? formatSignedPhp(c.avgNetPerFarmer) : '—'}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{formatPercent(c.marginPct)}</td>
                      <td style={{ textAlign: 'center', fontSize: '0.72rem', color: '#64748b', padding: '0.55rem 0.6rem', whiteSpace: 'nowrap' }}>{c.latestPeriod}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {coopSummary.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--navy-800)', color: 'white', borderTop: '2px solid var(--gold)', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                    <td colSpan={2} style={{ padding: '0.6rem 0.7rem', color: 'var(--gold-light)', textAlign: 'left' }}>GRAND TOTAL</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem' }}>{kpis.farmersCount}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem' }}>{kpis.lactatingCows.toLocaleString()}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem' }}>{kpis.volumeLiters.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem' }}>{kpis.weightedPricePerLiter !== null ? formatSignedPhp(kpis.weightedPricePerLiter) : '—'}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem' }}>{formatSignedPhp(kpis.grossIncome)}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem', color: '#fbbf24' }}>{formatSignedPhp(kpis.totalCosts)}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem', color: kpis.netIncome >= 0 ? '#4ade80' : '#f87171' }}>{formatSignedPhp(kpis.netIncome)}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem' }}>{kpis.avgNetPerFarmer !== null ? formatSignedPhp(kpis.avgNetPerFarmer) : '—'}</td>
                    <td style={{ textAlign: 'right', padding: '0.6rem 0.6rem' }}>{formatPercent(kpis.marginPct)}</td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Weekly Entries */}
      {activeTab === 'weekly' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', minWidth: 1080, fontSize: '0.76rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Week</th>
                  <th style={{ textAlign: 'left' }}>Farmer</th>
                  <th style={{ textAlign: 'left' }}>Cooperative</th>
                  <th>Cows</th>
                  <th>Volume (L)</th>
                  <th>Price/L</th>
                  <th>Gross Income</th>
                  <th>Total Costs</th>
                  <th>Net Income</th>
                  {canEdit && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filteredWeekly.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 10 : 9} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No weekly entries match the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredWeekly.map(w => (
                    <tr key={w.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ textAlign: 'left', fontWeight: 600, padding: '0.5rem 0.65rem', whiteSpace: 'nowrap' }}>
                        {formatWeekRange(w.week_start || '', w.week_end || '', w.week_number || undefined)}
                      </td>
                      <td style={{ textAlign: 'left', fontWeight: 600, padding: '0.5rem 0.65rem' }}>
                        {farmersById.get(w.farmer_id)?.full_name || w.coop_farmers?.full_name || 'Unknown Farmer'}
                      </td>
                      <td style={{ textAlign: 'left', color: '#475569', padding: '0.5rem 0.65rem' }}>
                        {coopsById.get(w.cooperative_id)?.short_name || coopsById.get(w.cooperative_id)?.name || w.cooperatives?.name || '—'}
                      </td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{w.lactating_cows}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{w.milk_volume_liters.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(w.price_per_liter)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, padding: '0.5rem 0.55rem' }}>{formatSignedPhp(w.gross_income)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#b45309', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(w.total_costs)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: w.net_income >= 0 ? '#15803d' : '#dc2626', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(w.net_income)}</td>
                      {canEdit && (
                        <td style={{ textAlign: 'center', padding: '0.45rem 0.5rem', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: 4 }}>
                            <button type="button" className="btn btn-outline" style={{ padding: '0.2rem 0.45rem', fontSize: '0.7rem' }} onClick={() => openEditWeekly(w)}>
                              <Edit2 size={11} /> Edit
                            </button>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '0.2rem 0.45rem', fontSize: '0.7rem', color: '#dc2626', borderColor: '#fecaca' }}
                              onClick={() => void handleDeleteEntry(w.id)}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Not Yet Submitted Cooperatives */}
      {activeTab === 'missing' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', fontSize: '0.8rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Cooperative / Enterprise</th>
                  <th style={{ textAlign: 'left' }}>Short Name</th>
                  <th>Region(s)</th>
                  {canEdit && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {missingCoops.length === 0 ? (
                  <tr>
                    <td colSpan={canEdit ? 4 : 3} style={{ textAlign: 'center', padding: '2rem', color: '#15803d', fontWeight: 600 }}>
                      All scoped active cooperatives have submitted in this period!
                    </td>
                  </tr>
                ) : (
                  missingCoops.map(c => (
                    <tr key={c.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ textAlign: 'left', fontWeight: 700, color: 'var(--navy)', padding: '0.55rem 0.75rem' }}>{c.name}</td>
                      <td style={{ textAlign: 'left', color: '#64748b', padding: '0.55rem 0.75rem' }}>{c.short_name || '—'}</td>
                      <td style={{ padding: '0.45rem 0.75rem' }}><RegionBadges regions={getCoopRegions(c)} /></td>
                      {canEdit && (
                        <td style={{ textAlign: 'center', padding: '0.45rem 0.75rem' }}>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem' }}
                            onClick={() => {
                              setCoopNotice(null)
                              setCoopModalState({ open: true, target: c })
                            }}
                          >
                            <Edit2 size={11} /> Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalInitial && canEdit && (
        <FarmerIncomeEntryModal
          initial={modalInitial}
          farmers={initialFarmers}
          cooperatives={coopList}
          showCoopSelect
          onClose={() => setModalInitial(null)}
          onSaved={saved => {
            setEntries(prev => [saved, ...prev.filter(e => e.id !== saved.id)])
            setModalInitial(null)
          }}
          onDeleted={deletedId => {
            setEntries(prev => prev.filter(e => e.id !== deletedId))
            setModalInitial(null)
          }}
        />
      )}

      {coopModalState.open && canEdit && (
        <CooperativeModal
          cooperative={coopModalState.target}
          onClose={() => setCoopModalState({ open: false, target: null })}
          onSaved={(saved, loginCreated, warning) => {
            setCoopList(prev => {
              const exists = prev.some(c => c.id === saved.id)
              const next = exists ? prev.map(c => (c.id === saved.id ? saved : c)) : [...prev, saved]
              return next.sort((a, b) => a.name.localeCompare(b.name))
            })
            setCoopNotice(
              warning
                ? { kind: 'warning', text: warning }
                : {
                    kind: 'success',
                    text: coopModalState.target
                      ? `Updated cooperative "${saved.name}".`
                      : loginCreated
                      ? `Added cooperative "${saved.name}" and created its login account.`
                      : `Added cooperative "${saved.name}".`,
                  },
            )
            setCoopModalState({ open: false, target: null })
          }}
        />
      )}
    </div>
  )
}
