import { test } from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/load-typescript.mjs'

const {
  formatSpoilagePercentage,
  sanitizeSpoilagePacks,
  spoilagePercentage,
} = load('src/lib/sbfp-spoilage.ts')

const { mapSbfpRowToReportView } = load('src/lib/sbfp-report-sync.ts')
const { normalizeProgramProcurementRows } = load('src/lib/program-spreadsheet-report.ts')

test('sanitizeSpoilagePacks clamps empty, negative, and non-finite inputs to non-negative integers', () => {
  assert.equal(sanitizeSpoilagePacks(null), 0)
  assert.equal(sanitizeSpoilagePacks(undefined), 0)
  assert.equal(sanitizeSpoilagePacks(''), 0)
  assert.equal(sanitizeSpoilagePacks(-10), 0)
  assert.equal(sanitizeSpoilagePacks(0), 0)
  assert.equal(sanitizeSpoilagePacks(100), 100)
  assert.equal(sanitizeSpoilagePacks('100'), 100)
  assert.equal(sanitizeSpoilagePacks(99.6), 100)
})

test('spoilagePercentage and formatSpoilagePercentage compute ratio to Packs to Deliver cleanly', () => {
  assert.equal(spoilagePercentage(0, 10_000), null)
  assert.equal(spoilagePercentage(100, 0), null)
  assert.equal(spoilagePercentage(-5, 10_000), null)
  assert.equal(formatSpoilagePercentage(null), '—')
  assert.equal(formatSpoilagePercentage(0), '—')

  assert.equal(spoilagePercentage(100, 10_000), 1)
  assert.equal(formatSpoilagePercentage(spoilagePercentage(100, 10_000)), '1.00%')

  const apayaoPct = spoilagePercentage(100, 200_718)
  assert.ok(apayaoPct != null && Math.abs(apayaoPct - 0.049821) < 0.001)
  assert.equal(formatSpoilagePercentage(apayaoPct), '0.05%')
})

test('mapSbfpRowToReportView exposes spoilage_packs and computes spoilage_pct against overall Packs to Deliver', () => {
  const row = {
    id: 'row-1',
    year: 2026,
    center: 'CSU',
    region: 'CAR',
    sdo: 'Apayao - SM',
    milk_type: 'SM',
    packs_to_deliver: 200_718,
    spoilage_packs: 100,
    delivery_snapshots: [
      { date: 'Sep. 20, 2026', packs: 100_000 },
      { date: 'Oct. 28, 2026', packs: 50_000 },
    ],
  }

  const fullView = mapSbfpRowToReportView(row, {
    deliveredFromIso: '2026-08-01',
    deliveredToIso: '2026-12-10',
    dbYear: 2026,
    useRemainingTargetForRange: false,
  })
  assert.equal(fullView.spoilage_packs, 100)
  assert.equal(formatSpoilagePercentage(fullView.spoilage_pct), '0.05%')

  // Even when period-filtered target changes packs_to_deliver to 100,718, spoilage_pct stays over overall 200,718
  const rangeView = mapSbfpRowToReportView(row, {
    deliveredFromIso: '2026-10-01',
    deliveredToIso: '2026-12-10',
    dbYear: 2026,
    useRemainingTargetForRange: true,
  })
  assert.equal(rangeView.packs_to_deliver, 100_718)
  assert.equal(rangeView.spoilage_packs, 100)
  assert.equal(formatSpoilagePercentage(rangeView.spoilage_pct), '0.05%')
})

test('normalizeProgramProcurementRows forwards spoilage_packs for dswd, lds, lgu, and others with custom pack pricing', () => {
  const programs = [
    { program: 'dswd', id: 'dswd-1', label: 'Batangas - PM', amount: 150_000, pack_unit_price: 25, spoilage_packs: 120 },
    { program: 'lds', id: 'lds-1', label: 'Lanao del Sur - SM', packs_to_deliver: 10_000, spoilage_packs: -5 },
    { program: 'lgu', id: 'lgu-1', label: 'Makati - PM', packs_to_deliver: 5_000, spoilage_packs: null },
    { program: 'others', id: 'oth-1', label: 'NGO Area - CM', amount: 80_000, pack_unit_price: 40, spoilage_packs: 50 },
  ]

  const sourceRows = normalizeProgramProcurementRows(programs, [])
  const byId = new Map(sourceRows.map(r => [r.id, r]))

  // DSWD: amount 150,000 / 25 = 6,000 packs -> 120 / 6,000 = 2.00%
  const dswdView = mapSbfpRowToReportView(byId.get('dswd-1'), {
    deliveredFromIso: '2026-01-01',
    deliveredToIso: '2026-12-31',
    dbYear: 2026,
    customPriceOnly: true,
  })
  assert.equal(dswdView.spoilage_packs, 120)
  assert.equal(formatSpoilagePercentage(dswdView.spoilage_pct), '2.00%')

  // LDS: negative clamps to 0 -> '—'
  const ldsView = mapSbfpRowToReportView(byId.get('lds-1'), {
    deliveredFromIso: '2026-01-01',
    deliveredToIso: '2026-12-31',
    dbYear: 2026,
    customPriceOnly: true,
  })
  assert.equal(ldsView.spoilage_packs, 0)
  assert.equal(formatSpoilagePercentage(ldsView.spoilage_pct), '—')

  // LGU: null defaults to 0 -> '—'
  const lguView = mapSbfpRowToReportView(byId.get('lgu-1'), {
    deliveredFromIso: '2026-01-01',
    deliveredToIso: '2026-12-31',
    dbYear: 2026,
    customPriceOnly: true,
  })
  assert.equal(lguView.spoilage_packs, 0)
  assert.equal(formatSpoilagePercentage(lguView.spoilage_pct), '—')

  // Others: amount 80,000 / 40 = 2,000 packs -> 50 / 2,000 = 2.50%
  const othersView = mapSbfpRowToReportView(byId.get('oth-1'), {
    deliveredFromIso: '2026-01-01',
    deliveredToIso: '2026-12-31',
    dbYear: 2026,
    customPriceOnly: true,
  })
  assert.equal(othersView.spoilage_packs, 50)
  assert.equal(formatSpoilagePercentage(othersView.spoilage_pct), '2.50%')
})
