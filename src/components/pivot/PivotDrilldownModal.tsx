'use client'

import { useEffect, useMemo, useState } from 'react'
import { Download, Search, X } from 'lucide-react'
import {
  formatPivotValue,
  matrixToCsv,
  type PivotFieldDef,
  type PivotRecord,
} from '@/lib/pivot-engine'

export function PivotDrilldownModal({
  title,
  subtitle,
  rows,
  fields,
  onClose,
}: {
  title: string
  subtitle: string
  rows: PivotRecord[]
  fields: PivotFieldDef[]
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const pageSize = 50

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter(r =>
      fields.some(f => {
        const v = r[f.id]
        return v !== null && v !== undefined && String(v).toLowerCase().includes(q)
      }),
    )
  }, [rows, fields, query])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages - 1)
  const visible = filtered.slice(safePage * pageSize, (safePage + 1) * pageSize)

  function downloadCsv() {
    const header = fields.map(f => f.label)
    const body = filtered.map(r =>
      fields.map(f => {
        const v = r[f.id]
        return v === null || v === undefined ? '' : typeof v === 'boolean' ? String(v) : v
      }),
    )
    const csv = matrixToCsv([header, ...body])
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `pivot_details_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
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
      onClick={onClose}
    >
      <div
        className="card"
        style={{
          width: 'min(1200px, 100%)',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={e => e.stopPropagation()}
      >
        <div
          style={{
            padding: '1rem 1.25rem',
            background: 'var(--navy)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>{title}</h2>
            <p style={{ fontSize: '0.76rem', color: '#cbd5e1', marginTop: 2 }}>{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drill-down details"
            style={{
              background: 'rgba(255,255,255,0.12)',
              color: 'white',
              border: 'none',
              borderRadius: 8,
              width: 32,
              height: 32,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            padding: '0.75rem 1.25rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: '1 1 260px', maxWidth: 420 }}>
            <div className="dash-search" style={{ width: '100%', background: '#fff' }}>
              <Search size={14} color="#64748b" />
              <input
                type="text"
                value={query}
                onChange={e => {
                  setQuery(e.target.value)
                  setPage(0)
                }}
                placeholder="Search rows in this cell…"
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.78rem', color: '#475569' }}>
            <span>
              <strong>{filtered.length.toLocaleString('en-PH')}</strong> matching record{filtered.length === 1 ? '' : 's'}
            </span>
            <button type="button" className="btn btn-outline" style={{ padding: '0.35rem 0.7rem', fontSize: '0.76rem' }} onClick={downloadCsv}>
              <Download size={13} />
              Export CSV
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflow: 'auto' }}>
          <table className="data-table" style={{ fontSize: '0.76rem' }}>
            <thead>
              <tr>
                {fields.map(f => (
                  <th key={f.id} style={{ whiteSpace: 'nowrap', textAlign: f.type === 'number' ? 'right' : 'left' }}>
                    {f.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={fields.length} style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                    No records match your search.
                  </td>
                </tr>
              ) : (
                visible.map((row, idx) => (
                  <tr key={safePage * pageSize + idx}>
                    {fields.map(f => {
                      const v = row[f.id]
                      const text =
                        f.type === 'number'
                          ? formatPivotValue(v === null || v === undefined || v === '' ? null : Number(v), f.format || 'number', 'dash')
                          : v === null || v === undefined || String(v).trim() === ''
                            ? '—'
                            : String(v)
                      return (
                        <td
                          key={f.id}
                          style={{
                            textAlign: f.type === 'number' ? 'right' : 'left',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {text}
                        </td>
                      )
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div
            style={{
              padding: '0.6rem 1.25rem',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.76rem',
              color: '#475569',
              background: '#f8fafc',
            }}
          >
            <span>
              Page {safePage + 1} of {totalPages}
            </span>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                className="btn btn-outline"
                disabled={safePage === 0}
                style={{ padding: '0.25rem 0.6rem', fontSize: '0.74rem' }}
                onClick={() => setPage(p => Math.max(0, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="btn btn-outline"
                disabled={safePage >= totalPages - 1}
                style={{ padding: '0.25rem 0.6rem', fontSize: '0.74rem' }}
                onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
