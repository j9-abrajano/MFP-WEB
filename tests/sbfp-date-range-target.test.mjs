import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/load-typescript.mjs'

const {
  cumulativeDeliveredPacksBefore,
  deliveredPacksInDateRange,
  mapSbfpRowToReportView,
  remainingTargetPacksForDateRange,
  senateMetricsForRow,
} = load('src/lib/sbfp-report-sync.ts')

test('Delivered as of snapshots scope period deliveries and subtract prior cumulative deliveries from target', () => {
  const sdoA = {
    id: 'sdo-a-pm',
    year: 2026,
    center: 'CLSU',
    region: 'III',
    sdo: 'Tarlac Province - PM',
    milk_type: 'PM',
    packs_to_deliver: 50_000,
    contract_amount: 1_250_000,
    beneficiaries_pm: 1_000,
    supplier_id: 'coop-x',
    cooperatives: { name: 'Coop X' },
    delivery_snapshots: [
      { date: 'Sep. 25, 2026', packs: 10_000 },
      { date: 'Oct. 13, 2026', packs: 15_000 },
      { date: 'Nov. 10, 2026', packs: 10_000 },
    ],
  }

  assert.equal(cumulativeDeliveredPacksBefore(sdoA, '2026-10-01', 2026), 10_000)
  assert.equal(remainingTargetPacksForDateRange(sdoA, { fromIso: '2026-10-01', dbYear: 2026 }), 40_000)
  assert.equal(deliveredPacksInDateRange(sdoA, '2026-10-01', '2026-11-30', 2026), 25_000)

  const view = mapSbfpRowToReportView(sdoA, {
    deliveredFromIso: '2026-10-01',
    deliveredToIso: '2026-11-30',
    dbYear: 2026,
    useRemainingTargetForRange: true,
  })
  assert.equal(view.packs_to_deliver, 40_000)
  assert.equal(view.full_packs_to_deliver, 50_000)
  assert.equal(view.delivered_packs, 25_000)
  assert.equal(view.contract_amount, 1_250_000)
  assert.equal(view.beneficiaries_pm, 1_000)

  const metrics = senateMetricsForRow(sdoA, {
    packs_to_deliver: view.packs_to_deliver,
    full_packs_to_deliver: view.full_packs_to_deliver,
    delivered_packs: view.delivered_packs,
    contract_amount: view.contract_amount,
  })
  // Delivery rate uses period target (25k / 40k = 62.5%)
  assert.equal(metrics.pctDelivered, 62.5)
  // Value delivered preserves true contract rate (25k / 50k * 1,250,000 = 625,000)
  assert.equal(metrics.valueDelivered, 625_000)
  // Remaining contract value corresponds to remaining 15k undelivered packs (15k / 50k * 1,250,000 = 375,000)
  assert.equal(metrics.remainingContract, 375_000)

  // Unfiltered keeps full target
  const fullView = mapSbfpRowToReportView(sdoA, {
    deliveredFromIso: '2026-08-01',
    deliveredToIso: '2026-11-30',
    dbYear: 2026,
    useRemainingTargetForRange: false,
  })
  assert.equal(fullView.packs_to_deliver, 50_000)
})

test('SDOs and SM contracts with zero delivery inside the selected timeframe are excluded cleanly', () => {
  const septOnly = {
    id: 'sept-only',
    year: 2026,
    center: 'DMMMSU',
    sdo: 'Candon City - PM',
    milk_type: 'PM',
    packs_to_deliver: 20_000,
    delivery_snapshots: [{ date: 'Sep. 20, 2026', packs: 20_000 }],
  }
  assert.equal(deliveredPacksInDateRange(septOnly, '2026-10-01', '2026-11-30', 2026), 0)

  const smNoDelivery = {
    id: 'sm-na',
    year: 2026,
    center: 'LCSF',
    sdo: 'Bais City - SM',
    milk_type: 'SM',
    packs_to_deliver: 12_000,
    delivery_snapshots: [
      { date: 'Oct. 13, 2026', packs: 0 },
      { date: 'Nov. 10, 2026', packs: 0 },
    ],
  }
  assert.equal(deliveredPacksInDateRange(smNoDelivery, '2026-10-01', '2026-11-30', 2026), 0)
})

test('Monthly-only legacy rows, over-delivery clamping, and cross-year SY work without double-counting', () => {
  // Mid-month range with monthly-only fallback (no snapshots):
  // Sep finished before Oct 15 -> prior 10,000; Oct overlaps range -> inRange 5,000
  const monthlyOnly = {
    id: 'legacy-monthly',
    year: 2026,
    center: 'VSU',
    sdo: 'Leyte - PM',
    packs_to_deliver: 30_000,
    monthly_packs_delivered: { 9: 10_000, 10: 5_000 },
  }
  assert.equal(cumulativeDeliveredPacksBefore(monthlyOnly, '2026-10-15', 2026), 10_000)
  assert.equal(deliveredPacksInDateRange(monthlyOnly, '2026-10-15', '2026-11-30', 2026), 5_000)
  assert.equal(remainingTargetPacksForDateRange(monthlyOnly, { fromIso: '2026-10-15', dbYear: 2026 }), 20_000)

  // Over-delivery clamps remaining period target to 0
  const overDelivered = {
    id: 'over-delivered',
    year: 2026,
    packs_to_deliver: 10_000,
    delivery_snapshots: [{ date: 'Sep. 30, 2026', packs: 12_500 }],
  }
  assert.equal(remainingTargetPacksForDateRange(overDelivered, { fromIso: '2026-10-01', dbYear: 2026 }), 0)

  // Cross-year range starting Jan 1, 2027 includes 2026 deliveries as prior
  const crossYear = {
    id: 'cross-year',
    year: 2026,
    packs_to_deliver: 50_000,
    delivery_snapshots: [
      { date: 'Nov. 25, 2026', packs: 18_000 },
      { date: 'Jan. 12, 2027', packs: 12_000 },
    ],
  }
  assert.equal(cumulativeDeliveredPacksBefore(crossYear, '2027-01-01', 2026), 18_000)
  assert.equal(remainingTargetPacksForDateRange(crossYear, { fromIso: '2027-01-01', dbYear: 2026 }), 32_000)
  assert.equal(deliveredPacksInDateRange(crossYear, '2027-01-01', '2027-01-31', 2026), 12_000)
})
