'use client'

import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  Save,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import {
  formatCompactPhp,
  formatPhp,
  formatWeekRange,
  getCoopRegions,
  normalizeToMonday,
  shiftIsoDays,
  type CoopIncomeRecord,
  type CoopOption,
} from '@/lib/coop-income'

type FormState = {
  weekDate: string
  estimatedIncome: string
  mfpIncome: string
  otherIncome: string
  activeFarmers: string
  milkVolumeLiters: string
  remarks: string
}

function emptyFormForWeek(weekStart: string, existing?: CoopIncomeRecord): FormState {
  if (existing) {
    return {
      weekDate: existing.week_start,
      estimatedIncome: String(existing.estimated_income),
      mfpIncome: existing.mfp_income === null ? '' : String(existing.mfp_income),
      otherIncome: existing.other_income === null ? '' : String(existing.other_income),
      activeFarmers: existing.active_farmers === null ? '' : String(existing.active_farmers),
      milkVolumeLiters: existing.milk_volume_liters === null ? '' : String(existing.milk_volume_liters),
      remarks: existing.remarks || '',
    }
  }
  return {
    weekDate: weekStart,
    estimatedIncome: '',
    mfpIncome: '',
    otherIncome: '',
    activeFarmers: '',
    milkVolumeLiters: '',
    remarks: '',
  }
}

