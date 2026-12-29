'use client'

import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  Save,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  formatCompactPhp,
  formatWeekRange,
  getCoopRegions,
  normalizeToMonday,
  shiftIsoDays,
  type CoopOption,
} from '@/lib/coop-income'
import {
  buildFarmerMonthlyRecords,
  computeIncomeMetrics,
  formatMonthYear,
  formatSignedPhp,
  type FarmerIncomeEntry,
  type FarmerProfile,
} from '@/lib/farmer-income'

type FormState = {
  weekStart: string
  lactatingCows: string
  milkVolumeLiters: string
  pricePerLiter: string
  costFeedsForage: string
  costBiologics: string
  costLabor: string
  costOther: string
  remarks: string
}

function buildFormState(weekStart: string, farmer: FarmerProfile | null, existing?: FarmerIncomeEntry): FormState {
  if (existing) {
    return {
      weekStart: existing.week_start || weekStart,
      lactatingCows: String(existing.lactating_cows),
      milkVolumeLiters: String(existing.milk_volume_liters),
      pricePerLiter: String(existing.price_per_liter),
      costFeedsForage: String(existing.cost_feeds_forage),
      costBiologics: String(existing.cost_biologics),
      costLabor: String(existing.cost_labor),
      costOther: String(existing.cost_other),
      remarks: existing.remarks || '',
    }
  }
  return {
    weekStart,
    lactatingCows: String(farmer?.default_lactating_cows ?? 0),
    milkVolumeLiters: '',
    pricePerLiter: '',
    costFeedsForage: '',
    costBiologics: '',
    costLabor: '',
    costOther: '',
    remarks: '',
  }
}

