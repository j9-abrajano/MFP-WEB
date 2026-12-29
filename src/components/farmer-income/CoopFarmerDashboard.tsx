'use client'

import Link from 'next/link'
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
  Calendar,
  Edit2,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react'
import {
  formatCompactPhp,
  formatWeekRange,
  getCoopRegions,
  MONTH_OPTIONS,
  normalizeToMonday,
  QUARTER_OPTIONS,
  type CoopOption,
  type IncomeGranularity,
} from '@/lib/coop-income'
import {
  aggregateFarmerIncomeSeries,
  buildFarmerMonthlyRecords,
  computeHeadlineKpis,
  filterMonthlyRecords,
  filterWeeklyEntries,
  findUnsubmittedFarmers,
  formatMonthYear,
  formatPercent,
  formatSignedPhp,
  summarizeCostBreakdown,
  type FarmerIncomeEntry,
  type FarmerMonthlyRecord,
  type FarmerProfile,
} from '@/lib/farmer-income'
import {
  FarmerIncomeEntryModal,
  type EntryModalInitial,
} from '@/components/farmer-income/FarmerIncomeEntryModal'
import { exportFarmerIncomeWorkbook } from '@/components/farmer-income/excel-export'

type ActiveTab = 'monthly' | 'weekly' | 'missing'
type TrendChartKind = 'bar' | 'line'

