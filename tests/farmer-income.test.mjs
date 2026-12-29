import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/load-typescript.mjs'

const {
  aggregateFarmerIncomeSeries,
  buildFarmerMonthlyRecords,
  computeHeadlineKpis,
  computeIncomeMetrics,
  FARMER_MONTHLY_EXCEL_HEADERS,
  farmerMonthlyToExcelData,
  findUnsubmittedCoops,
  findUnsubmittedFarmers,
  normalizeFarmerIncomeRow,
  summarizeByCooperativeFromMonthly,
  summarizeCostBreakdown,
  summarizeFarmerIncomeByRegion,
  validateFarmerIncomeInput,
} = load('src/lib/farmer-income.ts')

const COOPS = [
  { id: 'c1', name: 'Licaong Agriculture Cooperative', short_name: 'LAC', region: 'CAR, III', regions: ['CAR', 'III'], is_active: true },
  { id: 'c2', name: 'Bantog Dairy Coop', short_name: 'BDC', region: 'I', regions: ['I'], is_active: true },
  { id: 'c3', name: 'Silent Coop', short_name: 'SC', region: 'II', regions: ['II'], is_active: true },
]

const FARMERS = [
  { id: 'f1', cooperative_id: 'c1', user_id: 'u1', full_name: 'Juan Dela Cruz', email: 'juan@test.com', default_lactating_cows: 5, is_active: true, created_by: null, created_at: '', updated_at: '' },
  { id: 'f2', cooperative_id: 'c1', user_id: null, full_name: 'Maria Santos', email: null, default_lactating_cows: 3, is_active: true, created_by: null, created_at: '', updated_at: '' },
  { id: 'f3', cooperative_id: 'c2', user_id: 'u3', full_name: 'Pedro Reyes', email: 'pedro@test.com', default_lactating_cows: 4, is_active: true, created_by: null, created_at: '', updated_at: '' },
]

function mkEntry(override) {
  return normalizeFarmerIncomeRow({
    id: 'e1',
    cooperative_id: 'c1',
    farmer_id: 'f1',
    entry_scope: 'weekly',
    week_start: '2026-12-07',
    week_end: '2026-12-13',
    year: 2026,
    quarter: 4,
    month: 12,
    week_number: 50,
    lactating_cows: 5,
    milk_volume_liters: 100,
    price_per_liter: 65,
    cost_feeds_forage: 2000,
    cost_biologics: 300,
    cost_labor: 500,
    cost_other: 200,
    created_at: '2026-12-10T00:00:00Z',
    updated_at: '2026-12-10T00:00:00Z',
    ...override,
  })
}

test('computeIncomeMetrics handles positive income, rounding, and negative net income', () => {
  const pos = computeIncomeMetrics({
    milk_volume_liters: 120.5,
    price_per_liter: 65.25,
    cost_feeds_forage: 2500.1,
    cost_biologics: 400.2,
    cost_labor: 800.3,
    cost_other: 199.4,
  })
  assert.equal(pos.gross_income, 7862.63)
  assert.equal(pos.total_costs, 3900)
  assert.equal(pos.net_income, 3962.63)

  const loss = computeIncomeMetrics({
    milk_volume_liters: 20,
    price_per_liter: 60,
    cost_feeds_forage: 1500,
    cost_biologics: 200,
    cost_labor: 300,
    cost_other: 0,
  })
  assert.equal(loss.gross_income, 1200)
  assert.equal(loss.total_costs, 2000)
  assert.equal(loss.net_income, -800)
})

