'use client'

import {
  ALL_COL_KEY,
  formatPivotValue,
  TOTAL_KEY,
  type PivotConfig,
  type PivotFieldDef,
  type PivotResult,
} from '@/lib/pivot-engine'

export type InCellVisualMode = 'plain' | 'bars' | 'heatmap'

function heatmapBackground(ratio: number): { bg: string; fg: string } {
  const r = Math.max(0, Math.min(1, ratio))
  if (r <= 0.001) return { bg: 'transparent', fg: '#1e293b' }
  // Smooth DA-PCC navy-tint to deep-navy ramp with crisp contrast
  const stops = [
    { t: 0.0, rgb: [241, 245, 249] },
    { t: 0.35, rgb: [199, 219, 254] },
    { t: 0.7, rgb: [99, 149, 237] },
    { t: 1.0, rgb: [22, 45, 85] },
  ]
  let low = stops[0]
  let high = stops[stops.length - 1]
  for (let i = 0; i < stops.length - 1; i++) {
    if (r >= stops[i].t && r <= stops[i + 1].t) {
      low = stops[i]
      high = stops[i + 1]
      break
    }
  }
  const f = high.t === low.t ? 0 : (r - low.t) / (high.t - low.t)
  const red = Math.round(low.rgb[0] + (high.rgb[0] - low.rgb[0]) * f)
  const green = Math.round(low.rgb[1] + (high.rgb[1] - low.rgb[1]) * f)
  const blue = Math.round(low.rgb[2] + (high.rgb[2] - low.rgb[2]) * f)
  return {
    bg: `rgb(${red}, ${green}, ${blue})`,
    fg: r >= 0.68 ? '#ffffff' : '#0f172a',
  }
}

