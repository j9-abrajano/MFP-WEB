'use client'

import { useState } from 'react'
import { Building2, Save, X } from 'lucide-react'
import { getCoopRegions, type CoopOption } from '@/lib/coop-income'

const ALL_REGIONS = [
  'CAR', 'I', 'II', 'III', 'IV-A', 'IV-B', 'V',
  'NCR', 'VI', 'VII', 'NIR', 'VIII', 'IX', 'X',
  'XI', 'XII', 'CARAGA', 'BARMM',
] as const

export function CooperativeModal({
  cooperative,
  onClose,
  onSaved,
}: {
  cooperative?: CoopOption | null
  onClose: () => void
  onSaved: (saved: CoopOption, loginCreated: boolean, warning?: string) => void
}) {
  const isEdit = Boolean(cooperative)
  const [name, setName] = useState(cooperative?.name || '')
  const [shortName, setShortName] = useState(cooperative?.short_name || '')
  const [selectedRegions, setSelectedRegions] = useState<string[]>(() => {
    if (!cooperative) return []
    return getCoopRegions(cooperative).filter(r => r !== 'Unassigned')
  })
  const [isActive, setIsActive] = useState(cooperative?.is_active !== false)
  const [createLogin, setCreateLogin] = useState(false)
  const [contactName, setContactName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function toggleRegion(reg: string) {
    setSelectedRegions(prev =>
      prev.includes(reg) ? prev.filter(r => r !== reg) : [...prev, reg],
    )
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) {
      setError('Cooperative / Enterprise name is required.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const url = isEdit ? `/api/cooperatives/${cooperative!.id}` : '/api/cooperatives'
      const payload = isEdit
        ? {
            name: name.trim(),
            short_name: shortName.trim(),
            regions: selectedRegions,
            is_active: isActive,
          }
        : {
            name: name.trim(),
            short_name: shortName.trim(),
            regions: selectedRegions,
            create_login: createLogin,
            contact_name: contactName.trim() || name.trim(),
            email: createLogin ? email.trim() : undefined,
            password: createLogin ? password : undefined,
          }

      const res = await fetch(url, {
        method: isEdit ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = (await res.json()) as {
        cooperative?: CoopOption
        loginCreated?: boolean
        error?: string
      }

      // 207 means cooperative saved, but optional login failed
      if (res.status === 207 && data.cooperative) {
        onSaved(data.cooperative, false, data.error)
        return
      }

      if (!res.ok || !data.cooperative) {
        setError(data.error || 'Failed to save cooperative.')
        return
      }

      onSaved(data.cooperative, Boolean(data.loginCreated))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.')
    } finally {
      setSaving(false)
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
        zIndex: 120,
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
          maxWidth: 520,
          maxHeight: '92vh',
          overflowY: 'auto',
          padding: '1.25rem 1.4rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.95rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                background: 'var(--navy)',
                color: 'var(--gold)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Building2 size={17} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy)' }}>
                {isEdit ? 'Edit Cooperative' : 'Add Cooperative / Enterprise'}
              </h2>
              <p style={{ fontSize: '0.72rem', color: '#64748b' }}>
                {isEdit
                  ? 'Update cooperative details and assigned region(s).'
                  : 'Register a new dairy cooperative or enterprise in the system.'}
              </p>
            </div>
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

        {error && (
          <div
            role="alert"
            style={{
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#b91c1c',
              borderRadius: 8,
              padding: '0.6rem 0.85rem',
              fontSize: '0.78rem',
              marginBottom: '0.85rem',
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div>
            <label style={labelStyle}>
              Cooperative / Enterprise Name <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              type="text"
              required
              maxLength={200}
              className="form-input form-input-sm"
              style={{ width: '100%' }}
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g., Licaong Agriculture Cooperative"
            />
          </div>

          <div>
            <label style={labelStyle}>Short Name / Acronym (optional)</label>
            <input
              type="text"
              maxLength={80}
              className="form-input form-input-sm"
              style={{ width: '100%' }}
              value={shortName}
              onChange={e => setShortName(e.target.value)}
              placeholder="e.g., LAC"
            />
          </div>

          <div>
            <label style={labelStyle}>Region(s) (optional — auto-enriches from SDO participation too)</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {ALL_REGIONS.map(reg => {
                const active = selectedRegions.includes(reg)
                return (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => toggleRegion(reg)}
                    style={{
                      padding: '0.24rem 0.58rem',
                      borderRadius: 999,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      border: active ? '1px solid var(--navy)' : '1px solid #cbd5e1',
                      background: active ? 'var(--navy)' : '#f8fafc',
                      color: active ? 'var(--gold-light)' : '#475569',
                    }}
                  >
                    {reg}
                  </button>
                )
              })}
            </div>
          </div>

          {isEdit && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', fontWeight: 600, color: 'var(--navy)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isActive}
                onChange={e => setIsActive(e.target.checked)}
              />
              Active cooperative (included in dropdowns &amp; reporting compliance)
            </label>
          )}

          {!isEdit && (
            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.8rem 0.9rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={createLogin}
                  onChange={e => setCreateLogin(e.target.checked)}
                />
                Also create a Cooperative Portal login account
              </label>

              {createLogin && (
                <>
                  <div>
                    <label style={labelStyle}>Account Full Name (optional)</label>
                    <input
                      type="text"
                      className="form-input form-input-sm"
                      style={{ width: '100%' }}
                      value={contactName}
                      onChange={e => setContactName(e.target.value)}
                      placeholder={name || 'Defaults to cooperative name'}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                    <div>
                      <label style={labelStyle}>
                        Login Email <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        type="email"
                        required
                        autoComplete="off"
                        className="form-input form-input-sm"
                        style={{ width: '100%' }}
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="coop@example.com"
                      />
                    </div>
                    <div>
                      <label style={labelStyle}>
                        Password (min. 6) <span style={{ color: '#dc2626' }}>*</span>
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        autoComplete="new-password"
                        className="form-input form-input-sm"
                        style={{ width: '100%' }}
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        placeholder="••••••••"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.25rem' }}>
            <button type="button" onClick={onClose} className="btn btn-outline" style={{ fontSize: '0.8rem' }}>
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-gold" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
              <Save size={14} />
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Cooperative'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
