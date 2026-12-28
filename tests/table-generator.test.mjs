import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/load-typescript.mjs'

const {
  applyTableQuery,
  BLANK_VALUE,
  formatTableCell,
  getDistinctColumnValues,
  isFilterActive,
  matrixToTsv,
  tableResultToMatrix,
} = load('src/lib/table-generator-engine.ts')

const {
  buildDefaultTableConfig,
  parseTableSource,
} = load('src/lib/table-generator-schema.ts')

const COLUMNS = [
  { id: 'region', label: 'Region', group: 'Location', kind: 'category', format: 'text' },
  { id: 'center', label: 'Center', group: 'Location', kind: 'category', format: 'text' },
  { id: 'coop', label: 'Cooperative', group: 'Procurement', kind: 'category', format: 'text' },
  { id: 'delivery_start', label: 'Delivery Start', group: 'Delivery', kind: 'date', format: 'date' },
  { id: 'packs', label: 'Packs', group: 'Delivery', kind: 'number', format: 'integer', summable: true },
  { id: 'amount', label: 'Amount', group: 'Finance', kind: 'number', format: 'currency', summable: true },
  { id: 'active', label: 'Active', group: 'Status', kind: 'boolean', format: 'boolean' },
]

const SAMPLE = [
  { region: 'CAR', center: 'CSU', coop: 'LAC', delivery_start: '2026-08-05', packs: 1000, amount: 25000, active: true },
  { region: 'CAR', center: 'CSU', coop: 'LAC', delivery_start: '2026-09-10', packs: 500, amount: 12500, active: true },
  { region: 'III', center: 'CLSU', coop: 'BSNMPC', delivery_start: '2026-10-01', packs: 2000, amount: 50000, active: false },
  { region: 'I', center: 'DMMMSU', coop: '', delivery_start: null, packs: null, amount: 0, active: true },
]

function cfg(override = {}) {
  return {
    columns: ['coop', 'region', 'packs', 'amount'],
    filters: {},
    search: '',
    sort: null,
    uniqueOnly: false,
    showTotals: true,
    ...override,
  }
}

test('column projection preserves exact chosen order and skips unknown IDs', () => {
  const res = applyTableQuery(SAMPLE, cfg({ columns: ['amount', 'unknown', 'region', 'amount'] }), COLUMNS)
  assert.deepEqual(res.selectedColumns.map(c => c.id), ['amount', 'region'])
})

test('category, blank, numeric range, date range, and global search filters work accurately', () => {
  const distinctCoops = getDistinctColumnValues(SAMPLE, 'coop')
  assert.equal(distinctCoops[distinctCoops.length - 1], BLANK_VALUE)

  const blankFiltered = applyTableQuery(
    SAMPLE,
    cfg({ filters: { coop: { kind: 'values', selected: [BLANK_VALUE] } } }),
    COLUMNS,
  )
  assert.equal(blankFiltered.filteredCount, 1)
  assert.equal(blankFiltered.rows[0].region, 'I')

  const emptySelection = applyTableQuery(
    SAMPLE,
    cfg({ filters: { region: { kind: 'values', selected: [] } } }),
    COLUMNS,
  )
  assert.equal(emptySelection.filteredCount, 0)

  const numRange = applyTableQuery(
    SAMPLE,
    cfg({ filters: { packs: { kind: 'number', min: 600, max: 1500 } } }),
    COLUMNS,
  )
  assert.equal(numRange.filteredCount, 1)
  assert.equal(numRange.rows[0].packs, 1000)

  const dateRange = applyTableQuery(
    SAMPLE,
    cfg({ filters: { delivery_start: { kind: 'date', from: '2026-09-01', to: '2026-10-31' } } }),
    COLUMNS,
  )
  assert.equal(dateRange.filteredCount, 2)

  const searched = applyTableQuery(SAMPLE, cfg({ search: 'bsn' }), COLUMNS)
  assert.equal(searched.filteredCount, 1)
  assert.equal(searched.rows[0].coop, 'BSNMPC')

  assert.equal(isFilterActive({ kind: 'number', min: null, max: null }), false)
  assert.equal(isFilterActive({ kind: 'number', min: 0, max: null }), true)
  assert.equal(isFilterActive({ kind: 'date', from: '', to: '' }), false)
  assert.equal(isFilterActive({ kind: 'date', from: '2026-01-01', to: '' }), true)
})

test('uniqueOnly deduplicates across selected columns and totals reflect filtered rows', () => {
  const deduped = applyTableQuery(
    SAMPLE,
    cfg({ columns: ['region', 'center', 'coop'], uniqueOnly: true }),
    COLUMNS,
  )
  assert.equal(deduped.filteredCount, 3)

  const full = applyTableQuery(SAMPLE, cfg(), COLUMNS)
  assert.equal(full.totals.packs, 3500)
  assert.equal(full.totals.amount, 87500)
  assert.equal(full.totals.region, null)
})

test('sorting puts nulls last for numbers and dates', () => {
  const numDesc = applyTableQuery(
    SAMPLE,
    cfg({ sort: { columnId: 'packs', dir: 'desc' } }),
    COLUMNS,
  )
  assert.deepEqual(numDesc.rows.map(r => r.packs), [2000, 1000, 500, null])

  const dateAsc = applyTableQuery(
    SAMPLE,
    cfg({ sort: { columnId: 'delivery_start', dir: 'asc' } }),
    COLUMNS,
  )
  assert.deepEqual(dateAsc.rows.map(r => r.delivery_start), ['2026-08-05', '2026-09-10', '2026-10-01', null])
})

test('formatting, export matrix, TSV, and source access guards behave properly', () => {
  assert.equal(formatTableCell(25000, 'currency'), '₱25,000.00')
  assert.equal(formatTableCell(true, 'boolean'), 'Yes')
  assert.equal(formatTableCell(false, 'boolean'), 'No')
  assert.equal(formatTableCell(null, 'integer'), '—')
  assert.equal(formatTableCell(42.34, 'percent'), '42.3%')

  const res = applyTableQuery(SAMPLE, cfg({ columns: ['region', 'packs', 'amount'] }), COLUMNS)
  const matrix = tableResultToMatrix(res.selectedColumns, res.rows, res.totals, true)
  assert.deepEqual(matrix[0], ['Region', 'Packs', 'Amount'])
  assert.deepEqual(matrix[matrix.length - 1], ['TOTAL', 3500, 87500])
  assert.ok(matrixToTsv(matrix).includes('TOTAL\t3500\t87500'))

  assert.equal(parseTableSource('coop_income', false), 'mfp')
  assert.equal(parseTableSource('coop_income', true), 'coop_income')
  assert.equal(parseTableSource('sbfp_dropoffs', false), 'sbfp_dropoffs')
  assert.equal(parseTableSource('unknown', true), 'mfp')
  assert.ok(buildDefaultTableConfig('sbfp').columns.length > 0)
})
