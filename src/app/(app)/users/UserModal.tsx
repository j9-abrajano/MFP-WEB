'use client'

import { useMemo, useState } from 'react'
import { PCC_CENTERS } from '@/lib/types'
import type { CoopOption } from '@/lib/coop-income'
import { X } from 'lucide-react'

type ManagedUser = {
  id: string
  email: string
  full_name: string
  role: string
  center?: string | null
  cooperative_id?: string | null
}

export function UserModal({
  user,
  cooperatives,
  onClose,
  onSuccess,
}: {
  user?: ManagedUser | null
  cooperatives: CoopOption[]
  onClose: () => void
  onSuccess: () => void
}) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [coopSearch, setCoopSearch] = useState('')
  const [form, setForm] = useState({
    email: user?.email || '',
    password: '',
    full_name: user?.full_name || '',
    role: user?.role || 'viewer',
    center: user?.center || '',
    cooperative_id: user?.cooperative_id || '',
  })

  const filteredCoops = useMemo(() => {
    const q = coopSearch.trim().toLowerCase()
    if (!q) return cooperatives
    return cooperatives.filter(c => {
      const hay = `${c.name} ${c.short_name || ''} ${c.region || ''}`.toLowerCase()
      return hay.includes(q) || c.id === form.cooperative_id
    })
  }, [cooperatives, coopSearch, form.cooperative_id])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    if ((form.role === 'cooperative' || form.role === 'farmer') && !form.cooperative_id) {
      setError('Please select a Cooperative for this account.')
      setLoading(false)
      return
    }

    const isEdit = !!user
    const res = await fetch(isEdit ? `/api/users/${user.id}` : '/api/users', {
      method: isEdit ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })

    const data = (await res.json()) as { error?: string }
    if (!res.ok) {
      setError(data.error || 'Something went wrong')
      setLoading(false)
    } else {
      onSuccess()
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(15, 23, 42, 0.6)', backdropFilter: 'blur(4px)' }}>
      <div style={{ background: 'white', padding: '1.5rem', borderRadius: '0.75rem', width: '100%', maxWidth: 440, boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#1e293b' }}>{user ? 'Edit User' : 'Add New User'}</h2>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
            <X size={20} />
          </button>
        </div>

        {error && <div style={{ background: '#fef2f2', color: '#ef4444', padding: '0.75rem', borderRadius: '0.375rem', fontSize: '0.8rem', marginBottom: '1rem', border: '1px solid #fecaca' }}>{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.25rem' }}>Email Address {user && '(Cannot change)'}</label>
            <input type="email" required disabled={!!user} autoComplete="off" className="form-input" style={{ width: '100%' }} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} />
          </div>

          {!user && (
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.25rem' }}>Password</label>
              <input type="password" required minLength={6} autoComplete="new-password" className="form-input" style={{ width: '100%' }} value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.25rem' }}>Full Name</label>
            <input type="text" required className="form-input" style={{ width: '100%' }} value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.25rem' }}>Role</label>
            <select
              className="form-input"
              style={{ width: '100%' }}
              value={form.role}
              onChange={e => setForm({ ...form, role: e.target.value })}
            >
              <option value="viewer">Viewer (Read-only)</option>
              <option value="encoder">Encoder (Write access to center)</option>
              <option value="cooperative">Cooperative (Manage farmers &amp; coop dashboard)</option>
              <option value="farmer">Farmer (Weekly MFP income input)</option>
              <option value="super_admin">Super Admin (Full access)</option>
            </select>
          </div>

          {(form.role === 'encoder' || form.role === 'viewer') && (
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569', marginBottom: '0.25rem' }}>Assigned Center</label>
              <select className="form-input" style={{ width: '100%' }} value={form.center} onChange={e => setForm({ ...form, center: e.target.value })}>
                <option value="">— Select Center —</option>
                {PCC_CENTERS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          )}

          {(form.role === 'cooperative' || form.role === 'farmer') && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#475569' }}>
                Assigned Cooperative <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="text"
                className="form-input form-input-sm"
                placeholder="Search cooperative name or region…"
                value={coopSearch}
                onChange={e => setCoopSearch(e.target.value)}
              />
              <select
                required
                className="form-input"
                style={{ width: '100%' }}
                value={form.cooperative_id}
                onChange={e => setForm({ ...form, cooperative_id: e.target.value })}
              >
                <option value="">— Select Cooperative —</option>
                {filteredCoops.map(c => {
                  const hasShortInName =
                    Boolean(c.short_name) &&
                    c.name.toLowerCase().includes(c.short_name!.trim().toLowerCase())
                  const label = `${c.name}${c.short_name && !hasShortInName ? ` (${c.short_name})` : ''}${c.region ? ` — ${c.region}` : ''}`
                  return (
                    <option key={c.id} value={c.id}>
                      {label}
                    </option>
                  )
                })}
              </select>
              <p style={{ fontSize: '0.72rem', color: '#64748b' }}>
                {form.role === 'farmer'
                  ? 'This farmer will only have access to their personal weekly MFP income portal.'
                  : 'This cooperative can manage its farmers and view its dedicated income dashboard.'}
              </p>
            </div>
          )}

          <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem' }}>
            <button type="button" onClick={onClose} className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }}>Cancel</button>
            <button type="submit" disabled={loading} className="btn btn-gold" style={{ flex: 1, justifyContent: 'center' }}>
              {loading ? 'Saving...' : 'Save User'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
