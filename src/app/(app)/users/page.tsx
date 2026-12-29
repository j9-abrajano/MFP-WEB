'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Edit2, Trash2, Building2 } from 'lucide-react'
import { UserModal } from './UserModal'
import { CooperativeModal } from '@/components/cooperatives/CooperativeModal'
import { createClient } from '@/lib/supabase/client'
import type { CoopOption } from '@/lib/coop-income'

type ProfileRow = {
  id: string
  email: string
  full_name: string
  role: string
  center?: string | null
  cooperative_id?: string | null
  created_at?: string
}

export default function UsersPage() {
  const [users, setUsers] = useState<ProfileRow[]>([])
  const [cooperatives, setCooperatives] = useState<CoopOption[]>([])
  const [loading, setLoading] = useState(true)
  const [modalUser, setModalUser] = useState<ProfileRow | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isCoopModalOpen, setIsCoopModalOpen] = useState(false)
  const [coopNotice, setCoopNotice] = useState('')
  const supabase = useMemo(() => createClient(), [])

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    const [profilesRes, coopsRes] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('cooperatives').select('id,name,short_name,region,is_active').order('name', { ascending: true }),
    ])
    setUsers((profilesRes.data || []) as ProfileRow[])
    setCooperatives((coopsRes.data || []) as CoopOption[])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchUsers()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [fetchUsers])

  const coopById = useMemo(
    () => new Map(cooperatives.map(c => [c.id, c])),
    [cooperatives],
  )

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Are you sure you want to permanently delete user: ${name}?`)) return

    const res = await fetch(`/api/users/${id}`, { method: 'DELETE' })
    if (res.ok) {
      void fetchUsers()
    } else {
      const { error } = (await res.json()) as { error?: string }
      alert('Failed to delete: ' + error)
    }
  }

  function roleBadgeStyle(role: string): React.CSSProperties {
    if (role === 'super_admin') return { background: '#fef2f2', color: '#ef4444' }
    if (role === 'encoder') return { background: '#eff6ff', color: '#3b82f6' }
    if (role === 'cooperative') return { background: '#dcfce7', color: '#15803d' }
    if (role === 'farmer') return { background: '#ede9fe', color: '#6d28d9' }
    return { background: '#f1f5f9', color: '#64748b' }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">User Management</h1>
          <p className="page-subtitle">Manage system access, roles, center assignments, and cooperative accounts</p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-outline"
            style={{ borderColor: 'var(--navy)', color: 'var(--navy)', fontWeight: 700 }}
            onClick={() => { setCoopNotice(''); setIsCoopModalOpen(true) }}
          >
            <Building2 size={15} /> Add Cooperative
          </button>
          <button className="btn btn-gold" onClick={() => { setModalUser(null); setIsModalOpen(true) }}>
            <Plus size={16} /> Add New User
          </button>
        </div>
      </div>

      {coopNotice && (
        <div
          style={{
            marginBottom: '0.85rem',
            padding: '0.6rem 0.9rem',
            borderRadius: 8,
            background: '#dcfce7',
            border: '1px solid #86efac',
            color: '#15803d',
            fontSize: '0.82rem',
            fontWeight: 600,
          }}
        >
          {coopNotice}
        </div>
      )}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table className="data-table" style={{ width: '100%' }}>
          <thead>
            <tr>
              <th style={{ background: '#f8fafc', padding: '0.75rem 1rem', textAlign: 'left', fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>FULL NAME</th>
              <th style={{ background: '#f8fafc', padding: '0.75rem 1rem', textAlign: 'left', fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>EMAIL</th>
              <th style={{ background: '#f8fafc', padding: '0.75rem 1rem', textAlign: 'left', fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>ROLE</th>
              <th style={{ background: '#f8fafc', padding: '0.75rem 1rem', textAlign: 'left', fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>CENTER / COOPERATIVE</th>
              <th style={{ background: '#f8fafc', padding: '0.75rem 1rem', textAlign: 'right', fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>Loading users...</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>No users found</td></tr>
            ) : (
              users.map(u => {
                const coop = u.cooperative_id ? coopById.get(u.cooperative_id) : null
                return (
                  <tr key={u.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '1rem', fontSize: '0.875rem', fontWeight: 500, color: '#1e293b' }}>{u.full_name}</td>
                    <td style={{ padding: '1rem', fontSize: '0.875rem', color: '#475569' }}>{u.email}</td>
                    <td style={{ padding: '1rem' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          padding: '0.2rem 0.6rem',
                          borderRadius: 9999,
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          ...roleBadgeStyle(u.role),
                        }}
                      >
                        {u.role.replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                    <td style={{ padding: '1rem', fontSize: '0.875rem', color: '#475569', fontWeight: 600, textAlign: 'left' }}>
                      {u.role === 'cooperative' || u.role === 'farmer' ? (
                        coop ? (
                          <span>{coop.short_name || coop.name}</span>
                        ) : (
                          <span style={{ color: '#dc2626', fontWeight: 500, fontSize: '0.78rem' }}>Unassigned</span>
                        )
                      ) : u.center ? (
                        u.center
                      ) : (
                        <span style={{ color: '#cbd5e1', fontWeight: 400 }}>N/A</span>
                      )}
                    </td>
                    <td style={{ padding: '1rem', textAlign: 'right' }}>
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        <button onClick={() => { setModalUser(u); setIsModalOpen(true) }} className="btn btn-outline" style={{ padding: '0.35rem', color: '#3b82f6', borderColor: '#bfdbfe' }}>
                          <Edit2 size={14} />
                        </button>
                        <button onClick={() => handleDelete(u.id, u.full_name)} className="btn btn-outline" style={{ padding: '0.35rem', color: '#ef4444', borderColor: '#fecaca' }}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <UserModal
          user={modalUser}
          cooperatives={cooperatives}
          onClose={() => setIsModalOpen(false)}
          onSuccess={() => { setIsModalOpen(false); void fetchUsers() }}
        />
      )}

      {isCoopModalOpen && (
        <CooperativeModal
          onClose={() => setIsCoopModalOpen(false)}
          onSaved={(saved, loginCreated, warning) => {
            setIsCoopModalOpen(false)
            setCoopNotice(
              warning
                ? warning
                : loginCreated
                ? `Added cooperative "${saved.name}" and created its portal login account.`
                : `Added cooperative "${saved.name}".`,
            )
            void fetchUsers()
          }}
        />
      )}
    </div>
  )
}
