'use client'

import { useMemo, useState } from 'react'
import { Save, Trash2, X } from 'lucide-react'
import { formatWeekRange, MONTH_OPTIONS, normalizeToMonday, type CoopOption } from '@/lib/coop-income'
import {
  computeIncomeMetrics,
  formatMonthYear,
  formatSignedPhp,
  type EntryScope,
  type FarmerIncomeEntry,
  type FarmerProfile,
} from '@/lib/farmer-income'

export interface EntryModalInitial {
  id?: string | null
  entryScope: EntryScope
  farmerId: string
  cooperativeId?: string
  weekStart: string
  year: number
  month: number
  lactatingCows: string
  milkVolumeLiters: string
  pricePerLiter: string
  costFeedsForage: string
  costBiologics: string
  costLabor: string
  costOther: string
  remarks: string
}

export function FarmerIncomeEntryModal({
  initial,
  farmers,
  cooperatives,
  showCoopSelect,
  onClose,
  onSaved,
  onDeleted,
}: {
  initial: EntryModalInitial
  farmers: FarmerProfile[]
  cooperatives: CoopOption[]
  showCoopSelect: boolean
  onClose: () => void
  onSaved: (entry: FarmerIncomeEntry) => void
  onDeleted?: (deletedId: string) => void
}) {
  const [scope, setScope] = useState<EntryScope>(initial.entryScope)
  const [coopId, setCoopId] = useState(initial.cooperativeId || '')
  const [farmerId, setFarmerId] = useState(initial.farmerId || '')
  const [weekStart, setWeekStart] = useState(initial.weekStart)
  const [year, setYear] = useState(String(initial.year))
  const [month, setMonth] = useState(String(initial.month))
  const [lactatingCows, setLactatingCows] = useState(initial.lactatingCows)
  const [milkVolumeLiters, setMilkVolumeLiters] = useState(initial.milkVolumeLiters)
  const [pricePerLiter, setPricePerLiter] = useState(initial.pricePerLiter)
  const [costFeedsForage, setCostFeedsForage] = useState(initial.costFeedsForage)
  const [costBiologics, setCostBiologics] = useState(initial.costBiologics)
  const [costLabor, setCostLabor] = useState(initial.costLabor)
  const [costOther, setCostOther] = useState(initial.costOther)
  const [remarks, setRemarks] = useState(initial.remarks)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const visibleFarmers = useMemo(() => {
    const active = farmers.filter(f => f.is_active || f.id === farmerId)
    if (showCoopSelect && coopId) {
      return active.filter(f => f.cooperative_id === coopId)
    }
    return active
  }, [farmers, showCoopSelect, coopId, farmerId])

  const weekMeta = useMemo(() => {
    try {
      return normalizeToMonday(weekStart)
    } catch {
      return null
    }
  }, [weekStart])

  const live = useMemo(() => {
    const vol = Math.max(0, Number(milkVolumeLiters) || 0)
    const price = Math.max(0, Number(pricePerLiter) || 0)
    const feeds = Math.max(0, Number(costFeedsForage) || 0)
    const bio = Math.max(0, Number(costBiologics) || 0)
    const labor = Math.max(0, Number(costLabor) || 0)
    const other = Math.max(0, Number(costOther) || 0)
    return computeIncomeMetrics({
      milk_volume_liters: vol,
      price_per_liter: price,
      cost_feeds_forage: feeds,
      cost_biologics: bio,
      cost_labor: labor,
      cost_other: other,
    })
  }, [milkVolumeLiters, pricePerLiter, costFeedsForage, costBiologics, costLabor, costOther])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!farmerId) {
      setError('Please select a farmer.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const payload = {
        farmer_id: farmerId,
        entry_scope: scope,
        week_start: scope === 'weekly' ? (weekMeta?.week_start || weekStart) : null,
        year: scope === 'monthly_override' ? Number(year) : undefined,
        month: scope === 'monthly_override' ? Number(month) : undefined,
        lactating_cows: lactatingCows === '' ? 0 : lactatingCows,
        milk_volume_liters: milkVolumeLiters,
        price_per_liter: pricePerLiter,
        cost_feeds_forage: costFeedsForage === '' ? 0 : costFeedsForage,
        cost_biologics: costBiologics === '' ? 0 : costBiologics,
        cost_labor: costLabor === '' ? 0 : costLabor,
        cost_other: costOther === '' ? 0 : costOther,
        remarks,
      }

      const isPatch = Boolean(initial.id && initial.entryScope === scope)
      const res = await fetch(
        isPatch ? `/api/farmer-income/${initial.id}` : '/api/farmer-income',
        {
          method: isPatch ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      )
      const data = (await res.json()) as { entry?: FarmerIncomeEntry; error?: string }
      if (!res.ok || !data.entry) {
        setError(data.error || 'Failed to save income entry.')
        return
      }
      onSaved(data.entry)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!initial.id || !onDeleted) return
    const label =
      initial.entryScope === 'monthly_override'
        ? 'Clear this monthly override and fall back to weekly submissions?'
        : 'Delete this weekly income entry?'
    if (!window.confirm(label)) return
    setDeleting(true)
    setError('')
    try {
      const res = await fetch(`/api/farmer-income/${initial.id}`, { method: 'DELETE' })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) {
        setError(data.error || 'Failed to delete entry.')
        return
      }
      onDeleted(initial.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.')
    } finally {
      setDeleting(false)
    }
  }

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.75rem',
    fontWeight: 600,
    color: '#475569',
    marginBottom: '0.25rem',
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 110,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        background: 'rgba(10, 22, 40, 0.62)',
        backdropFilter: 'blur(3px)',
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 680,
          maxHeight: '92vh',
          overflowY: 'auto',
          padding: '1.25rem 1.4rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
          <div>
            <h2 style={{ fontSize: '1.08rem', fontWeight: 800, color: 'var(--navy)' }}>
              {initial.id
                ? scope === 'monthly_override'
                  ? 'Update Monthly Income (Coop Override)'
                  : 'Edit Weekly Farmer Income'
                : 'Record Farmer MFP Income'}
            </h2>
            <p style={{ fontSize: '0.76rem', color: '#64748b', marginTop: 2 }}>
              {scope === 'monthly_override'
                ? 'Sets the official monthly figures for this farmer (supersedes weekly sums without double-counting).'
                : 'Weekly submissions automatically roll up into the farmer’s monthly and cooperative totals.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Scope toggle */}
        <div style={{ display: 'flex', gap: 6, marginBottom: '1rem', background: '#f1f5f9', padding: 4, borderRadius: 8 }}>
          <button
            type="button"
            onClick={() => setScope('weekly')}
            style={{
              flex: 1,
              padding: '0.4rem 0.7rem',
              borderRadius: 6,
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.78rem',
              fontWeight: 700,
              background: scope === 'weekly' ? 'var(--navy)' : 'transparent',
              color: scope === 'weekly' ? 'white' : '#475569',
            }}
          >
            Weekly Input (Mon–Sun)
          </button>
          <button
            type="button"
            onClick={() => setScope('monthly_override')}
            style={{
              flex: 1,
              padding: '0.4rem 0.7rem',
              borderRadius: 6,
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.78rem',
              fontWeight: 700,
              background: scope === 'monthly_override' ? 'var(--navy)' : 'transparent',
              color: scope === 'monthly_override' ? 'white' : '#475569',
            }}
          >
            Monthly Override (Coop / Admin)
          </button>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              borderRadius: 8,
              padding: '0.6rem 0.85rem',
              fontSize: '0.8rem',
              marginBottom: '0.9rem',
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: showCoopSelect ? '1fr 1fr' : '1fr', gap: '0.75rem' }}>
            {showCoopSelect && (
              <div>
                <label style={labelStyle}>Cooperative / Enterprise</label>
                <select
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={coopId}
                  onChange={e => {
                    setCoopId(e.target.value)
                    setFarmerId('')
                  }}
                >
                  <option value="">All Cooperatives</option>
                  {cooperatives.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label style={labelStyle}>
                Name of Farmer <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <select
                required
                className="form-input form-input-sm"
                style={{ width: '100%' }}
                value={farmerId}
                onChange={e => {
                  const id = e.target.value
                  setFarmerId(id)
                  const match = farmers.find(f => f.id === id)
                  if (match && !initial.id && !lactatingCows) {
                    setLactatingCows(String(match.default_lactating_cows || 0))
                  }
                }}
              >
                <option value="">— Select Farmer —</option>
                {visibleFarmers.map(f => (
                  <option key={f.id} value={f.id}>
                    {f.full_name}{!f.is_active ? ' (Inactive)' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {scope === 'weekly' ? (
            <div>
              <label style={labelStyle}>
                Reporting Week <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  required
                  className="form-input form-input-sm"
                  value={weekStart}
                  onChange={e => setWeekStart(e.target.value)}
                />
                {weekMeta && (
                  <span style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                    {formatWeekRange(weekMeta.week_start, weekMeta.week_end, weekMeta.week_number)} ·{' '}
                    {formatMonthYear(weekMeta.year, weekMeta.month)}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={labelStyle}>Month</label>
                <select
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={month}
                  onChange={e => setMonth(e.target.value)}
                >
                  {MONTH_OPTIONS.map(m => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={labelStyle}>Year</label>
                <input
                  type="number"
                  min={2020}
                  max={2100}
                  required
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={year}
                  onChange={e => setYear(e.target.value)}
                />
              </div>
            </div>
          )}

          {/* Production & Revenue */}
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.85rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--navy)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.6rem' }}>
              Production &amp; Revenue
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.7rem' }}>
              <div>
                <label style={labelStyle}>No. of Lactating Cows</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={lactatingCows}
                  onChange={e => setLactatingCows(e.target.value)}
                  placeholder="0"
                />
              </div>
              <div>
                <label style={labelStyle}>
                  Volume Delivered (L) <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={milkVolumeLiters}
                  onChange={e => setMilkVolumeLiters(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div>
                <label style={labelStyle}>
                  Price / L (₱) <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={pricePerLiter}
                  onChange={e => setPricePerLiter(e.target.value)}
                  placeholder="0.00"
                />
              </div>
            </div>
          </div>

          {/* Costs */}
          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.85rem' }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--navy)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.6rem' }}>
              Production Costs (₱)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '0.65rem' }}>
              <div>
                <label style={labelStyle}>Feeds / Forage</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={costFeedsForage}
                  onChange={e => setCostFeedsForage(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div>
                <label style={labelStyle}>Biologics</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={costBiologics}
                  onChange={e => setCostBiologics(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div>
                <label style={labelStyle}>Labor</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={costLabor}
                  onChange={e => setCostLabor(e.target.value)}
                  placeholder="0.00"
                />
              </div>
              <div>
                <label style={labelStyle}>Other Costs</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  className="form-input form-input-sm"
                  style={{ width: '100%' }}
                  value={costOther}
                  onChange={e => setCostOther(e.target.value)}
                  placeholder="0.00"
                />
              </div>
            </div>
          </div>

          {/* Live Calculated Summary */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '0.65rem',
              background: 'var(--navy)',
              borderRadius: 10,
              padding: '0.8rem 0.95rem',
              color: 'white',
              borderTop: '3px solid var(--gold)',
            }}
          >
            <div>
              <div style={{ fontSize: '0.68rem', color: '#cbd5e1', textTransform: 'uppercase', fontWeight: 600 }}>
                Gross Income (Vol × Price)
              </div>
              <div style={{ fontSize: '1.08rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
                {formatSignedPhp(live.gross_income)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.68rem', color: '#cbd5e1', textTransform: 'uppercase', fontWeight: 600 }}>
                Total Costs (Sum)
              </div>
              <div style={{ fontSize: '1.08rem', fontWeight: 800, color: '#fbbf24', fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>
                {formatSignedPhp(live.total_costs)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.68rem', color: '#cbd5e1', textTransform: 'uppercase', fontWeight: 600 }}>
                Net Income (Gross − Costs)
              </div>
              <div
                style={{
                  fontSize: '1.08rem',
                  fontWeight: 800,
                  fontVariantNumeric: 'tabular-nums',
                  marginTop: 2,
                  color: live.net_income >= 0 ? '#4ade80' : '#f87171',
                }}
              >
                {formatSignedPhp(live.net_income)}
              </div>
            </div>
          </div>

          <div>
            <label style={labelStyle}>Remarks (optional)</label>
            <textarea
              rows={2}
              maxLength={1000}
              className="form-input form-input-sm"
              style={{ width: '100%', resize: 'vertical' }}
              value={remarks}
              onChange={e => setRemarks(e.target.value)}
              placeholder="Optional delivery or cost notes…"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', paddingTop: '0.25rem' }}>
            <div>
              {initial.id && onDeleted && (
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="btn btn-outline"
                  style={{ color: '#dc2626', borderColor: '#fecaca', fontSize: '0.78rem' }}
                >
                  <Trash2 size={14} />
                  {initial.entryScope === 'monthly_override' ? 'Clear Override' : 'Delete Entry'}
                </button>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button type="button" onClick={onClose} className="btn btn-outline" style={{ fontSize: '0.8rem' }}>
                Cancel
              </button>
              <button type="submit" disabled={saving} className="btn btn-gold" style={{ fontSize: '0.8rem' }}>
                <Save size={14} />
                {saving ? 'Saving…' : 'Save Entry'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
