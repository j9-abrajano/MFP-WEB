'use client'

import { useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  BarChart3,
  BarChartHorizontal,
  Layers,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  TrendingUp,
} from 'lucide-react'
import {
  formatPivotValue,
  type PivotConfig,
  type PivotResult,
} from '@/lib/pivot-engine'

export type PivotChartType =
  | 'bar'
  | 'stacked_bar'
  | 'horizontal_bar'
  | 'line'
  | 'area'
  | 'pie'

const SERIES_COLORS = [
  '#162d55', // navy-700
  '#f5a623', // gold
  '#0ea5e9', // sky
  '#16a34a', // green
  '#7c3aed', // violet
  '#dc2626', // red
  '#0d9488', // teal
  '#ea580c', // orange
  '#4f46e5', // indigo
  '#db2777', // pink
  '#64748b', // slate
  '#ca8a04', // amber
]

const CHART_TYPE_BUTTONS: Array<{
  id: PivotChartType
  label: string
  icon: typeof BarChart3
}> = [
  { id: 'bar', label: 'Bar', icon: BarChart3 },
  { id: 'stacked_bar', label: 'Stacked', icon: Layers },
  { id: 'horizontal_bar', label: 'Horizontal', icon: BarChartHorizontal },
  { id: 'line', label: 'Line', icon: LineChartIcon },
  { id: 'area', label: 'Area', icon: TrendingUp },
  { id: 'pie', label: 'Pie / Donut', icon: PieChartIcon },
]

function compactAxisNumber(val: number): string {
  const abs = Math.abs(val)
  if (abs >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1)}B`
  if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`
  if (abs >= 1_000) return `${(val / 1_000).toFixed(1)}K`
  return Number.isInteger(val) ? String(val) : val.toFixed(1)
}

function truncateLabel(label: string, max = 22): string {
  return label.length > max ? `${label.slice(0, max - 1)}…` : label
}