export function CoopFarmerDashboard({
  cooperative,
  initialFarmers,
  initialEntries,
  currentWeekStart,
  loadError,
  missingMigration,
}: {
  cooperative: CoopOption | null
  initialFarmers: FarmerProfile[]
  initialEntries: FarmerIncomeEntry[]
  currentWeekStart: string
  loadError: string | null
  missingMigration: boolean
}) {
  const currMeta = useMemo(() => normalizeToMonday(currentWeekStart), [currentWeekStart])
  const [entries, setEntries] = useState<FarmerIncomeEntry[]>(initialEntries)
  const [granularity, setGranularity] = useState<IncomeGranularity>('monthly')
  const [year, setYear] = useState<number | ''>(currMeta.year)
  const [month, setMonth] = useState<number | ''>('')
  const [quarter, setQuarter] = useState<number | ''>('')
  const [farmerId, setFarmerId] = useState('')
  const [search, setSearch] = useState('')
  const [chartKind, setChartKind] = useState<TrendChartKind>('bar')
  const [activeTab, setActiveTab] = useState<ActiveTab>('monthly')
  const [modalInitial, setModalInitial] = useState<EntryModalInitial | null>(null)
  const [exporting, setExporting] = useState(false)

  const coopsList = useMemo(() => (cooperative ? [cooperative] : []), [cooperative])
  const farmersById = useMemo(() => new Map(initialFarmers.map(f => [f.id, f])), [initialFarmers])
  const coopsById = useMemo(() => new Map(coopsList.map(c => [c.id, c])), [coopsList])

  const availableYears = useMemo(() => {
    const s = new Set<number>([currMeta.year])
    for (const e of entries) if (e.year >= 2020) s.add(e.year)
    return Array.from(s).sort((a, b) => b - a)
  }, [entries, currMeta.year])

  const allMonthly = useMemo(
    () => buildFarmerMonthlyRecords(entries, initialFarmers, coopsList),
    [entries, initialFarmers, coopsList],
  )

  const filter = useMemo(
    () => ({
      year: granularity === 'yearly' ? null : (year === '' ? null : Number(year)),
      month: month === '' ? null : Number(month),
      quarter: quarter === '' ? null : Number(quarter),
      farmerId: farmerId || null,
      search: search || null,
    }),
    [granularity, year, month, quarter, farmerId, search],
  )

  const filteredMonthly = useMemo(
    () => filterMonthlyRecords(allMonthly, filter),
    [allMonthly, filter],
  )

  const filteredWeekly = useMemo(
    () =>
      filterWeeklyEntries(entries, filter, farmersById, coopsById).sort((a, b) =>
        (b.week_start || '').localeCompare(a.week_start || ''),
      ),
    [entries, filter, farmersById, coopsById],
  )

  const kpis = useMemo(() => computeHeadlineKpis(filteredMonthly), [filteredMonthly])
  const activeFarmersCount = useMemo(
    () => initialFarmers.filter(f => f.is_active).length,
    [initialFarmers],
  )

  const trendSeries = useMemo(
    () => aggregateFarmerIncomeSeries(filteredWeekly, filteredMonthly, granularity, filter),
    [filteredWeekly, filteredMonthly, granularity, filter],
  )

  const costBreakdown = useMemo(
    () => summarizeCostBreakdown(filteredMonthly),
    [filteredMonthly],
  )

  const topFarmers = useMemo(() => {
    const map = new Map<string, { name: string; net: number; gross: number }>()
    for (const r of filteredMonthly) {
      const prev = map.get(r.farmerId) || { name: r.farmerName, net: 0, gross: 0 }
      prev.net += r.netIncome
      prev.gross += r.grossIncome
      map.set(r.farmerId, prev)
    }
    return Array.from(map.values())
      .sort((a, b) => b.net - a.net)
      .slice(0, 8)
  }, [filteredMonthly])

  const missingFarmers = useMemo(() => {
    const targetYear = year === '' ? currMeta.year : Number(year)
    if (granularity === 'weekly') {
      return findUnsubmittedFarmers(initialFarmers, entries, {
        year: targetYear,
        weekStart: currentWeekStart,
      })
    }
    return findUnsubmittedFarmers(initialFarmers, entries, {
      year: targetYear,
      month: month === '' ? currMeta.month : Number(month),
    })
  }, [initialFarmers, entries, granularity, year, month, currMeta.year, currMeta.month, currentWeekStart])

  function resetFilters() {
    setGranularity('monthly')
    setYear(currMeta.year)
    setMonth('')
    setQuarter('')
    setFarmerId('')
    setSearch('')
  }

  function openNewEntry(scope: 'weekly' | 'monthly_override', presetFarmerId = '') {
    const f = presetFarmerId ? farmersById.get(presetFarmerId) : undefined
    setModalInitial({
      entryScope: scope,
      farmerId: presetFarmerId,
      cooperativeId: cooperative?.id,
      weekStart: currentWeekStart,
      year: year === '' ? currMeta.year : Number(year),
      month: month === '' ? currMeta.month : Number(month),
      lactatingCows: f ? String(f.default_lactating_cows) : '',
      milkVolumeLiters: '',
      pricePerLiter: '',
      costFeedsForage: '',
      costBiologics: '',
      costLabor: '',
      costOther: '',
      remarks: '',
    })
  }

  function openEditMonthlyOverride(rec: FarmerMonthlyRecord) {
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
      const slug = (cooperative?.short_name || cooperative?.name || 'cooperative')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
      await exportFarmerIncomeWorkbook({
        filename: `${slug}-farmer-mfp-income-${year || 'all'}.xlsx`,
        monthlyRecords: filteredMonthly,
        weeklyEntries: filteredWeekly,
        farmers: initialFarmers,
        cooperatives: coopsList,
      })
    } finally {
      setExporting(false)
    }
  }

  const regions = getCoopRegions(cooperative)
  const compliancePct = activeFarmersCount > 0 ? Math.min(100, (kpis.farmersCount / activeFarmersCount) * 100) : 0

  return (
    <div style={{ padding: '1.25rem 1.5rem 2.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1 className="page-title">{cooperative?.name || 'Cooperative'} Income Dashboard</h1>
            <span className="badge" style={{ background: '#fef3c7', color: '#92400e', fontSize: '0.7rem', fontWeight: 700 }}>
              Cooperative Portal
            </span>
            {regions.map(reg => (
              <span
                key={reg}
                className="badge"
                style={{
                  background: reg === 'Unassigned' ? '#f1f5f9' : '#e0e7ff',
                  color: reg === 'Unassigned' ? '#64748b' : '#3730a3',
                  fontSize: '0.68rem',
                  fontWeight: 700,
                }}
              >
                {reg}
              </span>
            ))}
          </div>
          <p className="page-subtitle" style={{ marginTop: 4 }}>
            Accumulated MFP income from all your farmers. Farmers submit weekly; you can step in to edit weekly or override monthly figures.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          <Link href="/coop-income/farmers" className="btn btn-outline" style={{ fontSize: '0.78rem' }}>
            <Users size={14} /> Manage Farmers ({activeFarmersCount})
          </Link>
          <button
            type="button"
            disabled={exporting || filteredMonthly.length === 0}
            onClick={() => void handleExport()}
            className="btn btn-outline"
            style={{ fontSize: '0.78rem' }}
          >
            <FileSpreadsheet size={14} /> {exporting ? 'Exporting…' : 'Export Excel (.xlsx)'}
          </button>
          <button
            type="button"
            onClick={() => openNewEntry('weekly')}
            disabled={initialFarmers.length === 0}
            className="btn btn-gold"
            style={{ fontSize: '0.78rem', fontWeight: 700 }}
          >
            <Plus size={15} /> Record Income
          </button>
        </div>
      </div>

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
              ? 'Database migration required: please ask your Super Admin to run 20261229140000_farmer_coop_income_hierarchy.sql in Supabase.'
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

        <select
          className="form-input form-input-sm"
          style={{ width: 'auto' }}
          value={farmerId}
          onChange={e => setFarmerId(e.target.value)}
        >
          <option value="">All Farmers ({initialFarmers.length})</option>
          {initialFarmers.map(f => (
            <option key={f.id} value={f.id}>{f.full_name}</option>
          ))}
        </select>

        <div className="dash-search" style={{ minWidth: 180, flex: '1 1 180px', maxWidth: 260, background: '#f8fafc', padding: '0.26rem 0.6rem' }}>
          <Search size={14} color="#64748b" />
          <input
            type="text"
            placeholder="Search farmer or remarks…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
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
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Production &amp; Farmers Reporting</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--navy)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {kpis.farmersCount} / {activeFarmersCount}
            <span style={{ fontSize: '0.74rem', color: '#64748b', fontWeight: 600, marginLeft: 6 }}>
              ({kpis.lactatingCows.toLocaleString()} {kpis.lactatingCows === 1 ? 'cow' : 'cows'})
            </span>
          </div>
          <div style={{ height: 5, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden', marginTop: 6 }}>
            <div style={{ height: '100%', width: `${compliancePct}%`, background: '#16a34a' }} />
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 4 }}>
            Volume: <strong>{kpis.volumeLiters.toLocaleString(undefined, { maximumFractionDigits: 2 })} L</strong>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.9rem' }}>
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
                  <Pie
                    data={costBreakdown}
                    dataKey="amount"
                    nameKey="label"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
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
            Top Farmers by Net Income
          </h2>
          {topFarmers.length === 0 ? (
            <div style={{ height: 240, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.82rem' }}>
              No farmer data yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 240 }}>
              <ResponsiveContainer>
                <BarChart data={topFarmers} layout="vertical" margin={{ left: 10, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    type="number"
                    domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]}
                    tickFormatter={formatCompactPhp}
                    tick={{ fontSize: 10, fill: '#475569' }}
                  />
                  <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 10, fill: '#334155' }} />
                  <Tooltip formatter={(val: unknown) => formatSignedPhp(Number(val) || 0)} />
                  <ReferenceLine x={0} stroke="#64748b" strokeWidth={1} />
                  <Bar dataKey="net" name="Net Income" radius={[0, 4, 4, 0]} maxBarSize={32}>
                    {topFarmers.map(f => (
                      <Cell key={f.name} fill={f.net < 0 ? '#dc2626' : '#16a34a'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
        {([
          { id: 'monthly', label: `Monthly Farmer Income (${filteredMonthly.length})` },
          { id: 'weekly', label: `Weekly Entries (${filteredWeekly.length})` },
          { id: 'missing', label: `Not Yet Submitted (${missingFarmers.length})` },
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
      {activeTab === 'monthly' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', minWidth: 1320, fontSize: '0.75rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Month and Year</th>
                  <th style={{ textAlign: 'left' }}>Name of Farmer</th>
                  <th style={{ textAlign: 'left' }}>Name of Cooperative/Enterprise</th>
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
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredMonthly.length === 0 ? (
                  <tr>
                    <td colSpan={15} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No farmer income entries match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredMonthly.map(r => (
                    <tr key={r.key} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ textAlign: 'left', fontWeight: 700, whiteSpace: 'nowrap', padding: '0.5rem 0.65rem', color: 'var(--navy)' }}>{r.monthYearLabel}</td>
                      <td style={{ textAlign: 'left', fontWeight: 600, padding: '0.5rem 0.65rem' }}>{r.farmerName}</td>
                      <td style={{ textAlign: 'left', color: '#475569', padding: '0.5rem 0.65rem' }}>{r.cooperativeName}</td>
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
                      <td style={{ textAlign: 'center', padding: '0.45rem 0.5rem', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '0.2rem 0.45rem', fontSize: '0.68rem' }}
                          onClick={() => openEditMonthlyOverride(r)}
                        >
                          <Edit2 size={11} /> Edit Monthly
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredMonthly.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--navy-800)', color: 'white', borderTop: '2px solid var(--gold)', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
                    <td colSpan={3} style={{ padding: '0.6rem 0.7rem', color: 'var(--gold-light)', textAlign: 'left' }}>GRAND TOTAL</td>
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
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Weekly Entries */}
      {activeTab === 'weekly' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', minWidth: 1020, fontSize: '0.76rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Week</th>
                  <th style={{ textAlign: 'left' }}>Farmer</th>
                  <th>Cows</th>
                  <th>Volume (L)</th>
                  <th>Price/L</th>
                  <th>Gross Income</th>
                  <th>Total Costs</th>
                  <th>Net Income</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredWeekly.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                      No weekly entries in the selected filter.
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
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{w.lactating_cows}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{w.milk_volume_liters.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(w.price_per_liter)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, padding: '0.5rem 0.55rem' }}>{formatSignedPhp(w.gross_income)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#b45309', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(w.total_costs)}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: w.net_income >= 0 ? '#15803d' : '#dc2626', padding: '0.5rem 0.55rem' }}>{formatSignedPhp(w.net_income)}</td>
                      <td style={{ textAlign: 'center', padding: '0.45rem 0.55rem', whiteSpace: 'nowrap' }}>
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
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Not Yet Submitted */}
      {activeTab === 'missing' && (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '0.7rem 1rem', borderBottom: '1px solid #e2e8f0', fontSize: '0.78rem', color: '#475569', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={14} />
            Showing active farmers with no submission for{' '}
            <strong>
              {granularity === 'weekly'
                ? formatWeekRange(currentWeekStart, normalizeToMonday(currentWeekStart).week_end, currMeta.week_number)
                : formatMonthYear(year === '' ? currMeta.year : Number(year), month === '' ? currMeta.month : Number(month))}
            </strong>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ width: '100%', fontSize: '0.8rem' }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left' }}>Name of Farmer</th>
                  <th style={{ textAlign: 'left' }}>Email</th>
                  <th>Default Cows</th>
                  <th>Account</th>
                  <th>Quick Entry</th>
                </tr>
              </thead>
              <tbody>
                {missingFarmers.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '2rem', color: '#15803d', fontWeight: 600 }}>
                      All active farmers have submitted!
                    </td>
                  </tr>
                ) : (
                  missingFarmers.map(f => (
                    <tr key={f.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ textAlign: 'left', fontWeight: 700, color: 'var(--navy)', padding: '0.55rem 0.75rem' }}>{f.full_name}</td>
                      <td style={{ textAlign: 'left', color: '#64748b', padding: '0.55rem 0.75rem' }}>{f.email || '—'}</td>
                      <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.75rem' }}>{f.default_lactating_cows}</td>
                      <td style={{ textAlign: 'center', padding: '0.55rem 0.75rem' }}>
                        <span className="badge" style={{ fontSize: '0.68rem', background: f.user_id ? '#ede9fe' : '#fef3c7', color: f.user_id ? '#6d28d9' : '#92400e' }}>
                          {f.user_id ? 'Login Enabled' : 'Coop-Managed'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', padding: '0.5rem 0.75rem', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 5 }}>
                          <button type="button" className="btn btn-outline" style={{ padding: '0.24rem 0.5rem', fontSize: '0.72rem' }} onClick={() => openNewEntry('weekly', f.id)}>
                            Log Weekly
                          </button>
                          <button type="button" className="btn btn-gold" style={{ padding: '0.24rem 0.5rem', fontSize: '0.72rem' }} onClick={() => openNewEntry('monthly_override', f.id)}>
                            Log Monthly
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modalInitial && (
        <FarmerIncomeEntryModal
          initial={modalInitial}
          farmers={initialFarmers}
          cooperatives={coopsList}
          showCoopSelect={false}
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
    </div>
  )
}