export function FarmerWeeklyPortal({
  farmer,
  cooperative,
  initialEntries,
  currentWeekStart,
  loadError,
  missingMigration,
}: {
  farmer: FarmerProfile | null
  cooperative: CoopOption | null
  initialEntries: FarmerIncomeEntry[]
  currentWeekStart: string
  loadError: string | null
  missingMigration: boolean
}) {
  const [entries, setEntries] = useState<FarmerIncomeEntry[]>(initialEntries)
  const weeklyEntries = useMemo(
    () =>
      entries
        .filter(e => e.entry_scope === 'weekly' && e.week_start)
        .sort((a, b) => (b.week_start || '').localeCompare(a.week_start || '')),
    [entries],
  )
  const weeklyByStart = useMemo(() => {
    const map = new Map<string, FarmerIncomeEntry>()
    for (const e of weeklyEntries) {
      if (e.week_start) map.set(e.week_start, e)
    }
    return map
  }, [weeklyEntries])

  const [form, setForm] = useState<FormState>(() =>
    buildFormState(currentWeekStart, farmer, weeklyByStart.get(currentWeekStart)),
  )
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const selectedMeta = useMemo(() => {
    try {
      return normalizeToMonday(form.weekStart || currentWeekStart)
    } catch {
      return normalizeToMonday(currentWeekStart)
    }
  }, [form.weekStart, currentWeekStart])

  const existingForSelected = weeklyByStart.get(selectedMeta.week_start)
  const currentMeta = useMemo(() => normalizeToMonday(currentWeekStart), [currentWeekStart])

  const monthlyRecords = useMemo(
    () => (farmer ? buildFarmerMonthlyRecords(entries, [farmer], cooperative ? [cooperative] : []) : []),
    [entries, farmer, cooperative],
  )

  const kpis = useMemo(() => {
    const thisMonth = monthlyRecords.find(
      m => m.year === currentMeta.year && m.month === currentMeta.month,
    )
    const ytdRows = monthlyRecords.filter(m => m.year === currentMeta.year)
    const ytdGross = ytdRows.reduce((s, r) => s + r.grossIncome, 0)
    const ytdCosts = ytdRows.reduce((s, r) => s + r.totalCosts, 0)
    const ytdNet = ytdRows.reduce((s, r) => s + r.netIncome, 0)
    const ytdWeeks = weeklyEntries.filter(w => w.year === currentMeta.year).length
    return {
      monthGross: thisMonth?.grossIncome ?? 0,
      monthCosts: thisMonth?.totalCosts ?? 0,
      monthNet: thisMonth?.netIncome ?? 0,
      monthVol: thisMonth?.milkVolumeLiters ?? 0,
      monthSource: thisMonth?.sourceKind ?? null,
      ytdGross,
      ytdCosts,
      ytdNet,
      ytdWeeks,
    }
  }, [monthlyRecords, weeklyEntries, currentMeta])

  const chartData = useMemo(
    () =>
      [...weeklyEntries]
        .sort((a, b) => (a.week_start || '').localeCompare(b.week_start || ''))
        .slice(-12)
        .map(w => ({
          label: `W${String(w.week_number || 0).padStart(2, '0')}`,
          gross: w.gross_income,
          costs: w.total_costs,
          net: w.net_income,
        })),
    [weeklyEntries],
  )

  const live = useMemo(
    () =>
      computeIncomeMetrics({
        milk_volume_liters: Math.max(0, Number(form.milkVolumeLiters) || 0),
        price_per_liter: Math.max(0, Number(form.pricePerLiter) || 0),
        cost_feeds_forage: Math.max(0, Number(form.costFeedsForage) || 0),
        cost_biologics: Math.max(0, Number(form.costBiologics) || 0),
        cost_labor: Math.max(0, Number(form.costLabor) || 0),
        cost_other: Math.max(0, Number(form.costOther) || 0),
      }),
    [form],
  )

  function selectWeek(dateStr: string) {
    setFeedback(null)
    let normalized = currentWeekStart
    try {
      normalized = normalizeToMonday(dateStr).week_start
    } catch {
      normalized = currentWeekStart
    }
    setForm(buildFormState(normalized, farmer, weeklyByStart.get(normalized)))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/farmer-income', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entry_scope: 'weekly',
          week_start: selectedMeta.week_start,
          lactating_cows: form.lactatingCows === '' ? 0 : form.lactatingCows,
          milk_volume_liters: form.milkVolumeLiters,
          price_per_liter: form.pricePerLiter,
          cost_feeds_forage: form.costFeedsForage === '' ? 0 : form.costFeedsForage,
          cost_biologics: form.costBiologics === '' ? 0 : form.costBiologics,
          cost_labor: form.costLabor === '' ? 0 : form.costLabor,
          cost_other: form.costOther === '' ? 0 : form.costOther,
          remarks: form.remarks,
        }),
      })
      const data = (await res.json()) as { entry?: FarmerIncomeEntry; error?: string }
      if (!res.ok || !data.entry) {
        setFeedback({ kind: 'error', text: data.error || 'Failed to save weekly income.' })
        return
      }
      const saved = data.entry
      setEntries(prev => {
        const filtered = prev.filter(x => x.id !== saved.id)
        return [saved, ...filtered]
      })
      setFeedback({
        kind: 'success',
        text: `Saved ${formatWeekRange(saved.week_start || '', saved.week_end || '', saved.week_number || undefined)}.`,
      })
    } catch (err) {
      setFeedback({ kind: 'error', text: err instanceof Error ? err.message : 'Network error.' })
    } finally {
      setSaving(false)
    }
  }

  const regions = getCoopRegions(cooperative)

  return (
    <div style={{ padding: '1.25rem 1.5rem 2.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
            <h1 className="page-title">My Weekly MFP Income</h1>
            <span
              className="badge"
              style={{ background: '#fef3c7', color: '#92400e', fontSize: '0.7rem', fontWeight: 700 }}
            >
              {cooperative?.short_name || cooperative?.name || 'Cooperative'}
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
            Farmer: <strong>{farmer?.full_name || '—'}</strong> · Enter your weekly milk deliveries &amp; farm costs below.
          </p>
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

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
        <div className="card" style={{ padding: '0.9rem 1.05rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>
            {formatMonthYear(currentMeta.year, currentMeta.month)} Gross
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--navy)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {formatSignedPhp(kpis.monthGross)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
            {kpis.monthVol.toLocaleString(undefined, { maximumFractionDigits: 2 })} L delivered
          </div>
        </div>
        <div className="card" style={{ padding: '0.9rem 1.05rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>
            {formatMonthYear(currentMeta.year, currentMeta.month)} Total Costs
          </div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#b45309', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {formatSignedPhp(kpis.monthCosts)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
            Feeds, biologics, labor &amp; other
          </div>
        </div>
        <div className="card" style={{ padding: '0.9rem 1.05rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>
            {formatMonthYear(currentMeta.year, currentMeta.month)} Net Income
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: 800,
              color: kpis.monthNet >= 0 ? '#15803d' : '#dc2626',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatSignedPhp(kpis.monthNet)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
            {kpis.monthSource === 'monthly_override' ? 'Verified monthly by coop' : 'Accumulated from weekly logs'}
          </div>
        </div>
        <div className="card" style={{ padding: '0.9rem 1.05rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>{currentMeta.year} YTD Net</span>
            <TrendingUp size={15} color="#0f2040" />
          </div>
          <div
            style={{
              fontSize: '1.35rem',
              fontWeight: 800,
              color: kpis.ytdNet >= 0 ? 'var(--navy)' : '#dc2626',
              marginTop: 4,
              fontVariantNumeric: 'tabular-nums',
            }}
          >
            {formatSignedPhp(kpis.ytdNet)}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
            {kpis.ytdWeeks} weekly log{kpis.ytdWeeks === 1 ? '' : 's'} submitted
          </div>
        </div>
      </div>

      {/* Form + Chart */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1.15fr) minmax(300px, 1fr)', gap: '1rem' }}>
        <div className="card" style={{ padding: '1.15rem 1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Wallet size={17} color="#0a1628" />
              <h2 style={{ fontSize: '0.98rem', fontWeight: 800, color: 'var(--navy)' }}>
                {existingForSelected ? 'Update Weekly Entry' : 'Submit Weekly Entry'}
              </h2>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '0.28rem 0.45rem' }}
                onClick={() => selectWeek(shiftIsoDays(selectedMeta.week_start, -7))}
                title="Previous week"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '0.28rem 0.6rem', fontSize: '0.74rem' }}
                onClick={() => selectWeek(currentWeekStart)}
              >
                <Calendar size={13} /> This Week
              </button>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '0.28rem 0.45rem' }}
                onClick={() => selectWeek(shiftIsoDays(selectedMeta.week_start, 7))}
                title="Next week"
              >
                <ChevronRight size={15} />
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', flexWrap: 'wrap' }}>
              <input
                type="date"
                required
                className="form-input form-input-sm"
                value={form.weekStart}
                onChange={e => selectWeek(e.target.value)}
              />
              <span style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                {formatWeekRange(selectedMeta.week_start, selectedMeta.week_end, selectedMeta.week_number)}
              </span>
              {existingForSelected && (
                <span className="badge" style={{ background: '#dcfce7', color: '#15803d', fontSize: '0.68rem', fontWeight: 700 }}>
                  Already Submitted
                </span>
              )}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.65rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                  Lactating Cows
                </label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={form.lactatingCows}
                  onChange={e => setForm(p => ({ ...p, lactatingCows: e.target.value }))}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                  Volume (L) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={form.milkVolumeLiters}
                  onChange={e => setForm(p => ({ ...p, milkVolumeLiters: e.target.value }))}
                  placeholder="0.00"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                  Price / L (₱) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={form.pricePerLiter}
                  onChange={e => setForm(p => ({ ...p, pricePerLiter: e.target.value }))}
                  placeholder="0.00"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.55rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                  Feeds/Forage
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={form.costFeedsForage}
                  onChange={e => setForm(p => ({ ...p, costFeedsForage: e.target.value }))}
                  placeholder="0"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                  Biologics
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={form.costBiologics}
                  onChange={e => setForm(p => ({ ...p, costBiologics: e.target.value }))}
                  placeholder="0"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                  Labor
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={form.costLabor}
                  onChange={e => setForm(p => ({ ...p, costLabor: e.target.value }))}
                  placeholder="0"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                  Other Costs
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={form.costOther}
                  onChange={e => setForm(p => ({ ...p, costOther: e.target.value }))}
                  placeholder="0"
                />
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '0.6rem',
                background: 'var(--navy)',
                borderTop: '3px solid var(--gold)',
                borderRadius: 10,
                padding: '0.7rem 0.9rem',
                color: 'white',
              }}
            >
              <div>
                <div style={{ fontSize: '0.65rem', color: '#cbd5e1', textTransform: 'uppercase', fontWeight: 600 }}>Gross Income</div>
                <div style={{ fontSize: '1.02rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{formatSignedPhp(live.gross_income)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.65rem', color: '#cbd5e1', textTransform: 'uppercase', fontWeight: 600 }}>Total Costs</div>
                <div style={{ fontSize: '1.02rem', fontWeight: 800, color: '#fbbf24', fontVariantNumeric: 'tabular-nums' }}>{formatSignedPhp(live.total_costs)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.65rem', color: '#cbd5e1', textTransform: 'uppercase', fontWeight: 600 }}>Net Income</div>
                <div style={{ fontSize: '1.02rem', fontWeight: 800, color: live.net_income >= 0 ? '#4ade80' : '#f87171', fontVariantNumeric: 'tabular-nums' }}>
                  {formatSignedPhp(live.net_income)}
                </div>
              </div>
            </div>

            <input
              type="text"
              maxLength={1000}
              className="form-input form-input-sm"
              placeholder="Optional remarks…"
              value={form.remarks}
              onChange={e => setForm(p => ({ ...p, remarks: e.target.value }))}
            />

            {feedback && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  padding: '0.55rem 0.8rem',
                  borderRadius: 8,
                  background: feedback.kind === 'success' ? '#dcfce7' : '#fef2f2',
                  color: feedback.kind === 'success' ? '#15803d' : '#b91c1c',
                }}
              >
                {feedback.kind === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving || !farmer}
              className="btn btn-gold"
              style={{ justifyContent: 'center', fontWeight: 700 }}
            >
              <Save size={15} />
              {saving ? 'Saving…' : existingForSelected ? 'Update This Week' : 'Submit Weekly Income'}
            </button>
          </form>
        </div>

        {/* Chart */}
        <div className="card" style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column' }}>
          <h2 style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--navy)' }}>Recent Weekly Trend</h2>
          <p style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 2, marginBottom: '0.75rem' }}>
            Last 12 submitted weeks (Gross vs. Costs vs. Net Income)
          </p>
          {chartData.length === 0 ? (
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94a3b8', fontSize: '0.84rem' }}>
              No weekly entries submitted yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 270 }}>
              <ResponsiveContainer>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tickFormatter={formatCompactPhp} tick={{ fontSize: 11, fill: '#475569' }} width={64} />
                  <Tooltip formatter={(val: unknown) => formatSignedPhp(Number(val) || 0)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="gross" name="Gross Income" fill="#162d55" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="costs" name="Total Costs" fill="#f5a623" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="net" name="Net Income" fill="#16a34a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Monthly Accumulated Summary */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.85rem 1rem', borderBottom: '1px solid #e2e8f0' }}>
          <h2 style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--navy)' }}>
            My Monthly Summary (Accumulated from Weekly Logs)
          </h2>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', minWidth: 980, fontSize: '0.78rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Month &amp; Year</th>
                <th>Source</th>
                <th>Lactating Cows</th>
                <th>Volume (L)</th>
                <th>Price/L</th>
                <th>Gross Income</th>
                <th>Feeds/Forage</th>
                <th>Biologics</th>
                <th>Labor</th>
                <th>Other Costs</th>
                <th>Total Costs</th>
                <th>Net Income</th>
              </tr>
            </thead>
            <tbody>
              {monthlyRecords.length === 0 ? (
                <tr>
                  <td colSpan={12} style={{ textAlign: 'center', padding: '1.5rem', color: '#94a3b8' }}>
                    No monthly income records yet.
                  </td>
                </tr>
              ) : (
                monthlyRecords.map(r => (
                  <tr key={r.key} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ fontWeight: 700, color: 'var(--navy)', textAlign: 'left', padding: '0.55rem 0.7rem', whiteSpace: 'nowrap' }}>
                      {r.monthYearLabel}
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.55rem 0.5rem' }}>
                      <span
                        className="badge"
                        style={{
                          fontSize: '0.66rem',
                          background: r.sourceKind === 'monthly_override' ? '#fef3c7' : '#e0f2fe',
                          color: r.sourceKind === 'monthly_override' ? '#92400e' : '#0369a1',
                        }}
                      >
                        {r.sourceKind === 'monthly_override' ? 'Coop Monthly' : `${r.weeksCount} wk${r.weeksCount === 1 ? '' : 's'}`}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{r.lactatingCows.toLocaleString()}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{r.milkVolumeLiters.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{formatSignedPhp(r.pricePerLiter)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, padding: '0.55rem 0.6rem' }}>{formatSignedPhp(r.grossIncome)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{formatSignedPhp(r.costFeedsForage)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{formatSignedPhp(r.costBiologics)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{formatSignedPhp(r.costLabor)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.55rem 0.6rem' }}>{formatSignedPhp(r.costOther)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, color: '#b45309', padding: '0.55rem 0.6rem' }}>{formatSignedPhp(r.totalCosts)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: r.netIncome >= 0 ? '#15803d' : '#dc2626', padding: '0.55rem 0.6rem' }}>
                      {formatSignedPhp(r.netIncome)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Weekly History */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.85rem 1rem', borderBottom: '1px solid #e2e8f0' }}>
          <h2 style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--navy)' }}>
            Weekly Submission History ({weeklyEntries.length})
          </h2>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', minWidth: 880, fontSize: '0.78rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Week</th>
                <th>Cows</th>
                <th>Volume (L)</th>
                <th>Price/L</th>
                <th>Gross Income</th>
                <th>Total Costs</th>
                <th>Net Income</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {weeklyEntries.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '1.5rem', color: '#94a3b8' }}>
                    No weekly entries yet. Submit your first week above!
                  </td>
                </tr>
              ) : (
                weeklyEntries.map(w => (
                  <tr key={w.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ fontWeight: 600, textAlign: 'left', padding: '0.5rem 0.7rem', whiteSpace: 'nowrap' }}>
                      {formatWeekRange(w.week_start || '', w.week_end || '', w.week_number || undefined)}
                    </td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.6rem' }}>{w.lactating_cows}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.6rem' }}>{w.milk_volume_liters.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.5rem 0.6rem' }}>{formatSignedPhp(w.price_per_liter)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 700, padding: '0.5rem 0.6rem' }}>{formatSignedPhp(w.gross_income)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: '#b45309', padding: '0.5rem 0.6rem' }}>{formatSignedPhp(w.total_costs)}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 800, color: w.net_income >= 0 ? '#15803d' : '#dc2626', padding: '0.5rem 0.6rem' }}>
                      {formatSignedPhp(w.net_income)}
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.5rem 0.6rem' }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: '0.22rem 0.55rem', fontSize: '0.72rem' }}
                        onClick={() => w.week_start && selectWeek(w.week_start)}
                      >
                        <Edit2 size={12} /> Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
