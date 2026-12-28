import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/load-typescript.mjs'

const {
  aggregateIncomeSeries,
  computePeriodComparison,
  coopEntriesToMatrix,
  coopSummaryToMatrix,
  enrichCooperativesWithRegions,
  enrichIncomeRecordsWithCooperatives,
  filterCoopIncomeRows,
  formatWeekRange,
  getCoopRegions,
  getCurrentManilaWeekStart,
  isMissingTableError,
  matrixToCsv,
  missingCoopsToMatrix,
  normalizeRegionLabel,
  normalizeToMonday,
  shiftIsoDays,
  sortRegions,
  summarizeByCooperative,
  summarizeByRegion,
  validateCoopIncomeInput,
} = load('src/lib/coop-income.ts')

const COOPS = [
  { id: 'c1', name: 'Nueva Segovia Consortium', short_name: 'NSCC', region: 'I', is_active: true },
  { id: 'c2', name: 'Bantog Samahang Nayon', short_name: 'BSNMPC', region: 'III', is_active: true },
  { id: 'c3', name: 'Mindoro Dairy Cooperative', short_name: 'MIDACO', region: 'IVB', is_active: true },
  { id: 'c4', name: 'Inactive Coop', short_name: 'INACT', region: 'III', is_active: false },
]

const ROWS = [
  {
    id: 'r1',
    cooperative_id: 'c1',
    week_start: '2026-01-05',
    week_end: '2026-01-11',
    year: 2026,
    quarter: 1,
    month: 1,
    week_number: 2,
    estimated_income: 50000,
    mfp_income: 35000,
    other_income: 15000,
    active_farmers: 25,
    milk_volume_liters: 1000,
    remarks: 'Full delivery',
    submitted_by: 'u1',
    created_at: '2026-01-11T10:00:00Z',
    updated_at: '2026-01-11T10:00:00Z',
    cooperatives: COOPS[0],
  },
  {
    id: 'r2',
    cooperative_id: 'c1',
    week_start: '2026-01-12',
    week_end: '2026-01-18',
    year: 2026,
    quarter: 1,
    month: 1,
    week_number: 3,
    estimated_income: 70000,
    mfp_income: 45000,
    other_income: 25000,
    active_farmers: 35,
    milk_volume_liters: 1400,
    remarks: null,
    submitted_by: 'u1',
    created_at: '2026-01-18T10:00:00Z',
    updated_at: '2026-01-18T10:00:00Z',
    cooperatives: COOPS[0],
  },
  {
    id: 'r3',
    cooperative_id: 'c2',
    week_start: '2026-04-06',
    week_end: '2026-04-12',
    year: 2026,
    quarter: 2,
    month: 4,
    week_number: 15,
    estimated_income: 80000,
    mfp_income: 60000,
    other_income: 20000,
    active_farmers: 40,
    milk_volume_liters: 1600,
    remarks: 'Q2 ramp-up',
    submitted_by: 'u2',
    created_at: '2026-04-12T10:00:00Z',
    updated_at: '2026-04-12T10:00:00Z',
    cooperatives: COOPS[1],
  },
  {
    id: 'r4',
    cooperative_id: 'c2',
    week_start: '2025-12-22',
    week_end: '2025-12-28',
    year: 2025,
    quarter: 4,
    month: 12,
    week_number: 52,
    estimated_income: 100000,
    mfp_income: 100000,
    other_income: 0,
    active_farmers: 50,
    milk_volume_liters: 2000,
    remarks: null,
    submitted_by: 'u2',
    created_at: '2025-12-28T10:00:00Z',
    updated_at: '2025-12-28T10:00:00Z',
    cooperatives: COOPS[1],
  },
]

test('normalizeToMonday snaps any weekday and Sunday cleanly without timezone drift', () => {
  // Wednesday Dec 30, 2026 -> Monday Dec 28, 2026 to Sunday Jan 3, 2027
  const wed = normalizeToMonday('2026-12-30')
  assert.equal(wed.week_start, '2026-12-28')
  assert.equal(wed.week_end, '2027-01-03')
  assert.equal(wed.year, 2026)
  assert.equal(wed.month, 12)
  assert.equal(wed.quarter, 4)
  assert.equal(wed.week_number, 53)

  // Sunday Jan 3, 2027 belongs to the same Monday Dec 28 week
  const sun = normalizeToMonday('2027-01-03')
  assert.equal(sun.week_start, '2026-12-28')
  assert.equal(sun.week_end, '2027-01-03')

  // Monday stays unchanged
  const mon = normalizeToMonday('2026-01-05')
  assert.equal(mon.week_start, '2026-01-05')
  assert.equal(mon.week_end, '2026-01-11')
  assert.equal(mon.week_number, 2)

  assert.equal(shiftIsoDays('2026-01-05', -7), '2025-12-29')
  assert.equal(formatWeekRange('2026-12-28', '2027-01-03', 53), 'W53 · Dec 28, 2026 – Jan 3, 2027')
  // 2026-12-27T17:00:00Z is Monday 2026-12-28 01:00 in Asia/Manila
  assert.equal(getCurrentManilaWeekStart(new Date('2026-12-27T17:00:00Z')), '2026-12-28')
})

