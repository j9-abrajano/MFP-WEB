import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/load-typescript.mjs'

const {
  computeAggregation,
  computePivot,
  escapeCsvCell,
  filterPivotRecords,
  formatPivotValue,
  getDistinctDimensionValues,
  getDrilldownRows,
  matrixToCsv,
  pivotResultToMatrix,
  TOTAL_KEY,
  BLANK_LABEL,
} = load('src/lib/pivot-engine.ts')

const FIELDS = [
  { id: 'region', label: 'Region', group: 'Location', type: 'dimension' },
  { id: 'center', label: 'Center', group: 'Location', type: 'dimension' },
  { id: 'funded_by', label: 'Funded By', group: 'Program', type: 'dimension' },
  { id: 'school', label: 'School', group: 'Location', type: 'dimension' },
  { id: 'milk_packs', label: 'Milk Packs', group: 'Metrics', type: 'number', format: 'integer', defaultAgg: 'sum' },
  { id: 'milk_cost', label: 'Milk Cost', group: 'Finance', type: 'number', format: 'currency', defaultAgg: 'sum' },
]

const SAMPLE = [
  { region: 'III', center: 'CLSU', funded_by: 'DepEd', school: 'Alpha ES', milk_packs: 100, milk_cost: 2500 },
  { region: 'III', center: 'CLSU', funded_by: 'DepEd', school: 'Beta ES', milk_packs: 200, milk_cost: 5000 },
  { region: 'III', center: 'CLSU', funded_by: 'DSWD', school: 'Alpha ES', milk_packs: 50, milk_cost: 1250 },
  { region: 'IVA', center: 'UPLB', funded_by: 'DepEd', school: 'Gamma ES', milk_packs: 150, milk_cost: 3750 },
  { region: 'IVA', center: 'UPLB', funded_by: 'DSWD', school: '', milk_packs: 0, milk_cost: 0 },
  { region: 'IVA', center: 'LCSF', funded_by: 'LDS', school: 'Delta ES', milk_packs: 300, milk_cost: 7500 },
]

function baseConfig(override = {}) {
  return {
    rows: ['center'],
    cols: ['funded_by'],
    values: [{ id: 'v1', field: 'milk_packs', agg: 'sum' }],
    filters: {},
    showAs: 'normal',
    showRowGrandTotal: true,
    showColGrandTotal: true,
    showSubtotals: true,
    rowSort: 'value_desc',
    colSort: 'label_asc',
    emptyDisplay: 'dash',
    ...override,
  }
}

test('computeAggregation handles sum, avg, count, count_distinct, min, max, and nulls', () => {
  assert.equal(computeAggregation(SAMPLE, 'milk_packs', 'sum'), 800)
  assert.equal(Math.round(computeAggregation(SAMPLE, 'milk_packs', 'avg') * 100) / 100, 133.33)
  assert.equal(computeAggregation(SAMPLE, 'milk_packs', 'count'), 6)
  assert.equal(computeAggregation(SAMPLE, 'school', 'count_distinct'), 4)
  assert.equal(computeAggregation(SAMPLE, 'milk_packs', 'min'), 0)
  assert.equal(computeAggregation(SAMPLE, 'milk_packs', 'max'), 300)
  assert.equal(computeAggregation([], 'milk_packs', 'sum'), null)
  assert.equal(computeAggregation([], 'milk_packs', 'count'), 0)
})

test('computePivot produces exact cross-tab totals and respects sorting', () => {
  const res = computePivot(SAMPLE, baseConfig(), FIELDS)
  assert.equal(res.filteredRowCount, 6)
  assert.deepEqual(res.colEntries.map(c => c.label), ['DepEd', 'DSWD', 'LDS'])
  // Sorted value_desc: CLSU (350), LCSF (300), UPLB (150)
  assert.deepEqual(res.rowEntries.map(r => r.label), ['CLSU', 'LCSF', 'UPLB'])

  const clsu = res.rowEntries[0]
  assert.equal(clsu.cells['DepEd'].v1.display, 300)
  assert.equal(clsu.cells['DSWD'].v1.display, 50)
  assert.equal(clsu.cells['LDS'].v1.display, null)
  assert.equal(clsu.rowTotals.v1.display, 350)

  assert.equal(res.colTotals['DepEd'].v1.display, 450)
  assert.equal(res.colTotals['DSWD'].v1.display, 50)
  assert.equal(res.colTotals['LDS'].v1.display, 300)
  assert.equal(res.grandTotals.v1.display, 800)
})

