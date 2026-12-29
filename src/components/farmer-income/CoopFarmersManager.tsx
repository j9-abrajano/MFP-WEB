'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit2,
  KeyRound,
  Search,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react'
import { getCoopRegions, type CoopOption } from '@/lib/coop-income'
import type { FarmerProfile } from '@/lib/farmer-income'

type ModalMode =
  | { kind: 'create' }
  | { kind: 'edit'; farmer: FarmerProfile }
  | { kind: 'password'; farmer: FarmerProfile }
  | { kind: 'activate'; farmer: FarmerProfile }

export function CoopFarmersManager({
  cooperative,
  initialFarmers,
  loadError,
  missingMigration,
}: {
  cooperative: CoopOption | null
  initialFarmers: FarmerProfile[]
  loadError: string | null
  missingMigration: boolean
}) {
  const [farmers, setFarmers] = useState<FarmerProfile[]>(initialFarmers)
  const [search, setSearch] = useState('')
  const [modal, setModal] = useState<ModalMode | null>(null)
  const [fullName, setFullName] = useState('')
  const [defaultCows, setDefaultCows] = useState('0')
  const [createLogin, setCreateLogin] = useState(true)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return farmers
    return farmers.filter(f => `${f.full_name} ${f.email || ''}`.toLowerCase().includes(q))
  }, [farmers, search])

  const counts = useMemo(() => {
    const active = farmers.filter(f => f.is_active).length
    const withLogin = farmers.filter(f => f.user_id).length
    return { total: farmers.length, active, withLogin, managed: farmers.length - withLogin }
  }, [farmers])

  function openCreate() {
    setError('')
    setFullName('')
    setDefaultCows('0')
    setCreateLogin(true)
    setEmail('')
    setPassword('')
    setModal({ kind: 'create' })
  }

  function openEdit(farmer: FarmerProfile) {
    setError('')
    setFullName(farmer.full_name)
    setDefaultCows(String(farmer.default_lactating_cows ?? 0))
    setModal({ kind: 'edit', farmer })
  }

  function openPassword(farmer: FarmerProfile) {
    setError('')
    setPassword('')
    setModal({ kind: 'password', farmer })
  }

  function openActivate(farmer: FarmerProfile) {
    setError('')
    setEmail(farmer.email || '')
    setPassword('')
    setModal({ kind: 'activate', farmer })
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!modal) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (modal.kind === 'create') {
        const res = await fetch('/api/coop-farmers', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: fullName,
            default_lactating_cows: defaultCows === '' ? 0 : defaultCows,
            create_login: createLogin,
            email: createLogin ? email : undefined,
            password: createLogin ? password : undefined,
          }),
        })
        const data = (await res.json()) as { farmer?: FarmerProfile; error?: string }
        if (!res.ok || !data.farmer) {
          setError(data.error || 'Failed to add farmer.')
          return
        }
        setFarmers(prev => [...prev, data.farmer!].sort((a, b) => a.full_name.localeCompare(b.full_name)))
        setNotice(
          createLogin
            ? `Created farmer login for ${data.farmer.full_name} (${data.farmer.email}).`
            : `Added coop-managed farmer ${data.farmer.full_name}.`,
        )
        setModal(null)
        return
      }

      const body =
        modal.kind === 'edit'
          ? { full_name: fullName, default_lactating_cows: defaultCows === '' ? 0 : defaultCows }
          : modal.kind === 'password'
          ? { new_password: password }
          : { activate_login: true, email, password }

      const res = await fetch(`/api/coop-farmers/${modal.farmer.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await res.json()) as { farmer?: FarmerProfile; error?: string }
      if (!res.ok || !data.farmer) {
        setError(data.error || 'Failed to update farmer.')
        return
      }
      setFarmers(prev =>
        prev
          .map(f => (f.id === data.farmer!.id ? data.farmer! : f))
          .sort((a, b) => a.full_name.localeCompare(b.full_name)),
      )
      setNotice(
        modal.kind === 'password'
          ? `Password updated for ${modal.farmer.full_name}.`
          : modal.kind === 'activate'
          ? `Login activated for ${data.farmer.full_name} (${data.farmer.email}).`
          : `Updated ${data.farmer.full_name}.`,
      )
      setModal(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(farmer: FarmerProfile) {
    setNotice('')
    const res = await fetch(`/api/coop-farmers/${farmer.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: !farmer.is_active }),
    })
    const data = (await res.json()) as { farmer?: FarmerProfile; error?: string }
    if (!res.ok || !data.farmer) {
      window.alert(data.error || 'Failed to update farmer status.')
      return
    }
    setFarmers(prev => prev.map(f => (f.id === data.farmer!.id ? data.farmer! : f)))
    setNotice(`${data.farmer.full_name} marked as ${data.farmer.is_active ? 'active' : 'inactive'}.`)
  }

  const regions = getCoopRegions(cooperative)

  return (
    <div style={{ padding: '1.25rem 1.5rem 2.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <h1 className="page-title">Manage Farmers</h1>
            <span className="badge" style={{ background: '#fef3c7', color: '#92400e', fontSize: '0.7rem', fontWeight: 700 }}>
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
            Create farmer login accounts so each farmer can submit their weekly MFP income, or add coop-managed farmers without a login yet.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Link href="/coop-income" className="btn btn-outline" style={{ fontSize: '0.8rem' }}>
            <ArrowLeft size={14} /> Coop Dashboard
          </Link>
          <button type="button" onClick={openCreate} className="btn btn-gold" style={{ fontSize: '0.8rem', fontWeight: 700 }}>
            <UserPlus size={15} /> Add Farmer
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

      {notice && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: '#dcfce7',
            border: '1px solid #86efac',
            color: '#15803d',
            borderRadius: 8,
            padding: '0.65rem 0.9rem',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          <CheckCircle2 size={15} />
          <span>{notice}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
        <div className="card" style={{ padding: '0.85rem 1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Total Registered</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--navy)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{counts.total}</div>
        </div>
        <div className="card" style={{ padding: '0.85rem 1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Active Farmers</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#15803d', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{counts.active}</div>
        </div>
        <div className="card" style={{ padding: '0.85rem 1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>With Login Account</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#4f46e5', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{counts.withLogin}</div>
        </div>
        <div className="card" style={{ padding: '0.85rem 1rem' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b' }}>Coop-Managed (No Login)</div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#b45309', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{counts.managed}</div>
        </div>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: 'var(--navy)', fontSize: '0.9rem' }}>
            <Users size={16} /> Registered Farmers ({filtered.length})
          </div>
          <div className="dash-search" style={{ minWidth: 220, background: '#f8fafc', padding: '0.25rem 0.6rem' }}>
            <Search size={14} color="#64748b" />
            <input
              type="text"
              placeholder="Search farmer name or email…"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', minWidth: 720, fontSize: '0.8rem' }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Name of Farmer</th>
                <th style={{ textAlign: 'left' }}>Email / Account</th>
                <th>Default Cows</th>
                <th>Account Type</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>
                    No farmers registered yet. Click <strong>Add Farmer</strong> to get started.
                  </td>
                </tr>
              ) : (
                filtered.map(f => (
                  <tr key={f.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ textAlign: 'left', fontWeight: 700, color: 'var(--navy)', padding: '0.6rem 0.8rem' }}>{f.full_name}</td>
                    <td style={{ textAlign: 'left', color: '#475569', padding: '0.6rem 0.8rem' }}>{f.email || '—'}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', padding: '0.6rem 0.8rem' }}>{f.default_lactating_cows}</td>
                    <td style={{ textAlign: 'center', padding: '0.6rem 0.7rem' }}>
                      <span
                        className="badge"
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: f.user_id ? '#ede9fe' : '#fef3c7',
                          color: f.user_id ? '#6d28d9' : '#92400e',
                        }}
                      >
                        {f.user_id ? 'Login Enabled' : 'Coop-Managed'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.6rem 0.7rem' }}>
                      <span
                        className="badge"
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          background: f.is_active ? '#dcfce7' : '#f1f5f9',
                          color: f.is_active ? '#15803d' : '#64748b',
                        }}
                      >
                        {f.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center', padding: '0.55rem 0.6rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'center', gap: 5, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '0.24rem 0.5rem', fontSize: '0.72rem' }}
                          onClick={() => openEdit(f)}
                        >
                          <Edit2 size={12} /> Edit
                        </button>
                        {f.user_id ? (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.24rem 0.5rem', fontSize: '0.72rem' }}
                            onClick={() => openPassword(f)}
                          >
                            <KeyRound size={12} /> Reset Password
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '0.24rem 0.5rem', fontSize: '0.72rem', color: '#4f46e5', borderColor: '#c7d2fe' }}
                            onClick={() => openActivate(f)}
                          >
                            <KeyRound size={12} /> Enable Login
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{
                            padding: '0.24rem 0.5rem',
                            fontSize: '0.72rem',
                            color: f.is_active ? '#dc2626' : '#15803d',
                            borderColor: f.is_active ? '#fecaca' : '#bbf7d0',
                          }}
                          onClick={() => void toggleActive(f)}
                        >
                          {f.is_active ? <UserX size={12} /> : <UserCheck size={12} />}
                          {f.is_active ? 'Deactivate' : 'Reactivate'}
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

      {/* Modal */}
      {modal && (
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
          <div className="card" style={{ width: '100%', maxWidth: 440, padding: '1.25rem 1.4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.9rem' }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy)' }}>
                {modal.kind === 'create'
                  ? 'Add Farmer'
                  : modal.kind === 'edit'
                  ? 'Edit Farmer'
                  : modal.kind === 'password'
                  ? 'Reset Farmer Password'
                  : 'Enable Farmer Login'}
              </h2>
              <button type="button" onClick={() => setModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}>
                <X size={19} />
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
                  padding: '0.55rem 0.8rem',
                  fontSize: '0.78rem',
                  marginBottom: '0.8rem',
                }}
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {(modal.kind === 'create' || modal.kind === 'edit') && (
                <>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      className="form-input form-input-sm"
                      style={{ width: '100%' }}
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      placeholder="e.g., Juan Dela Cruz"
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                      Default No. of Lactating Cows
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      className="form-input form-input-sm"
                      style={{ width: '100%' }}
                      value={defaultCows}
                      onChange={e => setDefaultCows(e.target.value)}
                    />
                  </div>
                </>
              )}

              {modal.kind === 'create' && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', fontWeight: 600, color: 'var(--navy)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={createLogin}
                    onChange={e => {
                      const next = e.target.checked
                      setCreateLogin(next)
                      if (!next) {
                        setEmail('')
                        setPassword('')
                      }
                    }}
                  />
                  Create login account for this farmer (uncheck for coop-managed only)
                </label>
              )}

              {((modal.kind === 'create' && createLogin) || modal.kind === 'activate') && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                    Login Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="off"
                    className="form-input form-input-sm"
                    style={{ width: '100%' }}
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="farmer@example.com"
                  />
                </div>
              )}

              {((modal.kind === 'create' && createLogin) || modal.kind === 'password' || modal.kind === 'activate') && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: 3 }}>
                    {modal.kind === 'password' ? 'New Password (min. 6 chars) *' : 'Password (min. 6 chars) *'}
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
              )}

              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
                <button type="button" onClick={() => setModal(null)} className="btn btn-outline" style={{ flex: 1, justifyContent: 'center' }}>
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="btn btn-gold" style={{ flex: 1, justifyContent: 'center', fontWeight: 700 }}>
                  {saving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