test('validateCoopIncomeInput validates required and optional fields safely', () => {
  const valid = validateCoopIncomeInput({
    week_start: '2026-01-07',
    estimated_income: '85,500.5',
    mfp_income: '60000',
    other_income: '',
    active_farmers: '30',
    milk_volume_liters: '1250.25',
    remarks: '  OK  ',
  })
  assert.equal(valid.ok, true)
  assert.equal(valid.data.week_start, '2026-01-05')
  assert.equal(valid.data.estimated_income, 85500.5)
  assert.equal(valid.data.mfp_income, 60000)
  assert.equal(valid.data.other_income, null)
  assert.equal(valid.data.active_farmers, 30)
  assert.equal(valid.data.milk_volume_liters, 1250.25)
  assert.equal(valid.data.remarks, 'OK')

  assert.equal(validateCoopIncomeInput({ week_start: '', estimated_income: 100 }).ok, false)
  assert.equal(validateCoopIncomeInput({ week_start: '2026-01-05', estimated_income: -1 }).ok, false)
  assert.equal(validateCoopIncomeInput({ week_start: '2026-01-05', estimated_income: 100, active_farmers: 12.5 }).ok, false)
  assert.equal(validateCoopIncomeInput({ week_start: '2026-02-30', estimated_income: 100 }).ok, false)
})

test('aggregateIncomeSeries totals match across weekly, monthly, quarterly, and yearly', () => {
  const rows2026 = filterCoopIncomeRows(ROWS, { year: 2026 })
  const weekly = aggregateIncomeSeries(rows2026, 'weekly', 2026)
  const monthly = aggregateIncomeSeries(rows2026, 'monthly', 2026)
  const quarterly = aggregateIncomeSeries(rows2026, 'quarterly', 2026)
  const yearly = aggregateIncomeSeries(rows2026, 'yearly', null)

  assert.equal(weekly.length, 3)
  assert.equal(monthly.length, 12)
  assert.equal(quarterly.length, 4)
  assert.equal(yearly.length, 1)

  const sumOf = arr => arr.reduce((s, p) => s + p.estimatedIncome, 0)
  assert.equal(sumOf(weekly), 200000)
  assert.equal(sumOf(monthly), 200000)
  assert.equal(sumOf(quarterly), 200000)
  assert.equal(sumOf(yearly), 200000)

  const jan = monthly[0]
  assert.equal(jan.estimatedIncome, 120000)
  assert.equal(jan.reportingCoops, 1)
  assert.equal(jan.avgPerFarmer, 2000) // (50000+70000) / (25+35) = 2000
})

test('summarizeByCooperative and summarizeByRegion compute missing active coops and shares', () => {
  const rows2026 = filterCoopIncomeRows(ROWS, { year: 2026 })
  const { submitted, missing } = summarizeByCooperative(rows2026, COOPS)

  assert.equal(submitted.length, 2)
  assert.equal(submitted[0].shortName, 'NSCC')
  assert.equal(submitted[0].totalIncome, 120000)
  assert.equal(submitted[0].avgWeeklyIncome, 60000)
  assert.equal(submitted[0].avgActiveFarmers, 30)
  assert.equal(submitted[0].estIncomePerFarmer, 2000)
  assert.equal(submitted[0].avgPricePerLiter, 50) // 120000 / 2400

  // Only active MIDACO is missing; inactive coop is excluded
  assert.deepEqual(missing.map(c => c.id), ['c3'])

  const regions = summarizeByRegion(rows2026)
  assert.equal(regions.length, 2)
  assert.equal(regions[0].region, 'I')
  assert.equal(regions[0].sharePct, 60)
  assert.equal(regions[1].region, 'III')
  assert.equal(regions[1].sharePct, 40)
})