test('validateFarmerIncomeInput validates scopes, dates, cows, and negative inputs', () => {
  const okWeekly = validateFarmerIncomeInput(
    {
      entry_scope: 'weekly',
      week_start: '2026-12-09', // Wednesday -> snaps to Monday 2026-12-07
      lactating_cows: 5,
      milk_volume_liters: 80,
      price_per_liter: 65,
      cost_feeds_forage: 1000,
    },
    ['weekly'],
  )
  assert.equal(okWeekly.ok, true)
  assert.equal(okWeekly.data.week_start, '2026-12-07')
  assert.equal(okWeekly.data.week_end, '2026-12-13')
  assert.equal(okWeekly.data.cost_biologics, 0)

  // Farmers cannot submit monthly_override
  const blocked = validateFarmerIncomeInput(
    {
      entry_scope: 'monthly_override',
      year: 2026,
      month: 12,
      milk_volume_liters: 100,
      price_per_liter: 65,
    },
    ['weekly'],
  )
  assert.equal(blocked.ok, false)

  // Fractional cows rejected
  const fracCows = validateFarmerIncomeInput({
    entry_scope: 'weekly',
    week_start: '2026-12-07',
    lactating_cows: 2.5,
    milk_volume_liters: 10,
    price_per_liter: 60,
  })
  assert.equal(fracCows.ok, false)

  // Negative costs rejected
  const negCost = validateFarmerIncomeInput({
    entry_scope: 'weekly',
    week_start: '2026-12-07',
    lactating_cows: 2,
    milk_volume_liters: 10,
    price_per_liter: 60,
    cost_labor: -50,
  })
  assert.equal(negCost.ok, false)
})

test('weekly entries roll up to monthly using latest cow count and weighted price/L', () => {
  const entries = [
    mkEntry({ id: 'w1', week_start: '2026-12-07', week_end: '2026-12-13', lactating_cows: 5, milk_volume_liters: 100, price_per_liter: 60 }),
    mkEntry({ id: 'w2', week_start: '2026-12-14', week_end: '2026-12-20', lactating_cows: 6, milk_volume_liters: 200, price_per_liter: 75 }),
  ]

  const monthly = buildFarmerMonthlyRecords(entries, FARMERS, COOPS)
  assert.equal(monthly.length, 1)
  const r = monthly[0]
  assert.equal(r.sourceKind, 'weekly_sum')
  assert.equal(r.weeksCount, 2)
  assert.equal(r.lactatingCows, 6) // latest week, NOT 5 + 6 = 11
  assert.equal(r.milkVolumeLiters, 300)
  assert.equal(r.grossIncome, 21000) // 6000 + 15000
  assert.equal(r.pricePerLiter, 70) // 21000 / 300 weighted avg
  assert.equal(r.costFeedsForage, 4000)
  assert.equal(r.totalCosts, 6000)
  assert.equal(r.netIncome, 15000)
})

test('monthly_override supersedes weekly entries without double-counting', () => {
  const entries = [
    mkEntry({ id: 'w1', week_start: '2026-12-07', milk_volume_liters: 100, price_per_liter: 60 }),
    mkEntry({
      id: 'ov1',
      entry_scope: 'monthly_override',
      week_start: null,
      week_end: null,
      week_number: null,
      lactating_cows: 7,
      milk_volume_liters: 500,
      price_per_liter: 68,
      cost_feeds_forage: 8000,
      cost_biologics: 1000,
      cost_labor: 2000,
      cost_other: 500,
      updated_at: '2026-12-28T00:00:00Z',
    }),
  ]

  const monthly = buildFarmerMonthlyRecords(entries, FARMERS, COOPS)
  assert.equal(monthly.length, 1)
  const r = monthly[0]
  assert.equal(r.sourceKind, 'monthly_override')
  assert.equal(r.overrideEntryId, 'ov1')
  assert.equal(r.weeksCount, 1) // keeps audit count
  assert.equal(r.lactatingCows, 7)
  assert.equal(r.milkVolumeLiters, 500)
  assert.equal(r.grossIncome, 34000) // NOT 34000 + 6000
  assert.equal(r.totalCosts, 11500)
  assert.equal(r.netIncome, 22500)
})

