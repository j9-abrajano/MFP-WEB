'use client'

import { useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Columns3,
  Filter,
  GripVertical,
  Rows3,
  Search,
  Sigma,
  X,
} from 'lucide-react'
import {
  getDistinctDimensionValues,
  PIVOT_AGG_LABELS,
  type PivotAgg,
  type PivotConfig,
  type PivotFieldDef,
  type PivotRecord,
} from '@/lib/pivot-engine'

type DropZone = 'filters' | 'cols' | 'rows' | 'values'

export function PivotFieldPanel({
  fields,
  records,
  config,
  onChange,
}: {
  fields: PivotFieldDef[]
  records: PivotRecord[]
  config: PivotConfig
  onChange: (next: PivotConfig) => void
}) {
  const [search, setSearch] = useState('')
  const [dragOverZone, setDragOverZone] = useState<DropZone | null>(null)
  const [openFilterField, setOpenFilterField] = useState<string | null>(null)
  const [filterSearch, setFilterSearch] = useState('')

  const fieldsById = useMemo(() => new Map(fields.map(f => [f.id, f])), [fields])

  const groupedFields = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = q
      ? fields.filter(
          f =>
            f.label.toLowerCase().includes(q) ||
            f.group.toLowerCase().includes(q) ||
            f.id.toLowerCase().includes(q),
        )
      : fields
    const map = new Map<string, PivotFieldDef[]>()
    for (const f of filtered) {
      const list = map.get(f.group) || []
      list.push(f)
      map.set(f.group, list)
    }
    return Array.from(map.entries())
  }, [fields, search])

  const filterFieldIds = useMemo(() => Object.keys(config.filters), [config.filters])

  const distinctOptions = useMemo(() => {
    if (!openFilterField) return []
    return getDistinctDimensionValues(records, openFilterField)
  }, [records, openFilterField])

  function addFieldToZone(fieldId: string, zone: DropZone) {
    const def = fieldsById.get(fieldId)
    if (!def) return

    if (zone === 'rows') {
      if (config.rows.includes(fieldId)) return
      onChange({ ...config, rows: [...config.rows, fieldId] })
      return
    }
    if (zone === 'cols') {
      if (config.cols.includes(fieldId)) return
      onChange({ ...config, cols: [...config.cols, fieldId] })
      return
    }
    if (zone === 'filters') {
      if (fieldId in config.filters) {
        setOpenFilterField(fieldId)
        return
      }
      const allVals = getDistinctDimensionValues(records, fieldId)
      onChange({ ...config, filters: { ...config.filters, [fieldId]: allVals } })
      setOpenFilterField(fieldId)
      setFilterSearch('')
      return
    }
    // values: allow placing the same field multiple times with distinct ids
    const defaultAgg: PivotAgg = def.defaultAgg || (def.type === 'number' ? 'sum' : 'count_distinct')
    const existingIds = new Set(config.values.map(v => v.id))
    let counter = config.values.length + 1
    while (existingIds.has(`${fieldId}_${counter}`)) counter += 1
    const newId = `${fieldId}_${counter}`
    onChange({
      ...config,
      values: [...config.values, { id: newId, field: fieldId, agg: defaultAgg }],
    })
  }

  function removeDimension(zone: 'rows' | 'cols', fieldId: string) {
    onChange({ ...config, [zone]: config[zone].filter(id => id !== fieldId) })
  }

  function moveDimension(zone: 'rows' | 'cols', index: number, delta: -1 | 1) {
    const list = [...config[zone]]
    const target = index + delta
    if (target < 0 || target >= list.length) return
    ;[list[index], list[target]] = [list[target], list[index]]
    onChange({ ...config, [zone]: list })
  }

  function removeFilter(fieldId: string) {
    const next = { ...config.filters }
    delete next[fieldId]
    if (openFilterField === fieldId) setOpenFilterField(null)
    onChange({ ...config, filters: next })
  }

  function toggleFilterValue(fieldId: string, val: string) {
    const current = config.filters[fieldId] || []
    const set = new Set(current)
    if (set.has(val)) set.delete(val)
    else set.add(val)
    onChange({ ...config, filters: { ...config.filters, [fieldId]: Array.from(set) } })
  }

  function setAllFilterValues(fieldId: string, values: string[]) {
    onChange({ ...config, filters: { ...config.filters, [fieldId]: values } })
  }

  function updateValueAgg(valueId: string, agg: PivotAgg) {
    onChange({
      ...config,
      values: config.values.map(v => (v.id === valueId ? { ...v, agg } : v)),
    })
  }

  function removeValue(valueId: string) {
    onChange({
      ...config,
      values: config.values.filter(v => v.id !== valueId),
    })
  }

  function moveValue(index: number, delta: -1 | 1) {
    const list = [...config.values]
    const target = index + delta
    if (target < 0 || target >= list.length) return
    ;[list[index], list[target]] = [list[target], list[index]]
    onChange({ ...config, values: list })
  }

  function handleDrop(e: React.DragEvent, zone: DropZone) {
    e.preventDefault()
    setDragOverZone(null)
    const fieldId = e.dataTransfer.getData('text/pivot-field')
    if (!fieldId) return
    addFieldToZone(fieldId, zone)
  }

  const zoneStyle = (zone: DropZone): React.CSSProperties => ({
    border: dragOverZone === zone ? '1.5px dashed var(--gold)' : '1px solid #cbd5e1',
    background: dragOverZone === zone ? '#fffbeb' : '#f8fafc',
    borderRadius: 10,
    padding: '0.5rem',
    minHeight: 58,
    display: 'flex',
    flexDirection: 'column',
    gap: '0.3rem',
    transition: 'all 0.12s ease',
  })

  const quickBtnStyle: React.CSSProperties = {
    fontSize: '0.62rem',
    fontWeight: 700,
    padding: '0.1rem 0.28rem',
    borderRadius: 4,
    border: '1px solid #cbd5e1',
    background: '#fff',
    color: '#334155',
    cursor: 'pointer',
    lineHeight: 1.2,
  }

  const visibleFilterOptions = openFilterField
    ? distinctOptions.filter(v => v.toLowerCase().includes(filterSearch.trim().toLowerCase()))
    : []

  return (
    <aside
      className="card"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.75rem',
        padding: '0.9rem',
        border: '1px solid #cbd5e1',
        maxHeight: 'calc(100vh - 110px)',
        position: 'sticky',
        top: 12,
        overflowY: 'auto',
      }}
    >
      <div>
        <h2 style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--navy)', margin: 0 }}>
          PivotTable Fields
        </h2>
        <p style={{ fontSize: '0.7rem', color: '#64748b', marginTop: 2 }}>
          Drag fields into areas below, or click <strong>F / C / R / V</strong>.
        </p>
      </div>

      {/* Field search */}
      <div className="dash-search" style={{ minWidth: 0, background: '#fff' }}>
        <Search size={13} color="#64748b" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search fields…"
          style={{ fontSize: '0.76rem' }}
        />
      </div>

      {/* Available fields list */}
      <div
        style={{
          maxHeight: 230,
          overflowY: 'auto',
          border: '1px solid #e2e8f0',
          borderRadius: 8,
          padding: '0.4rem',
          background: '#fff',
        }}
      >
        {groupedFields.length === 0 ? (
          <div style={{ fontSize: '0.74rem', color: '#94a3b8', padding: '0.5rem', textAlign: 'center' }}>
            No matching fields
          </div>
        ) : (
          groupedFields.map(([group, list]) => (
            <div key={group} style={{ marginBottom: '0.4rem' }}>
              <div
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                  color: '#64748b',
                  padding: '0.15rem 0.35rem',
                }}
              >
                {group}
              </div>
              {list.map(f => {
                const inRows = config.rows.includes(f.id)
                const inCols = config.cols.includes(f.id)
                const inFilters = f.id in config.filters
                const inValues = config.values.some(v => v.field === f.id)
                const active = inRows || inCols || inFilters || inValues

                return (
                  <div
                    key={f.id}
                    draggable
                    onDragStart={e => {
                      e.dataTransfer.setData('text/pivot-field', f.id)
                      e.dataTransfer.effectAllowed = 'copy'
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.26rem 0.35rem',
                      borderRadius: 6,
                      cursor: 'grab',
                      background: active ? '#f1f5f9' : 'transparent',
                      marginBottom: 1,
                    }}
                    title={`Drag "${f.label}" into Filters, Columns, Rows, or Values`}
                  >
                    <GripVertical size={12} color="#94a3b8" style={{ flexShrink: 0 }} />
                    <span
                      style={{
                        flex: 1,
                        fontSize: '0.74rem',
                        fontWeight: active ? 700 : 500,
                        color: f.type === 'number' ? '#162d55' : '#334155',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {f.type === 'number' ? 'Σ ' : ''}
                      {f.label}
                    </span>
                    <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
                      <button
                        type="button"
                        title="Add to Filters"
                        style={{
                          ...quickBtnStyle,
                          background: inFilters ? '#dbeafe' : '#fff',
                          borderColor: inFilters ? '#60a5fa' : '#cbd5e1',
                        }}
                        onClick={() => addFieldToZone(f.id, 'filters')}
                      >
                        F
                      </button>
                      <button
                        type="button"
                        title="Add to Columns"
                        style={{
                          ...quickBtnStyle,
                          background: inCols ? '#e0e7ff' : '#fff',
                          borderColor: inCols ? '#818cf8' : '#cbd5e1',
                        }}
                        onClick={() => addFieldToZone(f.id, 'cols')}
                      >
                        C
                      </button>
                      <button
                        type="button"
                        title="Add to Rows"
                        style={{
                          ...quickBtnStyle,
                          background: inRows ? '#fef3c7' : '#fff',
                          borderColor: inRows ? '#f59e0b' : '#cbd5e1',
                        }}
                        onClick={() => addFieldToZone(f.id, 'rows')}
                      >
                        R
                      </button>
                      <button
                        type="button"
                        title="Add to Values"
                        style={{
                          ...quickBtnStyle,
                          background: inValues ? '#dcfce7' : '#fff',
                          borderColor: inValues ? '#4ade80' : '#cbd5e1',
                        }}
                        onClick={() => addFieldToZone(f.id, 'values')}
                      >
                        V
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ))
        )}
      </div>

      {/* 4 Excel Drop Zones (2x2 or stacked) */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '0.6rem' }}>
        {/* FILTERS */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#334155', marginBottom: 3 }}>
            <Filter size={12} color="#2563eb" /> Filters
          </div>
          <div
            style={zoneStyle('filters')}
            onDragOver={e => {
              e.preventDefault()
              setDragOverZone('filters')
            }}
            onDragLeave={() => setDragOverZone(null)}
            onDrop={e => handleDrop(e, 'filters')}
          >
            {filterFieldIds.length === 0 ? (
              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Drop field to filter</span>
            ) : (
              filterFieldIds.map(fid => {
                const def = fieldsById.get(fid)
                const selected = config.filters[fid] || []
                const isOpen = openFilterField === fid
                const totalVals = getDistinctDimensionValues(records, fid).length
                const isFiltered = selected.length < totalVals

                return (
                  <div key={fid} style={{ background: '#fff', border: '1px solid #bfdbfe', borderRadius: 6, padding: '0.28rem 0.4rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenFilterField(isOpen ? null : fid)
                          setFilterSearch('')
                        }}
                        style={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 4,
                          border: 'none',
                          background: 'transparent',
                          cursor: 'pointer',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          color: '#1e3a8a',
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {def?.label || fid}
                          <span style={{ color: isFiltered ? '#b45309' : '#64748b', fontWeight: 500 }}>
                            {' '}({isFiltered ? `${selected.length}/${totalVals}` : 'All'})
                          </span>
                        </span>
                        <ChevronDown size={12} style={{ transform: isOpen ? 'rotate(180deg)' : undefined, flexShrink: 0 }} />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFilter(fid)}
                        aria-label={`Remove ${def?.label || fid} filter`}
                        style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b', display: 'flex' }}
                      >
                        <X size={12} />
                      </button>
                    </div>

                    {isOpen && (
                      <div style={{ marginTop: 6, borderTop: '1px solid #e2e8f0', paddingTop: 6 }}>
                        <input
                          type="text"
                          value={filterSearch}
                          onChange={e => setFilterSearch(e.target.value)}
                          placeholder="Filter values…"
                          className="form-input form-input-sm"
                          style={{ marginBottom: 4 }}
                        />
                        <div style={{ display: 'flex', gap: 6, marginBottom: 4, fontSize: '0.68rem' }}>
                          <button
                            type="button"
                            onClick={() => setAllFilterValues(fid, distinctOptions)}
                            style={{ border: 'none', background: 'transparent', color: '#2563eb', fontWeight: 600, cursor: 'pointer' }}
                          >
                            Select all
                          </button>
                          <button
                            type="button"
                            onClick={() => setAllFilterValues(fid, [])}
                            style={{ border: 'none', background: 'transparent', color: '#dc2626', fontWeight: 600, cursor: 'pointer' }}
                          >
                            Clear
                          </button>
                        </div>
                        <div style={{ maxHeight: 140, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                          {visibleFilterOptions.map(opt => (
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
                                checked={selected.includes(opt)}
                                onChange={() => toggleFilterValue(fid, opt)}
                              />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {opt}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* COLUMNS */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#334155', marginBottom: 3 }}>
            <Columns3 size={12} color="#4f46e5" /> Columns
          </div>
          <div
            style={zoneStyle('cols')}
            onDragOver={e => {
              e.preventDefault()
              setDragOverZone('cols')
            }}
            onDragLeave={() => setDragOverZone(null)}
            onDrop={e => handleDrop(e, 'cols')}
          >
            {config.cols.length === 0 ? (
              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Drop field for column headers</span>
            ) : (
              config.cols.map((cid, idx) => (
                <div
                  key={cid}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    background: '#fff',
                    border: '1px solid #c7d2fe',
                    borderRadius: 6,
                    padding: '0.25rem 0.4rem',
                    fontSize: '0.73rem',
                    fontWeight: 600,
                    color: '#312e81',
                  }}
                >
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {fieldsById.get(cid)?.label || cid}
                  </span>
                  <button type="button" onClick={() => moveDimension('cols', idx, -1)} disabled={idx === 0} style={{ border: 'none', background: 'transparent', cursor: idx === 0 ? 'default' : 'pointer', opacity: idx === 0 ? 0.3 : 1 }} aria-label="Move column up">
                    <ArrowUp size={11} />
                  </button>
                  <button type="button" onClick={() => moveDimension('cols', idx, 1)} disabled={idx === config.cols.length - 1} style={{ border: 'none', background: 'transparent', cursor: idx === config.cols.length - 1 ? 'default' : 'pointer', opacity: idx === config.cols.length - 1 ? 0.3 : 1 }} aria-label="Move column down">
                    <ArrowDown size={11} />
                  </button>
                  <button type="button" onClick={() => removeDimension('cols', cid)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }} aria-label="Remove column field">
                    <X size={12} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* ROWS */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#334155', marginBottom: 3 }}>
            <Rows3 size={12} color="#b45309" /> Rows
          </div>
          <div
            style={zoneStyle('rows')}
            onDragOver={e => {
              e.preventDefault()
              setDragOverZone('rows')
            }}
            onDragLeave={() => setDragOverZone(null)}
            onDrop={e => handleDrop(e, 'rows')}
          >
            {config.rows.length === 0 ? (
              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Drop field for row groups</span>
            ) : (
              config.rows.map((rid, idx) => (
                <div
                  key={rid}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    background: '#fff',
                    border: '1px solid #fcd34d',
                    borderRadius: 6,
                    padding: '0.25rem 0.4rem',
                    fontSize: '0.73rem',
                    fontWeight: 600,
                    color: '#78350f',
                  }}
                >
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {fieldsById.get(rid)?.label || rid}
                  </span>
                  <button type="button" onClick={() => moveDimension('rows', idx, -1)} disabled={idx === 0} style={{ border: 'none', background: 'transparent', cursor: idx === 0 ? 'default' : 'pointer', opacity: idx === 0 ? 0.3 : 1 }} aria-label="Move row up">
                    <ArrowUp size={11} />
                  </button>
                  <button type="button" onClick={() => moveDimension('rows', idx, 1)} disabled={idx === config.rows.length - 1} style={{ border: 'none', background: 'transparent', cursor: idx === config.rows.length - 1 ? 'default' : 'pointer', opacity: idx === config.rows.length - 1 ? 0.3 : 1 }} aria-label="Move row down">
                    <ArrowDown size={11} />
                  </button>
                  <button type="button" onClick={() => removeDimension('rows', rid)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }} aria-label="Remove row field">
                    <X size={12} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* VALUES */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#334155', marginBottom: 3 }}>
            <Sigma size={12} color="#15803d" /> Values
          </div>
          <div
            style={zoneStyle('values')}
            onDragOver={e => {
              e.preventDefault()
              setDragOverZone('values')
            }}
            onDragLeave={() => setDragOverZone(null)}
            onDrop={e => handleDrop(e, 'values')}
          >
            {config.values.length === 0 ? (
              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>Defaults to Count of Records</span>
            ) : (
              config.values.map((v, idx) => (
                <div
                  key={v.id}
                  style={{
                    background: '#fff',
                    border: '1px solid #86efac',
                    borderRadius: 6,
                    padding: '0.3rem 0.4rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span
                      style={{
                        flex: 1,
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: '#14532d',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {fieldsById.get(v.field)?.label || v.field}
                    </span>
                    <button type="button" onClick={() => moveValue(idx, -1)} disabled={idx === 0} style={{ border: 'none', background: 'transparent', cursor: idx === 0 ? 'default' : 'pointer', opacity: idx === 0 ? 0.3 : 1 }} aria-label="Move value up">
                      <ArrowUp size={11} />
                    </button>
                    <button type="button" onClick={() => moveValue(idx, 1)} disabled={idx === config.values.length - 1} style={{ border: 'none', background: 'transparent', cursor: idx === config.values.length - 1 ? 'default' : 'pointer', opacity: idx === config.values.length - 1 ? 0.3 : 1 }} aria-label="Move value down">
                      <ArrowDown size={11} />
                    </button>
                    <button type="button" onClick={() => removeValue(v.id)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748b' }} aria-label="Remove value metric">
                      <X size={12} />
                    </button>
                  </div>
                  <select
                    value={v.agg}
                    onChange={e => updateValueAgg(v.id, e.target.value as PivotAgg)}
                    className="form-input form-input-sm"
                    style={{ fontSize: '0.7rem', padding: '0.18rem 0.35rem' }}
                  >
                    {(Object.keys(PIVOT_AGG_LABELS) as PivotAgg[]).map(agg => (
                      <option key={agg} value={agg}>
                        {PIVOT_AGG_LABELS[agg]}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </aside>
  )
}