export function CoopWeeklyPortal({
  cooperative,
  initialEntries,
  currentWeekStart,
  loadError,
  missingMigration,
}: {
  cooperative: CoopOption | null
  initialEntries: CoopIncomeRecord[]
  currentWeekStart: string
  loadError: string | null
  missingMigration: boolean
}) {
  const [entries, setEntries] = useState<CoopIncomeRecord[]>(initialEntries)
  const initialCurrentEntry = initialEntries.find(e => e.week_start === currentWeekStart)
  const [form, setForm] = useState<FormState>(() =>
    emptyFormForWeek(currentWeekStart, initialCurrentEntry),
  )
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    Number(currentWeekStart.slice(0, 4)) || 2026,
  )
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const entryByWeek = useMemo(() => {
    const map = new Map<string, CoopIncomeRecord>()
    for (const e of entries) map.set(e.week_start, e)
    return map
  }, [entries])

  const selectedWeekMeta = useMemo(() => {
    try {
      return normalizeToMonday(form.weekDate || currentWeekStart)
    } catch {
      return normalizeToMonday(currentWeekStart)
    }
  }, [form.weekDate, currentWeekStart])

  const existingForSelectedWeek = entryByWeek.get(selectedWeekMeta.week_start)
  const currentWeekEntry = entryByWeek.get(currentWeekStart)

  const availableYears = useMemo(() => {
    const set = new Set<number>([Number(currentWeekStart.slice(0, 4)) || 2026])
    for (const e of entries) set.add(e.year)
    return Array.from(set).sort((a, b) => b - a)
  }, [entries, currentWeekStart])

  const yearEntries = useMemo(
    () =>
      entries
        .filter(e => e.year === selectedYear)
        .sort((a, b) => b.week_start.localeCompare(a.week_start)),
    [entries, selectedYear],
  )

  const kpis = useMemo(() => {
    const currMeta = normalizeToMonday(currentWeekStart)
    let monthTotal = 0
    let quarterTotal = 0
    let yearTotal = 0
    for (const e of entries) {
      if (e.year === currMeta.year) {
        yearTotal += e.estimated_income
        if (e.quarter === currMeta.quarter) quarterTotal += e.estimated_income
        if (e.month === currMeta.month) monthTotal += e.estimated_income
      }
    }
    const currYearCount = entries.filter(e => e.year === currMeta.year).length
    const avgWeekly = currYearCount > 0 ? yearTotal / currYearCount : 0
    return { monthTotal, quarterTotal, yearTotal, avgWeekly, currYearCount }
  }, [entries, currentWeekStart])

  const chartData = useMemo(
    () =>
      [...yearEntries]
        .sort((a, b) => a.week_start.localeCompare(b.week_start))
        .slice(-16)
        .map(e => ({
          label: `W${String(e.week_number).padStart(2, '0')}`,
          fullRange: formatWeekRange(e.week_start, e.week_end, e.week_number),
          income: e.estimated_income,
        })),
    [yearEntries],
  )

  function selectWeek(dateStr: string) {
    setFeedback(null)
    let normalized = currentWeekStart
    try {
      normalized = normalizeToMonday(dateStr).week_start
    } catch {
      normalized = currentWeekStart
    }
    setForm(emptyFormForWeek(normalized, entryByWeek.get(normalized)))
  }

  function applySplitSum() {
    const mfp = Number(form.mfpIncome) || 0
    const other = Number(form.otherIncome) || 0
    const total = Math.round((mfp + other) * 100) / 100
    setForm(prev => ({ ...prev, estimatedIncome: String(total) }))
  }

  const parsedEst = Number(form.estimatedIncome)
  const parsedFarmers = Number(form.activeFarmers)
  const parsedVol = Number(form.milkVolumeLiters)
  const previewPerFarmer =
    Number.isFinite(parsedEst) && parsedEst >= 0 && Number.isFinite(parsedFarmers) && parsedFarmers > 0
      ? parsedEst / parsedFarmers
      : null
  const previewPerLiter =
    Number.isFinite(parsedEst) && parsedEst >= 0 && Number.isFinite(parsedVol) && parsedVol > 0
      ? parsedEst / parsedVol
      : null
  const splitSum =
    (form.mfpIncome.trim() !== '' ? Number(form.mfpIncome) || 0 : 0) +
    (form.otherIncome.trim() !== '' ? Number(form.otherIncome) || 0 : 0)
  const hasSplitInput = form.mfpIncome.trim() !== '' || form.otherIncome.trim() !== ''

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch('/api/coop-income', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          week_start: selectedWeekMeta.week_start,
          estimated_income: form.estimatedIncome,
          mfp_income: form.mfpIncome === '' ? null : form.mfpIncome,
          other_income: form.otherIncome === '' ? null : form.otherIncome,
          active_farmers: form.activeFarmers === '' ? null : form.activeFarmers,
          milk_volume_liters: form.milkVolumeLiters === '' ? null : form.milkVolumeLiters,
          remarks: form.remarks,
        }),
      })
      const json = (await res.json()) as { entry?: CoopIncomeRecord; error?: string }
      if (!res.ok || !json.entry) {
        setFeedback({ kind: 'error', text: json.error || 'Could not save weekly income.' })
        return
      }
      const saved = json.entry
      setEntries(prev => {
        const filtered = prev.filter(item => item.week_start !== saved.week_start)
        return [saved, ...filtered].sort((a, b) => b.week_start.localeCompare(a.week_start))
      })
      setSelectedYear(saved.year)
      setForm(emptyFormForWeek(saved.week_start, saved))
      setFeedback({
        kind: 'success',
        text: `Saved weekly income for ${formatWeekRange(saved.week_start, saved.week_end, saved.week_number)}.`,
      })
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Network error while saving.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem', paddingBottom: '2.5rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1 className="page-title" style={{ margin: 0 }}>
              {cooperative?.name || 'Cooperative Weekly Income'}
            </h1>
            {getCoopRegions(cooperative).map(reg => (
              <span
                key={reg}
                className="badge"
                style={{
                  background: reg === 'Unassigned' ? '#f1f5f9' : '#e0e7ff',
                  color: reg === 'Unassigned' ? '#64748b' : '#3730a3',
                }}
              >
                {reg === 'Unassigned' ? 'Region Unassigned' : `Region ${reg}`}
              </span>
            ))}
            <span
              className="badge"
              style={{
                background: currentWeekEntry ? '#dcfce7' : '#fef3c7',
                color: currentWeekEntry ? '#15803d' : '#b45309',
                gap: 4,
              }}
            >
              {currentWeekEntry ? <CheckCircle2 size={12} /> : <Clock size={12} />}
              {currentWeekEntry ? 'This week submitted' : 'This week pending'}
            </span>
          </div>
          <p className="page-subtitle" style={{ marginTop: 4 }}>
            Submit or update your cooperative&apos;s estimated weekly income. Past weeks remain editable anytime.
          </p>
        </div>
      </div>

      {missingMigration ? (
        <div role="alert" className="card" style={{ padding: '1rem 1.25rem', borderColor: '#fcd34d', background: '#fffbeb', color: '#92400e', fontSize: '0.86rem' }}>
          <strong>Database migration pending:</strong> Apply{' '}
          <code>supabase/migrations/20261228110000_cooperative_weekly_income.sql</code> in Supabase SQL Editor to enable weekly income submissions.
        </div>
      ) : loadError ? (
        <div role="alert" className="card" style={{ padding: '1rem 1.25rem', borderColor: '#fca5a5', background: '#fef2f2', color: '#991b1b', fontSize: '0.86rem' }}>
          {loadError}
        </div>
      ) : null}

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.85rem' }}>
        <div className="card" style={{ padding: '1rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>This Month (YTD)</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--navy)', marginTop: 4 }}>
            {formatPhp(kpis.monthTotal)}
          </div>
        </div>
        <div className="card" style={{ padding: '1rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>This Quarter</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--navy)', marginTop: 4 }}>
            {formatPhp(kpis.quarterTotal)}
          </div>
        </div>
        <div className="card" style={{ padding: '1rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Year-to-Date Total</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#15803d', marginTop: 4 }}>
            {formatPhp(kpis.yearTotal)}
          </div>
        </div>
        <div className="card" style={{ padding: '1rem 1.1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Avg Weekly Income ({kpis.currYearCount} wk{kpis.currYearCount === 1 ? '' : 's'})</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--navy)', marginTop: 4 }}>
            {formatPhp(kpis.avgWeekly)}
          </div>
        </div>
      </div>

      {/* Main layout: Entry Form + Recent Trend */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1rem', alignItems: 'start' }}>
        {/* Weekly Form */}
        <form onSubmit={handleSubmit} className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Wallet size={18} color="var(--navy)" />
              <h2 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--navy)', margin: 0 }}>
                {existingForSelectedWeek ? 'Update Weekly Income' : 'Record Weekly Income'}
              </h2>
            </div>
            {existingForSelectedWeek && (
              <span className="badge" style={{ background: '#dbeafe', color: '#1d4ed8', fontSize: '0.68rem' }}>
                Editing Existing Entry
              </span>
            )}
          </div>

          {/* Week Selector */}
          <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: 10, padding: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.76rem', fontWeight: 700, color: 'var(--navy)' }}>
                <Calendar size={14} />
                {formatWeekRange(selectedWeekMeta.week_start, selectedWeekMeta.week_end, selectedWeekMeta.week_number)}
              </span>
              <div style={{ display: 'inline-flex', gap: 4 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.25rem 0.45rem', fontSize: '0.72rem' }}
                  onClick={() => selectWeek(shiftIsoDays(selectedWeekMeta.week_start, -7))}
                  title="Previous week"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.25rem 0.55rem', fontSize: '0.72rem' }}
                  onClick={() => selectWeek(currentWeekStart)}
                >
                  This Week
                </button>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '0.25rem 0.45rem', fontSize: '0.72rem' }}
                  onClick={() => selectWeek(shiftIsoDays(selectedWeekMeta.week_start, 7))}
                  title="Next week"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" style={{ fontSize: '0.72rem' }}>Pick any date in the reporting week (snaps to Monday–Sunday)</label>
              <input
                type="date"
                className="form-input"
                value={selectedWeekMeta.week_start}
                onChange={e => selectWeek(e.target.value)}
                required
              />
            </div>
          </div>

          {/* Income Fields */}
          <div className="form-group">
            <label className="form-label">
              Total Estimated Income (₱) <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              className="form-input"
              placeholder="e.g. 85000.00"
              value={form.estimatedIncome}
              onChange={e => setForm(prev => ({ ...prev, estimatedIncome: e.target.value }))}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">MFP Income (₱, optional)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                placeholder="e.g. 60000"
                value={form.mfpIncome}
                onChange={e => setForm(prev => ({ ...prev, mfpIncome: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Other / Commercial Sales (₱, optional)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                placeholder="e.g. 25000"
                value={form.otherIncome}
                onChange={e => setForm(prev => ({ ...prev, otherIncome: e.target.value }))}
              />
            </div>
          </div>

          {hasSplitInput && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', color: '#475569', background: '#f1f5f9', padding: '0.4rem 0.65rem', borderRadius: 6 }}>
              <span>MFP + Other sum: <strong>{formatPhp(splitSum)}</strong></span>
              <button
                type="button"
                onClick={applySplitSum}
                style={{ border: 'none', background: 'transparent', color: '#1d4ed8', fontWeight: 700, cursor: 'pointer', fontSize: '0.72rem' }}
              >
                Use sum as Total
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">Active Farmers (optional)</label>
              <input
                type="number"
                step="1"
                min="0"
                className="form-input"
                placeholder="e.g. 28"
                value={form.activeFarmers}
                onChange={e => setForm(prev => ({ ...prev, activeFarmers: e.target.value }))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Milk Volume Sold (L, optional)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                placeholder="e.g. 1250"
                value={form.milkVolumeLiters}
                onChange={e => setForm(prev => ({ ...prev, milkVolumeLiters: e.target.value }))}
              />
            </div>
          </div>

          {/* Live derived metrics */}
          {(previewPerFarmer !== null || previewPerLiter !== null) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {previewPerFarmer !== null && (
                <span className="badge" style={{ background: '#dcfce7', color: '#166534' }}>
                  Est. / Farmer: {formatPhp(previewPerFarmer)}
                </span>
              )}
              {previewPerLiter !== null && (
                <span className="badge" style={{ background: '#e0f2fe', color: '#075985' }}>
                  Avg ₱ / Liter: {formatPhp(previewPerLiter)}
                </span>
              )}
            </div>
          )}

          <div className="form-group">
            <label className="form-label">Remarks (optional)</label>
            <textarea
              className="form-input"
              rows={2}
              maxLength={1000}
              placeholder="Notes on deliveries, price changes, or weather disruptions…"
              value={form.remarks}
              onChange={e => setForm(prev => ({ ...prev, remarks: e.target.value }))}
            />
          </div>

          {feedback && (
            <div
              role="status"
              style={{
                padding: '0.65rem 0.85rem',
                borderRadius: 8,
                fontSize: '0.8rem',
                fontWeight: 600,
                background: feedback.kind === 'success' ? '#dcfce7' : '#fee2e2',
                color: feedback.kind === 'success' ? '#166534' : '#991b1b',
                border: `1px solid ${feedback.kind === 'success' ? '#86efac' : '#fca5a5'}`,
              }}
            >
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || missingMigration}
            className="btn btn-gold"
            style={{ justifyContent: 'center', padding: '0.7rem 1rem', fontSize: '0.9rem' }}
          >
            <Save size={16} />
            {saving
              ? 'Saving…'
              : existingForSelectedWeek
                ? 'Update Weekly Income'
                : 'Submit Weekly Income'}
          </button>
        </form>

        {/* Personal Weekly Trend Chart */}
        <div className="card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <TrendingUp size={17} color="var(--navy)" />
              <h2 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--navy)', margin: 0 }}>
                Weekly Income Trend ({selectedYear})
              </h2>
            </div>
            <select
              className="form-input form-input-sm"
              style={{ width: 'auto' }}
              value={selectedYear}
              onChange={e => setSelectedYear(Number(e.target.value))}
            >
              {availableYears.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          {chartData.length === 0 ? (
            <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.85rem' }}>
              No weekly entries recorded for {selectedYear} yet. Submit your first week using the form.
            </div>
          ) : (
            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, bottom: 8, left: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={v => formatCompactPhp(Number(v))} />
                  <Tooltip
                    formatter={(val: unknown) => [formatPhp(Number(val)), 'Est. Income']}
                    labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullRange ?? '')}
                  />
                  <Bar dataKey="income" fill="#162d55" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* History Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.2rem', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--navy)', margin: 0 }}>
            Submission History ({selectedYear}) — {yearEntries.length} week{yearEntries.length === 1 ? '' : 's'}
          </h2>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ fontSize: '0.8rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Reporting Week</th>
                <th style={{ textAlign: 'right' }}>Total Est. Income</th>
                <th style={{ textAlign: 'right' }}>MFP</th>
                <th style={{ textAlign: 'right' }}>Other</th>
                <th style={{ textAlign: 'right' }}>Farmers</th>
                <th style={{ textAlign: 'right' }}>Est. / Farmer</th>
                <th style={{ textAlign: 'right' }}>Milk (L)</th>
                <th style={{ textAlign: 'left' }}>Remarks</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {yearEntries.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                    No submissions for {selectedYear}.
                  </td>
                </tr>
              ) : (
                yearEntries.map(row => (
                  <tr key={row.id}>
                    <td style={{ textAlign: 'left', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      {formatWeekRange(row.week_start, row.week_end, row.week_number)}
                    </td>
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
                        ? row.milk_volume_liters.toLocaleString('en-PH', { maximumFractionDigits: 2 })
                        : '—'}
                    </td>
                    <td style={{ textAlign: 'left', maxWidth: 220 }}>{row.remarks || '—'}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: '0.25rem 0.55rem', fontSize: '0.72rem' }}
                        onClick={() => {
                          selectWeek(row.week_start)
                          window.scrollTo({ top: 0, behavior: 'smooth' })
                        }}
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