export function PivotChart({
  result,
  config,
  height = 380,
}: {
  result: PivotResult
  config: PivotConfig
  height?: number
}) {
  const [chartType, setChartType] = useState<PivotChartType>('bar')
  const [selectedValueId, setSelectedValueId] = useState<string>('')
  const [topN, setTopN] = useState<number>(15)
  const [showLegend, setShowLegend] = useState(true)

  const activeValueMeta =
    result.valueMeta.find(v => v.id === selectedValueId) || result.valueMeta[0]

  const { data, seriesKeys, pieData, hiddenCount } = useMemo(() => {
    if (!activeValueMeta) {
      return { data: [], seriesKeys: [] as string[], pieData: [], hiddenCount: 0 }
    }

    // Use leaf rows (never mix subtotal rows into charts to prevent double counting)
    const leafRows = result.rowEntries.filter(r => !r.isSubtotal)
    const limit = topN > 0 ? topN : leafRows.length
    const sliced = leafRows.slice(0, limit)
    const hidden = Math.max(0, leafRows.length - sliced.length)

    // Determine series:
    // - If cols exist: each column is a series (capped at 12 for chart clarity)
    // - If no cols exist: each value metric can be a series when viewing bar/line/area/stacked
    const useMultiValueSeries = !result.hasCols && result.valueMeta.length > 1 && chartType !== 'pie'
    const colsForSeries = result.hasCols ? result.colEntries.slice(0, 12) : []

    const keys = useMultiValueSeries
      ? result.valueMeta.map(vm => vm.label)
      : result.hasCols
        ? colsForSeries.map(c => c.label)
        : [activeValueMeta.label]

    const rows = sliced.map(row => {
      const fullLabel = config.rows.length > 0 ? row.path.filter(Boolean).join(' / ') : row.label
      const entry: Record<string, string | number> = {
        name: truncateLabel(fullLabel, chartType === 'horizontal_bar' ? 28 : 18),
        fullName: fullLabel,
      }
      if (useMultiValueSeries) {
        for (const vm of result.valueMeta) {
          const val = row.rowTotals[vm.id]?.display
          entry[vm.label] = val !== null && val !== undefined && Number.isFinite(val) ? val : 0
        }
      } else if (result.hasCols) {
        for (const col of colsForSeries) {
          const val = row.cells[col.key]?.[activeValueMeta.id]?.display
          entry[col.label] = val !== null && val !== undefined && Number.isFinite(val) ? val : 0
        }
      } else {
        const val = row.rowTotals[activeValueMeta.id]?.display
        entry[activeValueMeta.label] =
          val !== null && val !== undefined && Number.isFinite(val) ? val : 0
      }
      return entry
    })

    const pie = sliced
      .map(row => {
        const fullLabel = config.rows.length > 0 ? row.path.filter(Boolean).join(' / ') : row.label
        const val = row.rowTotals[activeValueMeta.id]?.display
        return {
          name: fullLabel,
          shortName: truncateLabel(fullLabel, 24),
          value: val !== null && val !== undefined && Number.isFinite(val) && val > 0 ? val : 0,
        }
      })
      .filter(d => d.value > 0)

    return { data: rows, seriesKeys: keys, pieData: pie, hiddenCount: hidden }
  }, [activeValueMeta, result, config.rows.length, topN, chartType])

  const formatVal = (val: unknown) => {
    if (!activeValueMeta) return String(val ?? '')
    const num = typeof val === 'number' ? val : Number(val)
    return formatPivotValue(Number.isFinite(num) ? num : null, activeValueMeta.format, 'zero')
  }

  const tooltipContentStyle = {
    background: '#ffffff',
    border: '1px solid #cbd5e1',
    borderRadius: 10,
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
    fontSize: '0.78rem',
  }

  if (!activeValueMeta || result.rowEntries.length === 0) {
    return (
      <div
        className="card"
        style={{
          padding: '2.5rem 1.5rem',
          textAlign: 'center',
          color: '#64748b',
          fontSize: '0.88rem',
        }}
      >
        No data to visualize. Adjust your filters or add fields to Rows / Values.
      </div>
    )
  }

  const computedHeight =
    chartType === 'horizontal_bar' ? Math.max(height, data.length * 30 + 90) : height

  return (
    <div className="card" style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {/* Chart toolbar */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem' }}>
          {CHART_TYPE_BUTTONS.map(btn => {
            const Icon = btn.icon
            const active = chartType === btn.id
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setChartType(btn.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  padding: '0.35rem 0.65rem',
                  borderRadius: 8,
                  border: active ? '1px solid var(--navy)' : '1px solid #e2e8f0',
                  background: active ? 'var(--navy)' : '#fff',
                  color: active ? '#fff' : '#475569',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Icon size={13} />
                {btn.label}
              </button>
            )
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', fontSize: '0.74rem' }}>
          {result.valueMeta.length > 1 && (chartType === 'pie' || result.hasCols) && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#475569', fontWeight: 600 }}>
              Metric:
              <select
                value={activeValueMeta.id}
                onChange={e => setSelectedValueId(e.target.value)}
                className="form-input form-input-sm"
                style={{ width: 'auto' }}
              >
                {result.valueMeta.map(vm => (
                  <option key={vm.id} value={vm.id}>
                    {vm.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#475569', fontWeight: 600 }}>
            Show:
            <select
              value={topN}
              onChange={e => setTopN(Number(e.target.value))}
              className="form-input form-input-sm"
              style={{ width: 'auto' }}
            >
              <option value={10}>Top 10</option>
              <option value={15}>Top 15</option>
              <option value={25}>Top 25</option>
              <option value={50}>Top 50</option>
              <option value={0}>All</option>
            </select>
          </label>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', color: '#475569', cursor: 'pointer', fontWeight: 500 }}>
            <input
              type="checkbox"
              checked={showLegend}
              onChange={e => setShowLegend(e.target.checked)}
            />
            Legend
          </label>
        </div>
      </div>

      {/* Note if truncated */}
      {(hiddenCount > 0 || (result.hasCols && result.colEntries.length > 12)) && (
        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
          {hiddenCount > 0 && `Showing first ${data.length} row groups (${hiddenCount} more hidden — increase "Show" limit to see all). `}
          {result.hasCols && result.colEntries.length > 12 && `Showing first 12 of ${result.colEntries.length} column series.`}
        </div>
      )}

      {/* Chart body */}
      <div style={{ width: '100%', height: computedHeight, minWidth: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          {chartType === 'pie' ? (
            pieData.length === 0 ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#64748b', fontSize: '0.85rem' }}>
                No positive values available for a pie chart.
              </div>
            ) : (
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="shortName"
                  cx="50%"
                  cy="50%"
                  innerRadius={Math.min(72, height * 0.18)}
                  outerRadius={Math.min(130, height * 0.34)}
                  paddingAngle={1.5}
                >
                  {pieData.map((entry, idx) => (
                    <Cell key={entry.name} fill={SERIES_COLORS[idx % SERIES_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipContentStyle}
                  formatter={(value: unknown) => [formatVal(value), activeValueMeta.label]}
                  labelFormatter={(_, payload) => String(payload?.[0]?.payload?.name ?? '')}
                />
                {showLegend && <Legend wrapperStyle={{ fontSize: '0.72rem' }} />}
              </PieChart>
            )
          ) : chartType === 'horizontal_bar' ? (
            <BarChart data={data} layout="vertical" margin={{ top: 8, right: 24, bottom: 8, left: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={val =>
                  activeValueMeta.format === 'percent' ? `${val}%` : compactAxisNumber(Number(val))
                }
              />
              <YAxis
                type="category"
                dataKey="name"
                width={150}
                tick={{ fontSize: 11, fill: '#334155' }}
              />
              <Tooltip
                contentStyle={tooltipContentStyle}
                formatter={(value: unknown, name: unknown) => [formatVal(value), String(name)]}
                labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullName ?? '')}
              />
              {showLegend && <Legend wrapperStyle={{ fontSize: '0.72rem' }} />}
              {seriesKeys.map((key, idx) => (
                <Bar
                  key={key}
                  dataKey={key}
                  stackId={result.hasCols ? undefined : undefined}
                  fill={SERIES_COLORS[idx % SERIES_COLORS.length]}
                  radius={[0, 4, 4, 0]}
                />
              ))}
            </BarChart>
          ) : chartType === 'line' ? (
            <LineChart data={data} margin={{ top: 10, right: 20, bottom: 28, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="name"
                angle={data.length > 7 ? -28 : 0}
                textAnchor={data.length > 7 ? 'end' : 'middle'}
                interval={0}
                height={data.length > 7 ? 56 : 30}
                tick={{ fontSize: 11, fill: '#475569' }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={val =>
                  activeValueMeta.format === 'percent' ? `${val}%` : compactAxisNumber(Number(val))
                }
              />
              <Tooltip
                contentStyle={tooltipContentStyle}
                formatter={(value: unknown, name: unknown) => [formatVal(value), String(name)]}
                labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullName ?? '')}
              />
              {showLegend && <Legend wrapperStyle={{ fontSize: '0.72rem' }} />}
              {seriesKeys.map((key, idx) => (
                <Line
                  key={key}
                  type="monotone"
                  dataKey={key}
                  stroke={SERIES_COLORS[idx % SERIES_COLORS.length]}
                  strokeWidth={2.5}
                  dot={{ r: 3.5 }}
                  activeDot={{ r: 5.5 }}
                />
              ))}
            </LineChart>
          ) : chartType === 'area' ? (
            <AreaChart data={data} margin={{ top: 10, right: 20, bottom: 28, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="name"
                angle={data.length > 7 ? -28 : 0}
                textAnchor={data.length > 7 ? 'end' : 'middle'}
                interval={0}
                height={data.length > 7 ? 56 : 30}
                tick={{ fontSize: 11, fill: '#475569' }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={val =>
                  activeValueMeta.format === 'percent' ? `${val}%` : compactAxisNumber(Number(val))
                }
              />
              <Tooltip
                contentStyle={tooltipContentStyle}
                formatter={(value: unknown, name: unknown) => [formatVal(value), String(name)]}
                labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullName ?? '')}
              />
              {showLegend && <Legend wrapperStyle={{ fontSize: '0.72rem' }} />}
              {seriesKeys.map((key, idx) => {
                const color = SERIES_COLORS[idx % SERIES_COLORS.length]
                return (
                  <Area
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stackId={result.hasCols ? 'a' : undefined}
                    stroke={color}
                    fill={color}
                    fillOpacity={0.22}
                    strokeWidth={2}
                  />
                )
              })}
            </AreaChart>
          ) : (
            <BarChart data={data} margin={{ top: 10, right: 20, bottom: 28, left: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis
                dataKey="name"
                angle={data.length > 7 ? -28 : 0}
                textAnchor={data.length > 7 ? 'end' : 'middle'}
                interval={0}
                height={data.length > 7 ? 56 : 30}
                tick={{ fontSize: 11, fill: '#475569' }}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={val =>
                  activeValueMeta.format === 'percent' ? `${val}%` : compactAxisNumber(Number(val))
                }
              />
              <Tooltip
                contentStyle={tooltipContentStyle}
                formatter={(value: unknown, name: unknown) => [formatVal(value), String(name)]}
                labelFormatter={(_, payload) => String(payload?.[0]?.payload?.fullName ?? '')}
              />
              {showLegend && <Legend wrapperStyle={{ fontSize: '0.72rem' }} />}
              {seriesKeys.map((key, idx) => (
                <Bar
                  key={key}
                  dataKey={key}
                  stackId={chartType === 'stacked_bar' ? 'stack' : undefined}
                  fill={SERIES_COLORS[idx % SERIES_COLORS.length]}
                  radius={chartType === 'stacked_bar' ? [0, 0, 0, 0] : [4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  )
}