export function PivotTableGrid({
  result,
  config,
  fields,
  visualMode,
  onCellClick,
}: {
  result: PivotResult
  config: PivotConfig
  fields: PivotFieldDef[]
  visualMode: InCellVisualMode
  onCellClick: (args: {
    rowKey: string
    colKey: string
    rowLabel: string
    colLabel: string
    valueLabel: string
    formattedValue: string
  }) => void
}) {
  const fieldsById = new Map(fields.map(f => [f.id, f]))
  const rowLabels =
    config.rows.length > 0
      ? config.rows.map(r => fieldsById.get(r)?.label || r)
      : ['Scope']
  const multiVal = result.valueMeta.length > 1
  const showRowTotalsCol = config.showRowGrandTotal && result.hasCols

  if (result.filteredRowCount === 0) {
    return (
      <div
        className="card"
        style={{
          padding: '2.5rem 1.5rem',
          textAlign: 'center',
          color: '#64748b',
          fontSize: '0.9rem',
        }}
      >
        No rows match the current dataset or filters. Clear a filter or select a different data source.
      </div>
    )
  }

  return (
    <div
      className="card"
      style={{
        overflow: 'hidden',
        border: '1px solid #cbd5e1',
      }}
    >
      <div style={{ overflow: 'auto', maxHeight: '64vh' }}>
        <table
          style={{
            width: '100%',
            borderCollapse: 'separate',
            borderSpacing: 0,
            fontSize: '0.8rem',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <thead>
            {/* Top header row */}
            <tr>
              {rowLabels.map((lbl, idx) => (
                <th
                  key={`rh-${idx}`}
                  rowSpan={result.hasCols && multiVal ? 2 : 1}
                  style={{
                    position: 'sticky',
                    top: 0,
                    left: idx === 0 ? 0 : undefined,
                    zIndex: idx === 0 ? 25 : 20,
                    background: 'var(--navy)',
                    color: '#fff',
                    padding: '0.55rem 0.7rem',
                    textAlign: 'left',
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    borderRight:
                      idx === rowLabels.length - 1
                        ? '2px solid rgba(245, 166, 35, 0.75)'
                        : '1px solid rgba(255,255,255,0.16)',
                    borderBottom: '1px solid rgba(255,255,255,0.2)',
                  }}
                >
                  {lbl}
                </th>
              ))}

              {result.hasCols ? (
                result.colEntries.map(col => (
                  <th
                    key={`ch-${col.key}`}
                    colSpan={result.valueMeta.length}
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 18,
                      background: 'var(--navy-700)',
                      color: '#fff',
                      padding: '0.5rem 0.65rem',
                      textAlign: 'center',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      borderRight: '1px solid rgba(255,255,255,0.18)',
                      borderBottom: '1px solid rgba(255,255,255,0.2)',
                    }}
                  >
                    {col.label}
                  </th>
                ))
              ) : (
                result.valueMeta.map(vm => (
                  <th
                    key={`vh-${vm.id}`}
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 18,
                      background: 'var(--navy-700)',
                      color: '#fff',
                      padding: '0.55rem 0.7rem',
                      textAlign: 'right',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                      borderRight: '1px solid rgba(255,255,255,0.18)',
                      borderBottom: '1px solid rgba(255,255,255,0.2)',
                    }}
                  >
                    {vm.label}
                  </th>
                ))
              )}

              {showRowTotalsCol && (
                <th
                  colSpan={result.valueMeta.length}
                  rowSpan={multiVal ? 1 : 1}
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 19,
                    background: '#0f172a',
                    color: 'var(--gold-light)',
                    padding: '0.5rem 0.7rem',
                    textAlign: 'center',
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    borderLeft: '2px solid rgba(245, 166, 35, 0.75)',
                    borderBottom: '1px solid rgba(255,255,255,0.2)',
                  }}
                >
                  Grand Total
                </th>
              )}
            </tr>

            {/* Second header row when columns AND multiple value metrics are shown */}
            {result.hasCols && multiVal && (
              <tr>
                {result.colEntries.flatMap(col =>
                  result.valueMeta.map(vm => (
                    <th
                      key={`sub-${col.key}-${vm.id}`}
                      style={{
                        position: 'sticky',
                        top: 34,
                        zIndex: 17,
                        background: '#1e3a6e',
                        color: '#e2e8f0',
                        padding: '0.35rem 0.55rem',
                        textAlign: 'right',
                        fontWeight: 600,
                        fontSize: '0.7rem',
                        whiteSpace: 'nowrap',
                        borderRight: '1px solid rgba(255,255,255,0.14)',
                        borderBottom: '1px solid rgba(255,255,255,0.22)',
                      }}
                    >
                      {vm.label}
                    </th>
                  )),
                )}
                {showRowTotalsCol &&
                  result.valueMeta.map((vm, idx) => (
                    <th
                      key={`sub-gt-${vm.id}`}
                      style={{
                        position: 'sticky',
                        top: 34,
                        zIndex: 17,
                        background: '#1e293b',
                        color: '#fde68a',
                        padding: '0.35rem 0.55rem',
                        textAlign: 'right',
                        fontWeight: 700,
                        fontSize: '0.7rem',
                        whiteSpace: 'nowrap',
                        borderLeft: idx === 0 ? '2px solid rgba(245, 166, 35, 0.75)' : undefined,
                        borderRight: '1px solid rgba(255,255,255,0.14)',
                        borderBottom: '1px solid rgba(255,255,255,0.22)',
                      }}
                    >
                      {vm.label}
                    </th>
                  ))}
              </tr>
            )}
          </thead>

          <tbody>
            {result.rowEntries.map((row, rowIdx) => {
              const isSub = row.isSubtotal
              const stripeBg = isSub ? '#fef9c3' : rowIdx % 2 === 1 ? '#f8fafc' : '#ffffff'
              const fullRowLabel = isSub
                ? `${row.path.filter(Boolean).join(' / ')} (Subtotal)`
                : config.rows.length > 0
                  ? row.path.join(' / ')
                  : row.label

              return (
                <tr key={row.key}>
                  {rowLabels.map((_, dimIdx) => {
                    const text =
                      config.rows.length === 0
                        ? row.label
                        : isSub && dimIdx === row.level
                          ? `${row.path[dimIdx]} Total`
                          : row.path[dimIdx] || ''
                    return (
                      <td
                        key={`rl-${row.key}-${dimIdx}`}
                        style={{
                          position: dimIdx === 0 ? 'sticky' : undefined,
                          left: dimIdx === 0 ? 0 : undefined,
                          zIndex: dimIdx === 0 ? 5 : undefined,
                          background: stripeBg,
                          color: isSub ? '#713f12' : '#0f172a',
                          fontWeight: isSub || dimIdx === 0 ? 700 : 500,
                          padding: '0.45rem 0.7rem',
                          textAlign: 'left',
                          whiteSpace: 'nowrap',
                          borderBottom: isSub ? '1.5px solid #eab308' : '1px solid #e2e8f0',
                          borderRight:
                            dimIdx === rowLabels.length - 1
                              ? '2px solid #cbd5e1'
                              : '1px solid #e2e8f0',
                        }}
                      >
                        {text}
                      </td>
                    )
                  })}

                  {/* Body cells */}
                  {result.colEntries.flatMap(col =>
                    result.valueMeta.map(vm => {
                      const cell = row.cells[col.key]?.[vm.id]
                      const display = cell?.display ?? null
                      const formatted = formatPivotValue(display, vm.format, config.emptyDisplay)
                      const maxVal = result.maxStats.cellMax[vm.id] || 0
                      const ratio =
                        !isSub && display !== null && maxVal > 0
                          ? Math.min(1, Math.abs(display) / maxVal)
                          : 0
                      const heat =
                        !isSub && visualMode === 'heatmap' && display !== null
                          ? heatmapBackground(ratio)
                          : null

                      return (
                        <td
                          key={`c-${row.key}-${col.key}-${vm.id}`}
                          onClick={() => {
                            if ((cell?.rowCount ?? 0) === 0) return
                            onCellClick({
                              rowKey: row.key,
                              colKey: col.key,
                              rowLabel: fullRowLabel,
                              colLabel: result.hasCols ? col.label : 'All Columns',
                              valueLabel: vm.label,
                              formattedValue: formatted,
                            })
                          }}
                          title={
                            cell && cell.rowCount > 0
                              ? `${fullRowLabel} · ${col.label}\n${vm.label}: ${formatted}\n${cell.rowCount} source record(s) — click to inspect`
                              : 'No records'
                          }
                          style={{
                            position: 'relative',
                            padding: '0.45rem 0.65rem',
                            textAlign: 'right',
                            whiteSpace: 'nowrap',
                            background: heat ? heat.bg : stripeBg,
                            color: heat
                              ? heat.fg
                              : isSub
                                ? '#713f12'
                                : display === null
                                  ? '#94a3b8'
                                  : '#1e293b',
                            fontWeight: isSub ? 700 : 500,
                            cursor: (cell?.rowCount ?? 0) > 0 ? 'pointer' : 'default',
                            borderBottom: isSub ? '1.5px solid #eab308' : '1px solid #e2e8f0',
                            borderRight: '1px solid #e2e8f0',
                            minWidth: 88,
                            overflow: 'hidden',
                          }}
                        >
                          {/* In-cell Excel Data Bar */}
                          {!isSub && visualMode === 'bars' && ratio > 0 && (
                            <span
                              aria-hidden="true"
                              style={{
                                position: 'absolute',
                                top: 3,
                                bottom: 3,
                                left: 3,
                                width: `calc(${(ratio * 100).toFixed(1)}% - 6px)`,
                                background:
                                  'linear-gradient(90deg, rgba(245, 166, 35, 0.28), rgba(22, 45, 85, 0.22))',
                                borderRight: '2px solid rgba(22, 45, 85, 0.45)',
                                borderRadius: 3,
                                pointerEvents: 'none',
                              }}
                            />
                          )}
                          <span style={{ position: 'relative', zIndex: 1 }}>{formatted}</span>
                        </td>
                      )
                    }),
                  )}

                  {/* Row Grand Total cell(s) */}
                  {showRowTotalsCol &&
                    result.valueMeta.map((vm, idx) => {
                      const cell = row.rowTotals[vm.id]
                      const formatted = formatPivotValue(cell?.display ?? null, vm.format, config.emptyDisplay)
                      return (
                        <td
                          key={`rt-${row.key}-${vm.id}`}
                          onClick={() => {
                            if ((cell?.rowCount ?? 0) === 0) return
                            onCellClick({
                              rowKey: row.key,
                              colKey: TOTAL_KEY,
                              rowLabel: fullRowLabel,
                              colLabel: 'Grand Total',
                              valueLabel: vm.label,
                              formattedValue: formatted,
                            })
                          }}
                          title="Click to view all records in this row"
                          style={{
                            padding: '0.45rem 0.7rem',
                            textAlign: 'right',
                            whiteSpace: 'nowrap',
                            background: isSub ? '#fde68a' : '#f1f5f9',
                            color: '#0f172a',
                            fontWeight: 800,
                            cursor: (cell?.rowCount ?? 0) > 0 ? 'pointer' : 'default',
                            borderLeft: idx === 0 ? '2px solid #cbd5e1' : undefined,
                            borderRight: '1px solid #e2e8f0',
                            borderBottom: isSub ? '1.5px solid #eab308' : '1px solid #cbd5e1',
                          }}
                        >
                          {formatted}
                        </td>
                      )
                    })}
                </tr>
              )
            })}

            {/* Column Grand Total Footer */}
            {config.showColGrandTotal && result.rowEntries.length > 0 && (
              <tr>
                {rowLabels.map((_, idx) => (
                  <td
                    key={`gt-l-${idx}`}
                    style={{
                      position: idx === 0 ? 'sticky' : undefined,
                      bottom: 0,
                      left: idx === 0 ? 0 : undefined,
                      zIndex: idx === 0 ? 15 : 10,
                      background: 'var(--navy)',
                      color: 'var(--gold-light)',
                      fontWeight: 800,
                      padding: '0.55rem 0.7rem',
                      textAlign: 'left',
                      whiteSpace: 'nowrap',
                      borderTop: '2px solid var(--gold)',
                      borderRight:
                        idx === rowLabels.length - 1
                          ? '2px solid rgba(245, 166, 35, 0.75)'
                          : '1px solid rgba(255,255,255,0.12)',
                    }}
                  >
                    {idx === 0 ? 'Grand Total' : ''}
                  </td>
                ))}

                {result.colEntries.flatMap(col =>
                  result.valueMeta.map(vm => {
                    const cell = result.colTotals[col.key]?.[vm.id]
                    const formatted = formatPivotValue(cell?.display ?? null, vm.format, config.emptyDisplay)
                    return (
                      <td
                        key={`ct-${col.key}-${vm.id}`}
                        onClick={() => {
                          if ((cell?.rowCount ?? 0) === 0) return
                          onCellClick({
                            rowKey: TOTAL_KEY,
                            colKey: result.hasCols ? col.key : ALL_COL_KEY,
                            rowLabel: 'Grand Total',
                            colLabel: result.hasCols ? col.label : 'All Columns',
                            valueLabel: vm.label,
                            formattedValue: formatted,
                          })
                        }}
                        title="Click to inspect all records in this column"
                        style={{
                          position: 'sticky',
                          bottom: 0,
                          zIndex: 10,
                          background: 'var(--navy-800)',
                          color: '#fff',
                          fontWeight: 800,
                          padding: '0.55rem 0.65rem',
                          textAlign: 'right',
                          whiteSpace: 'nowrap',
                          cursor: (cell?.rowCount ?? 0) > 0 ? 'pointer' : 'default',
                          borderTop: '2px solid var(--gold)',
                          borderRight: '1px solid rgba(255,255,255,0.15)',
                        }}
                      >
                        {formatted}
                      </td>
                    )
                  }),
                )}

                {showRowTotalsCol &&
                  result.valueMeta.map((vm, idx) => {
                    const cell = result.grandTotals[vm.id]
                    const formatted = formatPivotValue(cell?.display ?? null, vm.format, config.emptyDisplay)
                    return (
                      <td
                        key={`ggt-${vm.id}`}
                        onClick={() => {
                          if ((cell?.rowCount ?? 0) === 0) return
                          onCellClick({
                            rowKey: TOTAL_KEY,
                            colKey: TOTAL_KEY,
                            rowLabel: 'Grand Total',
                            colLabel: 'All Columns',
                            valueLabel: vm.label,
                            formattedValue: formatted,
                          })
                        }}
                        title="Click to inspect all filtered source records"
                        style={{
                          position: 'sticky',
                          bottom: 0,
                          zIndex: 11,
                          background: '#0f172a',
                          color: 'var(--gold-light)',
                          fontWeight: 800,
                          padding: '0.55rem 0.7rem',
                          textAlign: 'right',
                          whiteSpace: 'nowrap',
                          cursor: (cell?.rowCount ?? 0) > 0 ? 'pointer' : 'default',
                          borderTop: '2px solid var(--gold)',
                          borderLeft: idx === 0 ? '2px solid rgba(245, 166, 35, 0.75)' : undefined,
                          borderRight: '1px solid rgba(255,255,255,0.12)',
                        }}
                      >
                        {formatted}
                      </td>
                    )
                  })}
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Subtle footer hint */}
      <div
        style={{
          padding: '0.45rem 0.85rem',
          background: '#f8fafc',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '0.5rem',
          fontSize: '0.72rem',
          color: '#64748b',
        }}
      >
        <span>
          {result.rowEntries.filter(r => !r.isSubtotal).length} row group(s) × {result.colEntries.length} column(s) · {result.valueMeta.length} value metric(s)
        </span>
        <span>Tip: Click any numeric cell to drill down into the exact source records.</span>
      </div>
    </div>
  )
}