test('computePivot supports pct_grand, pct_row, and pct_col without zero-division errors', () => {
  const grandRes = computePivot(SAMPLE, baseConfig({ showAs: 'pct_grand' }), FIELDS)
  assert.equal(grandRes.grandTotals.v1.display, 100)
  assert.equal(grandRes.rowEntries[0].cells['DepEd'].v1.display, (300 / 800) * 100)

  const rowRes = computePivot(SAMPLE, baseConfig({ showAs: 'pct_row' }), FIELDS)
  assert.equal(rowRes.rowEntries[0].rowTotals.v1.display, 100)
  assert.equal(rowRes.rowEntries[0].cells['DepEd'].v1.display, (300 / 350) * 100)

  const colRes = computePivot(SAMPLE, baseConfig({ showAs: 'pct_col' }), FIELDS)
  assert.equal(colRes.colTotals['DepEd'].v1.display, 100)
  assert.equal(colRes.rowEntries[0].cells['DepEd'].v1.display, (300 / 450) * 100)

  const zeroRows = [{ region: 'III', center: 'CLSU', funded_by: 'DepEd', milk_packs: 0 }]
  const zeroRes = computePivot(zeroRows, baseConfig({ showAs: 'pct_grand' }), FIELDS)
  assert.equal(zeroRes.grandTotals.v1.display, null)
})

test('multi-level rows compute exact subtotals for non-additive aggregations like avg', () => {
  const cfg = baseConfig({
    rows: ['region', 'center'],
    cols: [],
    values: [{ id: 'v_avg', field: 'milk_packs', agg: 'avg' }],
    rowSort: 'label_asc',
    showSubtotals: true,
  })
  const res = computePivot(SAMPLE, cfg, FIELDS)
  const subIII = res.rowEntries.find(r => r.isSubtotal && r.path[0] === 'III')
  const subIVA = res.rowEntries.find(r => r.isSubtotal && r.path[0] === 'IVA')
  assert.ok(subIII)
  assert.ok(subIVA)
  // III has rows [100, 200, 50] => avg 116.666...
  assert.ok(Math.abs(subIII.rowTotals.v_avg.raw - 350 / 3) < 0.001)
  // IVA has rows [150, 0, 300] => avg 150 (NOT (75 + 300)/2 = 187.5)
  assert.equal(subIVA.rowTotals.v_avg.raw, 150)
})

test('filters handle subset selection, blank labels, and empty selection', () => {
  assert.equal(filterPivotRecords(SAMPLE, { funded_by: ['DepEd'] }).length, 3)
  assert.equal(filterPivotRecords(SAMPLE, { funded_by: [] }).length, 0)
  const distinctSchools = getDistinctDimensionValues(SAMPLE, 'school')
  assert.equal(distinctSchools[distinctSchools.length - 1], BLANK_LABEL)
  assert.equal(filterPivotRecords(SAMPLE, { school: [BLANK_LABEL] }).length, 1)
})

test('getDrilldownRows matches cells, subtotals, row totals, col totals, and grand total', () => {
  const cfg = baseConfig({ rows: ['region', 'center'], cols: ['funded_by'], showSubtotals: true })
  const res = computePivot(SAMPLE, cfg, FIELDS)

  const cellKey = res.rowEntries.find(r => !r.isSubtotal && r.path[1] === 'CLSU').key
  assert.equal(getDrilldownRows(SAMPLE, cfg, cellKey, 'DepEd').length, 2)
  assert.equal(getDrilldownRows(SAMPLE, cfg, cellKey, TOTAL_KEY).length, 3)

  const subKey = res.rowEntries.find(r => r.isSubtotal && r.path[0] === 'III').key
  assert.equal(getDrilldownRows(SAMPLE, cfg, subKey, TOTAL_KEY).length, 3)
  assert.equal(getDrilldownRows(SAMPLE, cfg, TOTAL_KEY, 'DSWD').length, 2)
  assert.equal(getDrilldownRows(SAMPLE, cfg, TOTAL_KEY, TOTAL_KEY).length, 6)
})

test('pivotResultToMatrix, matrixToCsv, escapeCsvCell, and formatPivotValue produce clean outputs', () => {
  const cfg = baseConfig()
  const res = computePivot(SAMPLE, cfg, FIELDS)
  const matrix = pivotResultToMatrix(res, cfg, FIELDS)
  assert.deepEqual(matrix[0], ['Center', 'DepEd', 'DSWD', 'LDS', 'Grand Total'])
  assert.deepEqual(matrix[1], ['CLSU', 300, 50, '', 350])
  assert.deepEqual(matrix[matrix.length - 1], ['Grand Total', 450, 50, 300, 800])

  assert.equal(escapeCsvCell('Alpha, "Beta"'), '"Alpha, ""Beta"""')
  assert.ok(matrixToCsv(matrix).includes('Grand Total,450,50,300,800'))
  assert.equal(formatPivotValue(2500, 'currency'), '₱2,500.00')
  assert.equal(formatPivotValue(null, 'integer', 'dash'), '—')
  assert.equal(formatPivotValue(null, 'integer', 'zero'), '0')
})