test('coop rollup, cost breakdown, region split, compliance, and excel formulas stay consistent', () => {
  const entries = [
    mkEntry({ id: 'e1', cooperative_id: 'c1', farmer_id: 'f1', lactating_cows: 5, milk_volume_liters: 100, price_per_liter: 65 }),
    mkEntry({ id: 'e2', cooperative_id: 'c1', farmer_id: 'f2', lactating_cows: 3, milk_volume_liters: 80, price_per_liter: 65, cost_feeds_forage: 1500, cost_biologics: 200, cost_labor: 300, cost_other: 0 }),
    mkEntry({ id: 'e3', cooperative_id: 'c2', farmer_id: 'f3', lactating_cows: 4, milk_volume_liters: 60, price_per_liter: 70, cost_feeds_forage: 1000, cost_biologics: 0, cost_labor: 400, cost_other: 100 }),
  ]

  const monthly = buildFarmerMonthlyRecords(entries, FARMERS, COOPS)
  const kpis = computeHeadlineKpis(monthly)
  assert.equal(kpis.farmersCount, 3)
  assert.equal(kpis.lactatingCows, 12) // 5 + 3 + 4
  assert.equal(kpis.volumeLiters, 240)
  assert.equal(kpis.grossIncome, 15900) // 6500 + 5200 + 4200
  assert.equal(kpis.totalCosts, 6500) // 3000 + 2000 + 1500
  assert.equal(kpis.netIncome, 9400)

  const coopRows = summarizeByCooperativeFromMonthly(monthly, COOPS, FARMERS)
  assert.equal(coopRows.length, 2)
  assert.equal(coopRows[0].cooperativeId, 'c1')
  assert.equal(coopRows[0].lactatingCows, 8)
  assert.equal(coopRows[0].totalFarmersInCoop, 2)

  const costs = summarizeCostBreakdown(monthly)
  assert.equal(costs.length, 4)
  assert.equal(costs[0].amount, 4500) // Feeds

  const regions = summarizeFarmerIncomeByRegion(monthly, COOPS)
  const totalRegionGross = regions.reduce((s, r) => s + r.grossIncome, 0)
  assert.equal(Math.round(totalRegionGross), 15900) // c1 split evenly across CAR and III

  const missingCoops = findUnsubmittedCoops(COOPS, monthly)
  assert.deepEqual(missingCoops.map(c => c.id), ['c3'])

  const missingFarmers = findUnsubmittedFarmers(FARMERS, entries, { year: 2026, weekStart: '2026-12-21' })
  assert.equal(missingFarmers.length, 3)

  const series = aggregateFarmerIncomeSeries(entries, monthly, 'monthly', { year: 2026 })
  assert.equal(series.length, 12)
  assert.equal(series[11].netIncome, 9400)

  const excelRows = farmerMonthlyToExcelData(monthly)
  assert.deepEqual(
    excelRows[0].slice(0, 13).map(c => c.v),
    FARMER_MONTHLY_EXCEL_HEADERS.slice(0, 13),
  )
  assert.equal(excelRows[1][6].f, 'E2*F2')
  assert.equal(excelRows[1][11].f, 'SUM(H2:K2)')
  assert.equal(excelRows[1][12].f, 'G2-L2')
})

test('negative currency formatters always place minus sign before peso symbol', () => {
  const { formatPhp, formatCompactPhp } = load('src/lib/coop-income.ts')
  const { formatTableCell } = load('src/lib/table-generator-engine.ts')
  const { formatPivotValue } = load('src/lib/pivot-engine.ts')

  assert.equal(formatPhp(-800), '-₱800.00')
  assert.equal(formatPhp(800), '₱800.00')
  assert.equal(formatCompactPhp(-800), '-₱800')
  assert.equal(formatCompactPhp(-1500), '-₱1.5K')
  assert.equal(formatTableCell(-800, 'currency'), '-₱800.00')
  assert.equal(formatPivotValue(-800, 'currency'), '-₱800.00')
})
