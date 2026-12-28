'use client'

import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Filter,
  Search,
  X,
} from 'lucide-react'
import {
  getDistinctColumnValues,
  isFilterActive,
  type ColumnFilterValue,
  type TableColumnDef,
  type TableRecord,
  type TableViewConfig,
} from '@/lib/table-generator-engine'

function kindTag(kind: TableColumnDef['kind']): string {
  if (kind === 'number') return '#'
  if (kind === 'date') return 'Date'
  if (kind === 'boolean') return 'Y/N'
  return 'Aa'
}

export function TableColumnPanel({
  columns,
  records,
  config,
  defaultColumns,
  onChange,
}: {
  columns: TableColumnDef[]
  records: TableRecord[]
  config: TableViewConfig
  defaultColumns: string[]
  onChange: (next: TableViewConfig) => void
}) {
  const [search, setSearch] = useState('')
  const [openFilterColId, setOpenFilterColId] = useState<string | null>(null)
  const [filterSearch, setFilterSearch] = useState('')

  const colById = useMemo(() => new Map(columns.map(c => [c.id, c])), [columns])

  const groupedColumns = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = q
      ? columns.filter(
          c =>
            c.label.toLowerCase().includes(q) ||
            c.group.toLowerCase().includes(q) ||
            c.id.toLowerCase().includes(q),
        )
      : columns
    const map = new Map<string, TableColumnDef[]>()
    for (const c of filtered) {
      const list = map.get(c.group) || []
      list.push(c)
      map.set(c.group, list)
    }
    return Array.from(map.entries())
  }, [columns, search])

  const openFilterDef = openFilterColId ? colById.get(openFilterColId) || null : null

  const distinctForOpenFilter = useMemo(() => {
    if (!openFilterDef || openFilterDef.kind === 'number' || openFilterDef.kind === 'date') {
      return []
    }
    return getDistinctColumnValues(records, openFilterDef.id, openFilterDef.format)
  }, [records, openFilterDef])

  function toggleColumn(colId: string) {
    const exists = config.columns.includes(colId)
    onChange({
      ...config,
      columns: exists
        ? config.columns.filter(id => id !== colId)
        : [...config.columns, colId],
    })
  }

  function moveColumn(index: number, delta: -1 | 1) {
    const list = [...config.columns]
    const target = index + delta
    if (target < 0 || target >= list.length) return
    ;[list[index], list[target]] = [list[target], list[index]]
    onChange({ ...config, columns: list })
  }

  function selectAllColumns() {
    onChange({ ...config, columns: columns.map(c => c.id) })
  }

  function clearColumns() {
    onChange({ ...config, columns: [] })
  }

  function resetDefaultColumns() {
    onChange({ ...config, columns: [...defaultColumns] })
  }

  function clearColumnFilter(colId: string) {
    const next = { ...config.filters }
    delete next[colId]
    onChange({ ...config, filters: next })
  }

  function setColumnFilter(colId: string, value: ColumnFilterValue | null) {
    const next = { ...config.filters }
    if (!value) delete next[colId]
    else next[colId] = value
    onChange({ ...config, filters: next })
  }

  function toggleFilterOption(col: TableColumnDef, option: string) {
    const allVals = getDistinctColumnValues(records, col.id, col.format)
    const current = config.filters[col.id]
    const baseSet =
      current && current.kind === 'values'
        ? new Set(current.selected)
        : new Set(allVals)
    if (baseSet.has(option)) baseSet.delete(option)
    else baseSet.add(option)

    const arr = Array.from(baseSet)
    if (arr.length === allVals.length) {
      clearColumnFilter(col.id)
    } else {
      setColumnFilter(col.id, { kind: 'values', selected: arr })
    }
  }

  const visibleFilterOptions = openFilterDef
    ? distinctForOpenFilter.filter(v => v.toLowerCase().includes(filterSearch.trim().toLowerCase()))
    : []

  return (
    <aside
      className="card no-print"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        padding: '0.9rem',
        border: '1px solid #cbd5e1',
        maxHeight: 'calc(100vh - 100px)',
        position: 'sticky',
        top: 12,
        overflowY: 'auto',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div>
          <h2 style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--navy)', margin: 0 }}>
            Columns &amp; Filters
          </h2>
          <p style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 2 }}>
            Check columns to show, reorder below, or click the filter icon.
          </p>
        </div>
        <span
          className="badge"
          style={{
            background: '#e0e7ff',
            color: '#3730a3',
            fontSize: '0.68rem',
            fontWeight: 700,
            flexShrink: 0,
          }}
        >
          {config.columns.length}/{columns.length}
        </span>
      </div>

      {/* Selected Column Order */}
      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <span style={{ fontSize: '0.66rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#475569' }}>
            Selected Order ({config.columns.length})
          </span>
          <div style={{ display: 'inline-flex', gap: 6, fontSize: '0.68rem' }}>
            <button type="button" onClick={selectAllColumns} style={{ border: 'none', background: 'transparent', color: '#1d4ed8', fontWeight: 600, cursor: 'pointer' }}>All</button>
            <button type="button" onClick={resetDefaultColumns} style={{ border: 'none', background: 'transparent', color: '#475569', fontWeight: 600, cursor: 'pointer' }}>Default</button>
            <button type="button" onClick={clearColumns} style={{ border: 'none', background: 'transparent', color: '#dc2626', fontWeight: 600, cursor: 'pointer' }}>Clear</button>
          </div>
        </div>
        {config.columns.length === 0 ? (
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', padding: '0.3rem 0.2rem' }}>
            Select at least one column below.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, maxHeight: 155, overflowY: 'auto' }}>
            {config.columns.map((cid, idx) => (
              <div
                key={cid}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  background: '#fff',
                  border: '1px solid #cbd5e1',
                  borderRadius: 6,
                  padding: '0.2rem 0.4rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  color: 'var(--navy)',
                }}
              >
                <span style={{ color: '#94a3b8', fontSize: '0.65rem', minWidth: 14 }}>{idx + 1}.</span>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {colById.get(cid)?.label || cid}
                </span>
                <button
                  type="button"
                  onClick={() => moveColumn(idx, -1)}
                  disabled={idx === 0}
                  aria-label="Move column left"
                  style={{ border: 'none', background: 'transparent', cursor: idx === 0 ? 'default' : 'pointer', opacity: idx === 0 ? 0.28 : 1, padding: 1 }}
                >
                  <ArrowUp size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => moveColumn(idx, 1)}
                  disabled={idx === config.columns.length - 1}
                  aria-label="Move column right"
                  style={{ border: 'none', background: 'transparent', cursor: idx === config.columns.length - 1 ? 'default' : 'pointer', opacity: idx === config.columns.length - 1 ? 0.28 : 1, padding: 1 }}
                >
                  <ArrowDown size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => toggleColumn(cid)}
                  aria-label={`Hide ${colById.get(cid)?.label || cid}`}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', padding: 1 }}
                >
                  <X size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Column search */}
      <div className="dash-search" style={{ minWidth: 0, background: '#fff' }}>
        <Search size={13} color="#64748b" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search columns…"
          style={{ fontSize: '0.76rem' }}
        />
      </div>

      {/* All Columns Checklist + Inline Filter Editors */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
        {groupedColumns.length === 0 ? (
          <div style={{ fontSize: '0.74rem', color: '#94a3b8', textAlign: 'center', padding: '0.75rem' }}>
            No matching columns
          </div>
        ) : (
          groupedColumns.map(([group, list]) => (
            <div key={group}>
              <div
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: '#64748b',
                  padding: '0.15rem 0.25rem 0.25rem',
                }}
              >
                {group}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {list.map(col => {
                  const checked = config.columns.includes(col.id)
                  const filter = config.filters[col.id]
                  const filterOn = isFilterActive(filter)
                  const isOpen = openFilterColId === col.id

                  return (
                    <div
                      key={col.id}
                      style={{
                        borderRadius: 7,
                        border: isOpen ? '1px solid var(--navy)' : filterOn ? '1px solid #f59e0b' : '1px solid transparent',
                        background: isOpen ? '#f8fafc' : filterOn ? '#fffbeb' : checked ? '#f1f5f9' : 'transparent',
                        padding: '0.26rem 0.35rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleColumn(col.id)}
                          aria-label={`Include ${col.label}`}
                          style={{ cursor: 'pointer', flexShrink: 0 }}
                        />
                        <span
                          onClick={() => toggleColumn(col.id)}
                          style={{
                            flex: 1,
                            fontSize: '0.74rem',
                            fontWeight: checked ? 700 : 500,
                            color: checked ? 'var(--navy)' : '#334155',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            cursor: 'pointer',
                          }}
                          title={col.label}
                        >
                          {col.label}
                        </span>
                        <span
                          style={{
                            fontSize: '0.6rem',
                            fontWeight: 700,
                            color: '#64748b',
                            background: '#fff',
                            border: '1px solid #e2e8f0',
                            borderRadius: 4,
                            padding: '0.05rem 0.28rem',
                            flexShrink: 0,
                          }}
                        >
                          {kindTag(col.kind)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenFilterColId(isOpen ? null : col.id)
                            setFilterSearch('')
                          }}
                          title={filterOn ? `Edit active filter on ${col.label}` : `Filter by ${col.label}`}
                          aria-label={`Filter ${col.label}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 22,
                            height: 22,
                            borderRadius: 5,
                            border: filterOn ? '1px solid #d97706' : isOpen ? '1px solid var(--navy)' : '1px solid #cbd5e1',
                            background: filterOn ? '#fef3c7' : isOpen ? 'var(--navy)' : '#fff',
                            color: filterOn ? '#b45309' : isOpen ? '#fff' : '#64748b',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <Filter size={11} />
                        </button>
                      </div>

                      {/* Inline filter editor */}
                      {isOpen && (
                        <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 5 }}>
                          {col.kind === 'number' ? (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                              <div>
                                <label style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 600 }}>Min</label>
                                <input
                                  type="number"
                                  className="form-input form-input-sm"
                                  placeholder="Any"
                                  value={filter && filter.kind === 'number' && filter.min !== null && filter.min !== undefined ? String(filter.min) : ''}
                                  onChange={e => {
                                    const raw = e.target.value.trim()
                                    const minVal = raw === '' ? null : Number(raw)
                                    const prevMax = filter && filter.kind === 'number' ? filter.max ?? null : null
                                    if (minVal === null && prevMax === null) {
                                      clearColumnFilter(col.id)
                                    } else {
                                      setColumnFilter(col.id, { kind: 'number', min: minVal, max: prevMax })
                                    }
                                  }}
                                />
                              </div>
                              <div>
                                <label style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 600 }}>Max</label>
                                <input
                                  type="number"
                                  className="form-input form-input-sm"
                                  placeholder="Any"
                                  value={filter && filter.kind === 'number' && filter.max !== null && filter.max !== undefined ? String(filter.max) : ''}
                                  onChange={e => {
                                    const raw = e.target.value.trim()
                                    const maxVal = raw === '' ? null : Number(raw)
                                    const prevMin = filter && filter.kind === 'number' ? filter.min ?? null : null
                                    if (prevMin === null && maxVal === null) {
                                      clearColumnFilter(col.id)
                                    } else {
                                      setColumnFilter(col.id, { kind: 'number', min: prevMin, max: maxVal })
                                    }
                                  }}
                                />
                              </div>
                            </div>
                          ) : col.kind === 'date' ? (
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                              <div>
                                <label style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 600 }}>From</label>
                                <input
                                  type="date"
                                  className="form-input form-input-sm"
                                  value={filter && filter.kind === 'date' ? filter.from || '' : ''}
                                  onChange={e => {
                                    const fromVal = e.target.value
                                    const prevTo = filter && filter.kind === 'date' ? filter.to || '' : ''
                                    if (!fromVal && !prevTo) clearColumnFilter(col.id)
                                    else setColumnFilter(col.id, { kind: 'date', from: fromVal, to: prevTo })
                                  }}
                                />
                              </div>
                              <div>
                                <label style={{ fontSize: '0.66rem', color: '#64748b', fontWeight: 600 }}>To</label>
                                <input
                                  type="date"
                                  className="form-input form-input-sm"
                                  value={filter && filter.kind === 'date' ? filter.to || '' : ''}
                                  onChange={e => {
                                    const toVal = e.target.value
                                    const prevFrom = filter && filter.kind === 'date' ? filter.from || '' : ''
                                    if (!prevFrom && !toVal) clearColumnFilter(col.id)
                                    else setColumnFilter(col.id, { kind: 'date', from: prevFrom, to: toVal })
                                  }}
                                />
                              </div>
                            </div>
                          ) : (
                            <>
                              <input
                                type="text"
                                className="form-input form-input-sm"
                                placeholder="Search values…"
                                value={filterSearch}
                                onChange={e => setFilterSearch(e.target.value)}
                              />
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem' }}>
                                <div style={{ display: 'flex', gap: 8 }}>
                                  <button
                                    type="button"
                                    onClick={() => clearColumnFilter(col.id)}
                                    style={{ border: 'none', background: 'transparent', color: '#2563eb', fontWeight: 600, cursor: 'pointer' }}
                                  >
                                    Select all
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setColumnFilter(col.id, { kind: 'values', selected: [] })}
                                    style={{ border: 'none', background: 'transparent', color: '#dc2626', fontWeight: 600, cursor: 'pointer' }}
                                  >
                                    Clear
                                  </button>
                                </div>
                                <span style={{ color: '#64748b' }}>{distinctForOpenFilter.length} vals</span>
                              </div>
                              <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                                {visibleFilterOptions.slice(0, 200).map(opt => {
                                  const isChecked =
                                    !filter || filter.kind !== 'values'
                                      ? true
                                      : filter.selected.includes(opt)
                                  return (
                                    <label
                                      key={opt}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 6,
                                        fontSize: '0.72rem',
                                        color: '#334155',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => toggleFilterOption(col, opt)}
                                      />
                                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {opt}
                                      </span>
                                    </label>
                                  )
                                })}
                                {visibleFilterOptions.length > 200 && (
                                  <div style={{ fontSize: '0.68rem', color: '#64748b', padding: '0.25rem' }}>
                                    Showing first 200 of {visibleFilterOptions.length} values — refine search above.
                                  </div>
                                )}
                              </div>
                            </>
                          )}

                          {filterOn && (
                            <button
                              type="button"
                              onClick={() => clearColumnFilter(col.id)}
                              style={{ alignSelf: 'flex-end', border: 'none', background: 'transparent', color: '#dc2626', fontSize: '0.68rem', fontWeight: 700, cursor: 'pointer' }}
                            >
                              Clear filter
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  )
}