test('computePeriodComparison calculates WoW and YoY deltas accurately', () => {
  const wow = computePeriodComparison(ROWS, 'weekly', { weekStart: '2026-01-12', year: 2026 })
  assert.equal(wow.current, 70000)
  assert.equal(wow.previous, 50000)
  assert.equal(wow.deltaPct, 40)

  const yoy = computePeriodComparison(ROWS, 'yearly', { year: 2026 })
  assert.equal(yoy.current, 200000)
  assert.equal(yoy.previous, 100000)
  assert.equal(yoy.deltaPct, 100)
})

test('export matrices, CSV escaping, and missing table detection work as expected', () => {
  const rows2026 = filterCoopIncomeRows(ROWS, { year: 2026 })
  const { submitted, missing } = summarizeByCooperative(rows2026, COOPS)
  const summaryMatrix = coopSummaryToMatrix(submitted)
  const entriesMatrix = coopEntriesToMatrix(rows2026)
  const missingMatrix = missingCoopsToMatrix(missing)

  assert.equal(summaryMatrix.length, 3)
  assert.equal(entriesMatrix.length, 4)
  assert.equal(missingMatrix.length, 2)
  assert.ok(matrixToCsv(summaryMatrix).includes('NSCC'))

  assert.equal(isMissingTableError('relation "public.cooperative_weekly_income" does not exist'), true)
  assert.equal(isMissingTableError('Could not find the table \'public.cooperative_weekly_income\' in the schema cache'), true)
  assert.equal(isMissingTableError('permission denied for table mfp_data'), false)
})

test('normalizeRegionLabel, sortRegions, and multi-region enrichment handle all participating regions', () => {
  assert.equal(normalizeRegionLabel('Region IVA'), 'IV-A')
  assert.equal(normalizeRegionLabel('ivb'), 'IV-B')
  assert.equal(normalizeRegionLabel('car'), 'CAR')
  assert.equal(normalizeRegionLabel('Unassigned'), '')
  assert.equal(normalizeRegionLabel('  '), '')
  assert.equal(normalizeRegionLabel('CALABARZON'), 'IV-A')

  assert.deepEqual(sortRegions(['III', 'Unassigned', 'CAR', 'IV-A', 'I', 'IV-B']), [
    'CAR', 'I', 'III', 'IV-A', 'IV-B', 'Unassigned',
  ])

  const baseCoops = [
    { id: 'lac', name: 'Licaong Agriculture Cooperative', short_name: 'LAC', region: null, is_active: true },
    { id: 'unmapped', name: 'Unmapped Coop', short_name: 'UNM', region: null, is_active: true },
  ]
  const links = [
    { supplier_id: 'lac', region: 'III' },
    { supplier_id: 'lac', region: 'CAR' },
    { supplier_id: 'lac', region: 'IVA' },
    { supplier_id: 'lac', region: 'Region I' },
    { supplier_id: 'lac', region: 'CAR' }, // duplicate
  ]
  const enriched = enrichCooperativesWithRegions(baseCoops, links)
  assert.deepEqual(enriched[0].regions, ['CAR', 'I', 'III', 'IV-A'])
  assert.equal(enriched[0].region, 'CAR, I, III, IV-A')
  assert.deepEqual(getCoopRegions(enriched[0]), ['CAR', 'I', 'III', 'IV-A'])
  assert.deepEqual(getCoopRegions(enriched[1]), ['Unassigned'])

  const enrichedRows = enrichIncomeRecordsWithCooperatives(
    [{ ...ROWS[0], cooperative_id: 'lac', estimated_income: 100000, milk_volume_liters: 400 }],
    enriched,
  )

  // Atomic filtering matches any participating region
  assert.equal(filterCoopIncomeRows(enrichedRows, { region: 'CAR' }).length, 1)
  assert.equal(filterCoopIncomeRows(enrichedRows, { region: 'IV-A' }).length, 1)
  assert.equal(filterCoopIncomeRows(enrichedRows, { region: 'V' }).length, 0)

  const { missing } = summarizeByCooperative(enrichedRows, enriched, 'III')
  assert.equal(missing.length, 0)

  // Multi-region income & volume split evenly across the 4 regions (sum stays 100,000 / 100%)
  const regionBreakdown = summarizeByRegion(enrichedRows)
  assert.equal(regionBreakdown.length, 4)
  assert.equal(regionBreakdown.reduce((s, r) => s + r.totalIncome, 0), 100000)
  assert.equal(regionBreakdown.reduce((s, r) => s + r.milkVolumeLiters, 0), 400)
  assert.equal(regionBreakdown.every(r => r.coopCount === 1 && r.totalIncome === 25000 && r.sharePct === 25), true)
})
