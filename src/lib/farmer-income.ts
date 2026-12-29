/**
 * Pure 3-Tier Farmer -> Cooperative -> Center / Super Admin MFP Income Engine.
 * Zero React or Supabase dependencies so it can be unit-tested with node:test.
 */

import {
  formatPhp,
  getCoopRegions,
  MONTH_OPTIONS,
  normalizeToMonday,
  sortRegions,
  type CoopOption,
  type IncomeGranularity,
} from '@/lib/coop-income'

export type EntryScope = 'weekly' | 'monthly_override'

export interface FarmerProfile {
  id: string
  cooperative_id: string
  user_id: string | null
  full_name: string
  email: string | null
  default_lactating_cows: number
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
  cooperatives?: CoopOption | null
}

export interface FarmerIncomeEntry {
  id: string
  cooperative_id: string
  farmer_id: string
  entry_scope: EntryScope
  week_start: string | null
  week_end: string | null
  year: number
  quarter: number
  month: number
  week_number: number | null
  lactating_cows: number
  milk_volume_liters: number
  price_per_liter: number
  cost_feeds_forage: number
  cost_biologics: number
  cost_labor: number
  cost_other: number
  gross_income: number
  total_costs: number
  net_income: number
  remarks: string | null
  submitted_by: string | null
  updated_by: string | null
  created_at: string
  updated_at: string
  coop_farmers?: { id: string; full_name: string; is_active?: boolean } | null
  cooperatives?: CoopOption | null
}

export interface FarmerMonthlyRecord {
  key: string
  farmerId: string
  farmerName: string
  cooperativeId: string
  cooperativeName: string
  cooperativeShortName: string
  regions: string[]
  year: number
  month: number
  quarter: number
  monthYearLabel: string
  lactatingCows: number
  milkVolumeLiters: number
  pricePerLiter: number
  grossIncome: number
  costFeedsForage: number
  costBiologics: number
  costLabor: number
  costOther: number
  totalCosts: number
  netIncome: number
  marginPct: number | null
  sourceKind: 'weekly_sum' | 'monthly_override'
  weeksCount: number
  overrideEntryId: string | null
  remarks: string | null
  latestUpdatedAt: string
  weeklyEntries: FarmerIncomeEntry[]
}

export interface FarmerIncomeFilter {
  year?: number | null
  month?: number | null
  quarter?: number | null
  weekStart?: string | null
  region?: string | null
  cooperativeId?: string | null
  farmerId?: string | null
  search?: string | null
}

export interface FarmerTrendPoint {
  key: string
  label: string
  grossIncome: number
  totalCosts: number
  netIncome: number
  milkVolumeLiters: number
  lactatingCows: number
  farmersCount: number
  entriesCount: number
}

export interface CoopAggregatedRow {
  cooperativeId: string
  name: string
  shortName: string
  region: string
  regions: string[]
  farmersCount: number
  totalFarmersInCoop: number
  lactatingCows: number
  volumeLiters: number
  weightedPricePerLiter: number | null
  grossIncome: number
  costFeeds: number
  costBiologics: number
  costLabor: number
  costOther: number
  totalCosts: number
  netIncome: number
  avgNetPerFarmer: number | null
  marginPct: number | null
  latestPeriod: string
  latestSortKey: string
}

export interface CostBreakdownItem {
  key: 'feeds' | 'biologics' | 'labor' | 'other'
  label: string
  amount: number
  sharePct: number
  color: string
}

export interface RegionFarmerIncomeRow {
  region: string
  grossIncome: number
  totalCosts: number
  netIncome: number
  volumeLiters: number
  coopCount: number
  farmersCount: number
  sharePct: number
}

export interface ValidatedFarmerIncomeInput {
  entry_scope: EntryScope
  week_start: string | null
  week_end: string | null
  year: number
  quarter: number
  month: number
  week_number: number | null
  lactating_cows: number
  milk_volume_liters: number
  price_per_liter: number
  cost_feeds_forage: number
  cost_biologics: number
  cost_labor: number
  cost_other: number
  remarks: string | null
}

const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const

const MONTH_SHORT_MAP = new Map<number, string>(MONTH_OPTIONS.map(m => [m.value, m.label]))

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100
}

export function formatMonthYear(year: number, month: number): string {
  const mName = MONTH_FULL[month - 1] || String(month)
  return `${mName} ${year}`
}

export function formatShortMonthYear(year: number, month: number): string {
  const mName = MONTH_SHORT_MAP.get(month) || String(month)
  return `${mName} ${year}`
}

export function computeIncomeMetrics(input: {
  milk_volume_liters: number
  price_per_liter: number
  cost_feeds_forage: number
  cost_biologics: number
  cost_labor: number
  cost_other: number
}): { gross_income: number; total_costs: number; net_income: number } {
  const gross = round2(input.milk_volume_liters * input.price_per_liter)
  const costs = round2(
    input.cost_feeds_forage +
    input.cost_biologics +
    input.cost_labor +
    input.cost_other,
  )
  const net = round2(gross - costs)
  return {
    gross_income: gross,
    total_costs: costs,
    net_income: net,
  }
}

function toFiniteNumber(raw: unknown, fallback = 0): number {
  if (raw === null || raw === undefined || raw === '') return fallback
  const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim())
  return Number.isFinite(n) ? n : fallback
}

export function normalizeFarmerIncomeRow(row: Partial<FarmerIncomeEntry> & Record<string, unknown>): FarmerIncomeEntry {
  const milk_volume_liters = round2(Math.max(0, toFiniteNumber(row.milk_volume_liters, 0)))
  const price_per_liter = round2(Math.max(0, toFiniteNumber(row.price_per_liter, 0)))
  const cost_feeds_forage = round2(Math.max(0, toFiniteNumber(row.cost_feeds_forage, 0)))
  const cost_biologics = round2(Math.max(0, toFiniteNumber(row.cost_biologics, 0)))
  const cost_labor = round2(Math.max(0, toFiniteNumber(row.cost_labor, 0)))
  const cost_other = round2(Math.max(0, toFiniteNumber(row.cost_other, 0)))

  const derived = computeIncomeMetrics({
    milk_volume_liters,
    price_per_liter,
    cost_feeds_forage,
    cost_biologics,
    cost_labor,
    cost_other,
  })

  const scope: EntryScope = row.entry_scope === 'monthly_override' ? 'monthly_override' : 'weekly'
  const year = Math.trunc(toFiniteNumber(row.year, 0))
  const month = Math.trunc(toFiniteNumber(row.month, 0))
  const quarter = Math.trunc(toFiniteNumber(row.quarter, month >= 1 && month <= 12 ? Math.ceil(month / 3) : 1))
  const week_number =
    row.week_number === null || row.week_number === undefined
      ? null
      : Math.trunc(toFiniteNumber(row.week_number, 0)) || null

  return {
    id: String(row.id || ''),
    cooperative_id: String(row.cooperative_id || ''),
    farmer_id: String(row.farmer_id || ''),
    entry_scope: scope,
    week_start: row.week_start ? String(row.week_start) : null,
    week_end: row.week_end ? String(row.week_end) : null,
    year,
    quarter,
    month,
    week_number,
    lactating_cows: Math.max(0, Math.trunc(toFiniteNumber(row.lactating_cows, 0))),
    milk_volume_liters,
    price_per_liter,
    cost_feeds_forage,
    cost_biologics,
    cost_labor,
    cost_other,
    gross_income: row.gross_income === null || row.gross_income === undefined ? derived.gross_income : round2(toFiniteNumber(row.gross_income, derived.gross_income)),
    total_costs: row.total_costs === null || row.total_costs === undefined ? derived.total_costs : round2(toFiniteNumber(row.total_costs, derived.total_costs)),
    net_income: row.net_income === null || row.net_income === undefined ? derived.net_income : round2(toFiniteNumber(row.net_income, derived.net_income)),
    remarks: row.remarks ? String(row.remarks) : null,
    submitted_by: row.submitted_by ? String(row.submitted_by) : null,
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
    coop_farmers: (row.coop_farmers as FarmerIncomeEntry['coop_farmers']) ?? null,
    cooperatives: (row.cooperatives as CoopOption | null | undefined) ?? null,
  }
}

export function isMissingFarmerIncomeTableError(message: string): boolean {
  const m = (message || '').toLowerCase()
  const mentionsTable = m.includes('farmer_income_entries') || m.includes('coop_farmers')
  return (
    mentionsTable &&
    (m.includes('does not exist') ||
      m.includes('schema cache') ||
      m.includes('could not find the table') ||
      m.includes('42p01'))
  )
}

function parseNonNegativeField(
  raw: unknown,
  label: string,
  options: { required?: boolean; integerOnly?: boolean; defaultZero?: boolean } = {},
): { value: number; error?: string } {
  const empty = raw === null || raw === undefined || String(raw).trim() === ''
  if (empty) {
    if (options.required) return { value: 0, error: `${label} is required.` }
    return { value: 0 }
  }
  const num = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim())
  if (!Number.isFinite(num)) return { value: 0, error: `${label} must be a valid number.` }
  if (num < 0) return { value: 0, error: `${label} cannot be negative.` }
  if (options.integerOnly && !Number.isInteger(num)) {
    return { value: 0, error: `${label} must be a whole number.` }
  }
  return { value: options.integerOnly ? num : round2(num) }
}

export function validateFarmerIncomeInput(
  payload: Record<string, unknown>,
  allowedScopes: EntryScope[] = ['weekly', 'monthly_override'],
): { ok: true; data: ValidatedFarmerIncomeInput } | { ok: false; error: string } {
  const rawScope = typeof payload.entry_scope === 'string' ? payload.entry_scope.trim() : 'weekly'
  if (rawScope !== 'weekly' && rawScope !== 'monthly_override') {
    return { ok: false, error: 'Entry scope must be either "weekly" or "monthly_override".' }
  }
  if (!allowedScopes.includes(rawScope)) {
    return { ok: false, error: 'You are not allowed to submit this entry scope.' }
  }

  let week_start: string | null = null
  let week_end: string | null = null
  let year = 0
  let month = 0
  let quarter = 1
  let week_number: number | null = null

  if (rawScope === 'weekly') {
    const rawDate = typeof payload.week_start === 'string' ? payload.week_start.trim() : ''
    if (!rawDate) {
      return { ok: false, error: 'Reporting week date is required.' }
    }
    try {
      const meta = normalizeToMonday(rawDate)
      week_start = meta.week_start
      week_end = meta.week_end
      year = meta.year
      month = meta.month
      quarter = meta.quarter
      week_number = meta.week_number
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Invalid reporting week date.' }
    }
  } else {
    const yNum = Number(payload.year)
    const mNum = Number(payload.month)
    if (!Number.isInteger(yNum) || yNum < 2020 || yNum > 2100) {
      return { ok: false, error: 'Year must be a whole number between 2020 and 2100.' }
    }
    if (!Number.isInteger(mNum) || mNum < 1 || mNum > 12) {
      return { ok: false, error: 'Month must be between 1 and 12.' }
    }
    year = yNum
    month = mNum
    quarter = Math.ceil(month / 3)
  }

  const cows = parseNonNegativeField(payload.lactating_cows, 'No. of lactating cows', {
    integerOnly: true,
    defaultZero: true,
  })
  if (cows.error) return { ok: false, error: cows.error }

  const vol = parseNonNegativeField(payload.milk_volume_liters, 'Volume of Milk Delivered (L)', {
    required: true,
  })
  if (vol.error) return { ok: false, error: vol.error }

  const price = parseNonNegativeField(payload.price_per_liter, 'Price/L', {
    required: true,
  })
  if (price.error) return { ok: false, error: price.error }

  const feeds = parseNonNegativeField(payload.cost_feeds_forage, 'Cost of Feeds/Forage')
  if (feeds.error) return { ok: false, error: feeds.error }

  const biologics = parseNonNegativeField(payload.cost_biologics, 'Cost of Biologics')
  if (biologics.error) return { ok: false, error: biologics.error }

  const labor = parseNonNegativeField(payload.cost_labor, 'Cost of Labor')
  if (labor.error) return { ok: false, error: labor.error }

  const other = parseNonNegativeField(payload.cost_other, 'Other Costs')
  if (other.error) return { ok: false, error: other.error }

  const remarksRaw = typeof payload.remarks === 'string' ? payload.remarks.trim() : ''
  if (remarksRaw.length > 1000) {
    return { ok: false, error: 'Remarks cannot exceed 1,000 characters.' }
  }

  return {
    ok: true,
    data: {
      entry_scope: rawScope,
      week_start,
      week_end,
      year,
      quarter,
      month,
      week_number,
      lactating_cows: cows.value,
      milk_volume_liters: vol.value,
      price_per_liter: price.value,
      cost_feeds_forage: feeds.value,
      cost_biologics: biologics.value,
      cost_labor: labor.value,
      cost_other: other.value,
      remarks: remarksRaw || null,
    },
  }
}

/**
 * Rolls up farmer weekly entries and cooperative monthly overrides into the exact
 * 13-column Farmer Monthly Income records.
 *
 * Rules:
 * - Grouped by (farmer_id, year, month).
 * - If a `monthly_override` exists for that farmer/month, it supersedes the weekly rows
 *   (no double-counting) while keeping `weeklyEntries` attached for audit/history.
 * - Otherwise sums weekly rows:
 *   - `lactatingCows`: latest week's count in that month (NOT summed across weeks).
 *   - `milkVolumeLiters`: SUM of weekly volumes.
 *   - `grossIncome`: SUM of weekly gross incomes.
 *   - `pricePerLiter`: weighted average (grossIncome / milkVolumeLiters) so Volume * Price = Gross.
 *   - Cost columns, `totalCosts`, `netIncome`: SUM of weekly values.
 */
export function buildFarmerMonthlyRecords(
  entries: FarmerIncomeEntry[],
  farmers: FarmerProfile[],
  cooperatives: CoopOption[],
): FarmerMonthlyRecord[] {
  const farmerById = new Map(farmers.map(f => [f.id, f]))
  const coopById = new Map(cooperatives.map(c => [c.id, c]))

  type Bucket = {
    farmerId: string
    cooperativeId: string
    year: number
    month: number
    quarter: number
    weekly: FarmerIncomeEntry[]
    override: FarmerIncomeEntry | null
  }

  const buckets = new Map<string, Bucket>()

  for (const raw of entries) {
    const entry = normalizeFarmerIncomeRow(raw as unknown as Record<string, unknown>)
    if (!entry.farmer_id || entry.year < 2000 || entry.month < 1 || entry.month > 12) continue
    const key = `${entry.farmer_id}|${entry.year}|${String(entry.month).padStart(2, '0')}`
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = {
        farmerId: entry.farmer_id,
        cooperativeId: entry.cooperative_id,
        year: entry.year,
        month: entry.month,
        quarter: Math.ceil(entry.month / 3),
        weekly: [],
        override: null,
      }
      buckets.set(key, bucket)
    }
    if (entry.entry_scope === 'monthly_override') {
      if (!bucket.override || entry.updated_at >= bucket.override.updated_at) {
        bucket.override = entry
      }
    } else {
      bucket.weekly.push(entry)
    }
  }

  const results: FarmerMonthlyRecord[] = []

  for (const [key, bucket] of buckets.entries()) {
    const farmer = farmerById.get(bucket.farmerId)
    const coop = coopById.get(bucket.cooperativeId) || farmer?.cooperatives || null
    const farmerName =
      farmer?.full_name ||
      bucket.override?.coop_farmers?.full_name ||
      bucket.weekly[0]?.coop_farmers?.full_name ||
      'Unknown Farmer'
    const cooperativeName = coop?.name || bucket.override?.cooperatives?.name || bucket.weekly[0]?.cooperatives?.name || bucket.cooperativeId
    const cooperativeShortName = coop?.short_name || cooperativeName
    const regions = getCoopRegions(coop)

    const sortedWeekly = [...bucket.weekly].sort((a, b) =>
      (a.week_start || '').localeCompare(b.week_start || ''),
    )

    if (bucket.override) {
      const ov = bucket.override
      const metrics = computeIncomeMetrics({
        milk_volume_liters: ov.milk_volume_liters,
        price_per_liter: ov.price_per_liter,
        cost_feeds_forage: ov.cost_feeds_forage,
        cost_biologics: ov.cost_biologics,
        cost_labor: ov.cost_labor,
        cost_other: ov.cost_other,
      })
      results.push({
        key,
        farmerId: bucket.farmerId,
        farmerName,
        cooperativeId: bucket.cooperativeId,
        cooperativeName,
        cooperativeShortName,
        regions,
        year: bucket.year,
        month: bucket.month,
        quarter: bucket.quarter,
        monthYearLabel: formatMonthYear(bucket.year, bucket.month),
        lactatingCows: ov.lactating_cows,
        milkVolumeLiters: ov.milk_volume_liters,
        pricePerLiter: ov.price_per_liter,
        grossIncome: metrics.gross_income,
        costFeedsForage: ov.cost_feeds_forage,
        costBiologics: ov.cost_biologics,
        costLabor: ov.cost_labor,
        costOther: ov.cost_other,
        totalCosts: metrics.total_costs,
        netIncome: metrics.net_income,
        marginPct: metrics.gross_income > 0 ? round2((metrics.net_income / metrics.gross_income) * 100) : null,
        sourceKind: 'monthly_override',
        weeksCount: sortedWeekly.length,
        overrideEntryId: ov.id,
        remarks: ov.remarks,
        latestUpdatedAt: ov.updated_at || ov.created_at,
        weeklyEntries: sortedWeekly,
      })
      continue
    }

    if (sortedWeekly.length === 0) continue

    let totalVol = 0
    let totalGross = 0
    let totalFeeds = 0
    let totalBiologics = 0
    let totalLabor = 0
    let totalOther = 0
    let latestUpdatedAt = ''
    const remarksParts: string[] = []

    for (const w of sortedWeekly) {
      totalVol += w.milk_volume_liters
      totalGross += w.gross_income
      totalFeeds += w.cost_feeds_forage
      totalBiologics += w.cost_biologics
      totalLabor += w.cost_labor
      totalOther += w.cost_other
      const ts = w.updated_at || w.created_at || ''
      if (ts > latestUpdatedAt) latestUpdatedAt = ts
      if (w.remarks) remarksParts.push(w.remarks)
    }

    const latestWeek = sortedWeekly[sortedWeekly.length - 1]
    const milkVolumeLiters = round2(totalVol)
    const grossIncome = round2(totalGross)
    const costFeedsForage = round2(totalFeeds)
    const costBiologics = round2(totalBiologics)
    const costLabor = round2(totalLabor)
    const costOther = round2(totalOther)
    const totalCosts = round2(costFeedsForage + costBiologics + costLabor + costOther)
    const netIncome = round2(grossIncome - totalCosts)
    const weightedPrice =
      milkVolumeLiters > 0 ? round2(grossIncome / milkVolumeLiters) : latestWeek.price_per_liter

    results.push({
      key,
      farmerId: bucket.farmerId,
      farmerName,
      cooperativeId: bucket.cooperativeId,
      cooperativeName,
      cooperativeShortName,
      regions,
      year: bucket.year,
      month: bucket.month,
      quarter: bucket.quarter,
      monthYearLabel: formatMonthYear(bucket.year, bucket.month),
      lactatingCows: latestWeek.lactating_cows,
      milkVolumeLiters,
      pricePerLiter: weightedPrice,
      grossIncome,
      costFeedsForage,
      costBiologics,
      costLabor,
      costOther,
      totalCosts,
      netIncome,
      marginPct: grossIncome > 0 ? round2((netIncome / grossIncome) * 100) : null,
      sourceKind: 'weekly_sum',
      weeksCount: sortedWeekly.length,
      overrideEntryId: null,
      remarks: remarksParts.length > 0 ? remarksParts.join(' | ') : null,
      latestUpdatedAt,
      weeklyEntries: sortedWeekly,
    })
  }

  return results.sort((a, b) => {
    if (b.year !== a.year) return b.year - a.year
    if (b.month !== a.month) return b.month - a.month
    const cCmp = a.cooperativeName.localeCompare(b.cooperativeName)
    if (cCmp !== 0) return cCmp
    return a.farmerName.localeCompare(b.farmerName)
  })
}

export function filterMonthlyRecords(
  records: FarmerMonthlyRecord[],
  filter: FarmerIncomeFilter,
): FarmerMonthlyRecord[] {
  const search = (filter.search || '').trim().toLowerCase()
  const regionFilter = (filter.region || '').trim()
  const coopFilter = (filter.cooperativeId || '').trim()
  const farmerFilter = (filter.farmerId || '').trim()

  return records.filter(r => {
    if (filter.year !== null && filter.year !== undefined && r.year !== filter.year) return false
    if (filter.quarter !== null && filter.quarter !== undefined && r.quarter !== filter.quarter) return false
    if (filter.month !== null && filter.month !== undefined && r.month !== filter.month) return false
    if (coopFilter && r.cooperativeId !== coopFilter) return false
    if (farmerFilter && r.farmerId !== farmerFilter) return false
    if (regionFilter && !r.regions.includes(regionFilter)) return false
    if (search) {
      const hay = `${r.farmerName} ${r.cooperativeName} ${r.cooperativeShortName} ${r.regions.join(' ')} ${r.remarks || ''}`.toLowerCase()
      if (!hay.includes(search)) return false
    }
    return true
  })
}

export function filterWeeklyEntries(
  entries: FarmerIncomeEntry[],
  filter: FarmerIncomeFilter,
  farmersById?: Map<string, FarmerProfile>,
  coopsById?: Map<string, CoopOption>,
): FarmerIncomeEntry[] {
  const search = (filter.search || '').trim().toLowerCase()
  const regionFilter = (filter.region || '').trim()
  const coopFilter = (filter.cooperativeId || '').trim()
  const farmerFilter = (filter.farmerId || '').trim()
  const weekFilter = (filter.weekStart || '').trim()

  return entries.filter(e => {
    if (e.entry_scope !== 'weekly') return false
    if (filter.year !== null && filter.year !== undefined && e.year !== filter.year) return false
    if (filter.quarter !== null && filter.quarter !== undefined && e.quarter !== filter.quarter) return false
    if (filter.month !== null && filter.month !== undefined && e.month !== filter.month) return false
    if (weekFilter && e.week_start !== weekFilter) return false
    if (coopFilter && e.cooperative_id !== coopFilter) return false
    if (farmerFilter && e.farmer_id !== farmerFilter) return false
    const coop = coopsById?.get(e.cooperative_id) || e.cooperatives || null
    const regions = getCoopRegions(coop)
    if (regionFilter && !regions.includes(regionFilter)) return false
    if (search) {
      const farmerName = farmersById?.get(e.farmer_id)?.full_name || e.coop_farmers?.full_name || ''
      const coopName = coop?.name || ''
      const coopShort = coop?.short_name || ''
      const hay = `${farmerName} ${coopName} ${coopShort} ${regions.join(' ')} ${e.remarks || ''}`.toLowerCase()
      if (!hay.includes(search)) return false
    }
    return true
  })
}

export function aggregateFarmerIncomeSeries(
  weeklyEntries: FarmerIncomeEntry[],
  monthlyRecords: FarmerMonthlyRecord[],
  granularity: IncomeGranularity,
  filter: FarmerIncomeFilter,
): FarmerTrendPoint[] {
  type Acc = {
    key: string
    label: string
    grossIncome: number
    totalCosts: number
    netIncome: number
    milkVolumeLiters: number
    farmerCows: Map<string, number>
    entriesCount: number
  }
  const map = new Map<string, Acc>()

  const getOrCreate = (key: string, label: string): Acc => {
    let acc = map.get(key)
    if (!acc) {
      acc = {
        key,
        label,
        grossIncome: 0,
        totalCosts: 0,
        netIncome: 0,
        milkVolumeLiters: 0,
        farmerCows: new Map(),
        entriesCount: 0,
      }
      map.set(key, acc)
    }
    return acc
  }

  if (granularity === 'weekly') {
    for (const w of weeklyEntries) {
      if (w.entry_scope !== 'weekly' || !w.week_start) continue
      const label = w.week_number ? `W${String(w.week_number).padStart(2, '0')}` : w.week_start.slice(5)
      const acc = getOrCreate(w.week_start, label)
      acc.grossIncome += w.gross_income
      acc.totalCosts += w.total_costs
      acc.netIncome += w.net_income
      acc.milkVolumeLiters += w.milk_volume_liters
      acc.farmerCows.set(w.farmer_id, w.lactating_cows)
      acc.entriesCount += 1
    }
    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(acc => ({
        key: acc.key,
        label: acc.label,
        grossIncome: round2(acc.grossIncome),
        totalCosts: round2(acc.totalCosts),
        netIncome: round2(acc.netIncome),
        milkVolumeLiters: round2(acc.milkVolumeLiters),
        lactatingCows: Array.from(acc.farmerCows.values()).reduce((s, v) => s + v, 0),
        farmersCount: acc.farmerCows.size,
        entriesCount: acc.entriesCount,
      }))
  }

  if (granularity === 'monthly') {
    for (const m of MONTH_OPTIONS) {
      const k = String(m.value).padStart(2, '0')
      getOrCreate(k, m.label)
    }
    for (const r of monthlyRecords) {
      const k = String(r.month).padStart(2, '0')
      const acc = getOrCreate(k, MONTH_SHORT_MAP.get(r.month) || k)
      acc.grossIncome += r.grossIncome
      acc.totalCosts += r.totalCosts
      acc.netIncome += r.netIncome
      acc.milkVolumeLiters += r.milkVolumeLiters
      acc.farmerCows.set(r.farmerId, r.lactatingCows)
      acc.entriesCount += 1
    }
    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(acc => ({
        key: acc.key,
        label: acc.label,
        grossIncome: round2(acc.grossIncome),
        totalCosts: round2(acc.totalCosts),
        netIncome: round2(acc.netIncome),
        milkVolumeLiters: round2(acc.milkVolumeLiters),
        lactatingCows: Array.from(acc.farmerCows.values()).reduce((s, v) => s + v, 0),
        farmersCount: acc.farmerCows.size,
        entriesCount: acc.entriesCount,
      }))
  }

  if (granularity === 'quarterly') {
    for (let q = 1; q <= 4; q++) {
      getOrCreate(`Q${q}`, `Q${q}`)
    }
    for (const r of monthlyRecords) {
      const k = `Q${r.quarter}`
      const acc = getOrCreate(k, k)
      acc.grossIncome += r.grossIncome
      acc.totalCosts += r.totalCosts
      acc.netIncome += r.netIncome
      acc.milkVolumeLiters += r.milkVolumeLiters
      acc.farmerCows.set(r.farmerId, r.lactatingCows)
      acc.entriesCount += 1
    }
    return Array.from(map.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .map(acc => ({
        key: acc.key,
        label: acc.label,
        grossIncome: round2(acc.grossIncome),
        totalCosts: round2(acc.totalCosts),
        netIncome: round2(acc.netIncome),
        milkVolumeLiters: round2(acc.milkVolumeLiters),
        lactatingCows: Array.from(acc.farmerCows.values()).reduce((s, v) => s + v, 0),
        farmersCount: acc.farmerCows.size,
        entriesCount: acc.entriesCount,
      }))
  }

  // Yearly
  if (filter.year) {
    getOrCreate(String(filter.year), String(filter.year))
  }
  const latestByFarmerYear = new Map<string, { sortKey: number; cows: number }>()
  for (const r of monthlyRecords) {
    const k = String(r.year)
    const acc = getOrCreate(k, k)
    acc.grossIncome += r.grossIncome
    acc.totalCosts += r.totalCosts
    acc.netIncome += r.netIncome
    acc.milkVolumeLiters += r.milkVolumeLiters
    const fyKey = `${r.year}|${r.farmerId}`
    const sortKey = r.year * 100 + r.month
    const prev = latestByFarmerYear.get(fyKey)
    if (!prev || sortKey >= prev.sortKey) {
      latestByFarmerYear.set(fyKey, { sortKey, cows: r.lactatingCows })
      acc.farmerCows.set(r.farmerId, r.lactatingCows)
    }
    acc.entriesCount += 1
  }
  return Array.from(map.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(acc => ({
      key: acc.key,
      label: acc.label,
      grossIncome: round2(acc.grossIncome),
      totalCosts: round2(acc.totalCosts),
      netIncome: round2(acc.netIncome),
      milkVolumeLiters: round2(acc.milkVolumeLiters),
      lactatingCows: Array.from(acc.farmerCows.values()).reduce((s, v) => s + v, 0),
      farmersCount: acc.farmerCows.size,
      entriesCount: acc.entriesCount,
    }))
}

/**
 * Computes headline KPIs across filtered FarmerMonthlyRecords.
 * Uses each farmer's latest month's cow count in the filtered window so cows are
 * NOT double-counted across multiple months, while summing across distinct farmers.
 */
export function computeHeadlineKpis(monthlyRecords: FarmerMonthlyRecord[]) {
  let grossIncome = 0
  let totalCosts = 0
  let netIncome = 0
  let volumeLiters = 0
  let costFeeds = 0
  let costBiologics = 0
  let costLabor = 0
  let costOther = 0
  const latestCowByFarmer = new Map<string, { sortKey: number; cows: number }>()
  const coopSet = new Set<string>()

  for (const r of monthlyRecords) {
    grossIncome += r.grossIncome
    totalCosts += r.totalCosts
    netIncome += r.netIncome
    volumeLiters += r.milkVolumeLiters
    costFeeds += r.costFeedsForage
    costBiologics += r.costBiologics
    costLabor += r.costLabor
    costOther += r.costOther
    coopSet.add(r.cooperativeId)

    const sortKey = r.year * 100 + r.month
    const prev = latestCowByFarmer.get(r.farmerId)
    if (!prev || sortKey >= prev.sortKey) {
      latestCowByFarmer.set(r.farmerId, { sortKey, cows: r.lactatingCows })
    }
  }

  grossIncome = round2(grossIncome)
  totalCosts = round2(totalCosts)
  netIncome = round2(netIncome)
  volumeLiters = round2(volumeLiters)
  const farmersCount = latestCowByFarmer.size
  const lactatingCows = Array.from(latestCowByFarmer.values()).reduce((s, v) => s + v.cows, 0)
  const weightedPricePerLiter = volumeLiters > 0 ? round2(grossIncome / volumeLiters) : null
  const avgNetPerFarmer = farmersCount > 0 ? round2(netIncome / farmersCount) : null
  const marginPct = grossIncome > 0 ? round2((netIncome / grossIncome) * 100) : null
  const costRatioPct = grossIncome > 0 ? round2((totalCosts / grossIncome) * 100) : null

  return {
    grossIncome,
    totalCosts,
    netIncome,
    volumeLiters,
    costFeeds: round2(costFeeds),
    costBiologics: round2(costBiologics),
    costLabor: round2(costLabor),
    costOther: round2(costOther),
    farmersCount,
    coopsCount: coopSet.size,
    lactatingCows,
    weightedPricePerLiter,
    avgNetPerFarmer,
    marginPct,
    costRatioPct,
  }
}

export function summarizeByCooperativeFromMonthly(
  monthlyRecords: FarmerMonthlyRecord[],
  cooperatives: CoopOption[],
  farmers: FarmerProfile[],
): CoopAggregatedRow[] {
  const coopById = new Map(cooperatives.map(c => [c.id, c]))
  const totalFarmersByCoop = new Map<string, number>()
  for (const f of farmers) {
    if (!f.is_active) continue
    totalFarmersByCoop.set(f.cooperative_id, (totalFarmersByCoop.get(f.cooperative_id) || 0) + 1)
  }

  type Acc = {
    cooperativeId: string
    name: string
    shortName: string
    regions: string[]
    latestCowByFarmer: Map<string, { sortKey: number; cows: number }>
    volumeLiters: number
    grossIncome: number
    costFeeds: number
    costBiologics: number
    costLabor: number
    costOther: number
    totalCosts: number
    netIncome: number
    latestSortKey: string
    latestPeriod: string
  }

  const map = new Map<string, Acc>()

  for (const r of monthlyRecords) {
    let acc = map.get(r.cooperativeId)
    if (!acc) {
      const coop = coopById.get(r.cooperativeId)
      const regions = coop ? getCoopRegions(coop) : r.regions
      acc = {
        cooperativeId: r.cooperativeId,
        name: coop?.name || r.cooperativeName,
        shortName: coop?.short_name || r.cooperativeShortName,
        regions,
        latestCowByFarmer: new Map(),
        volumeLiters: 0,
        grossIncome: 0,
        costFeeds: 0,
        costBiologics: 0,
        costLabor: 0,
        costOther: 0,
        totalCosts: 0,
        netIncome: 0,
        latestSortKey: '',
        latestPeriod: '',
      }
      map.set(r.cooperativeId, acc)
    }

    const sortNum = r.year * 100 + r.month
    const prev = acc.latestCowByFarmer.get(r.farmerId)
    if (!prev || sortNum >= prev.sortKey) {
      acc.latestCowByFarmer.set(r.farmerId, { sortKey: sortNum, cows: r.lactatingCows })
    }
    acc.volumeLiters += r.milkVolumeLiters
    acc.grossIncome += r.grossIncome
    acc.costFeeds += r.costFeedsForage
    acc.costBiologics += r.costBiologics
    acc.costLabor += r.costLabor
    acc.costOther += r.costOther
    acc.totalCosts += r.totalCosts
    acc.netIncome += r.netIncome

    const sortStr = `${r.year}-${String(r.month).padStart(2, '0')}`
    if (sortStr > acc.latestSortKey) {
      acc.latestSortKey = sortStr
      acc.latestPeriod = formatShortMonthYear(r.year, r.month)
    }
  }

  return Array.from(map.values())
    .map(acc => {
      const farmersCount = acc.latestCowByFarmer.size
      const lactatingCows = Array.from(acc.latestCowByFarmer.values()).reduce((s, v) => s + v.cows, 0)
      const volumeLiters = round2(acc.volumeLiters)
      const grossIncome = round2(acc.grossIncome)
      const totalCosts = round2(acc.totalCosts)
      const netIncome = round2(acc.netIncome)
      return {
        cooperativeId: acc.cooperativeId,
        name: acc.name,
        shortName: acc.shortName,
        region: acc.regions.join(', '),
        regions: acc.regions,
        farmersCount,
        totalFarmersInCoop: totalFarmersByCoop.get(acc.cooperativeId) || 0,
        lactatingCows,
        volumeLiters,
        weightedPricePerLiter: volumeLiters > 0 ? round2(grossIncome / volumeLiters) : null,
        grossIncome,
        costFeeds: round2(acc.costFeeds),
        costBiologics: round2(acc.costBiologics),
        costLabor: round2(acc.costLabor),
        costOther: round2(acc.costOther),
        totalCosts,
        netIncome,
        avgNetPerFarmer: farmersCount > 0 ? round2(netIncome / farmersCount) : null,
        marginPct: grossIncome > 0 ? round2((netIncome / grossIncome) * 100) : null,
        latestPeriod: acc.latestPeriod,
        latestSortKey: acc.latestSortKey,
      }
    })
    .sort((a, b) => b.netIncome - a.netIncome)
}

export function summarizeCostBreakdown(monthlyRecords: FarmerMonthlyRecord[]): CostBreakdownItem[] {
  let feeds = 0
  let biologics = 0
  let labor = 0
  let other = 0
  for (const r of monthlyRecords) {
    feeds += r.costFeedsForage
    biologics += r.costBiologics
    labor += r.costLabor
    other += r.costOther
  }
  const total = feeds + biologics + labor + other
  const items: Array<{ key: CostBreakdownItem['key']; label: string; amount: number; color: string }> = [
    { key: 'feeds', label: 'Feeds / Forage', amount: round2(feeds), color: '#162d55' },
    { key: 'biologics', label: 'Biologics', amount: round2(biologics), color: '#0ea5e9' },
    { key: 'labor', label: 'Labor', amount: round2(labor), color: '#f5a623' },
    { key: 'other', label: 'Other Costs', amount: round2(other), color: '#7c3aed' },
  ]
  return items.map(it => ({
    ...it,
    sharePct: total > 0 ? round2((it.amount / total) * 100) : 0,
  }))
}

export function summarizeFarmerIncomeByRegion(
  monthlyRecords: FarmerMonthlyRecord[],
  cooperatives: CoopOption[],
): RegionFarmerIncomeRow[] {
  const coopById = new Map(cooperatives.map(c => [c.id, c]))
  type Acc = {
    gross: number
    costs: number
    net: number
    vol: number
    coops: Set<string>
    farmers: Set<string>
  }
  const map = new Map<string, Acc>()
  let totalGross = 0

  for (const r of monthlyRecords) {
    const coop = coopById.get(r.cooperativeId)
    const regions = coop ? getCoopRegions(coop) : r.regions
    const split = regions.length > 0 ? regions.length : 1
    totalGross += r.grossIncome

    for (const reg of regions.length > 0 ? regions : ['Unassigned']) {
      let acc = map.get(reg)
      if (!acc) {
        acc = { gross: 0, costs: 0, net: 0, vol: 0, coops: new Set(), farmers: new Set() }
        map.set(reg, acc)
      }
      acc.gross += r.grossIncome / split
      acc.costs += r.totalCosts / split
      acc.net += r.netIncome / split
      acc.vol += r.milkVolumeLiters / split
      acc.coops.add(r.cooperativeId)
      acc.farmers.add(r.farmerId)
    }
  }

  const ordered = sortRegions(map.keys())
  return ordered
    .map(reg => {
      const acc = map.get(reg)!
      const grossIncome = round2(acc.gross)
      return {
        region: reg,
        grossIncome,
        totalCosts: round2(acc.costs),
        netIncome: round2(acc.net),
        volumeLiters: round2(acc.vol),
        coopCount: acc.coops.size,
        farmersCount: acc.farmers.size,
        sharePct: totalGross > 0 ? round2((grossIncome / totalGross) * 100) : 0,
      }
    })
    .sort((a, b) => b.netIncome - a.netIncome)
}

export function findUnsubmittedFarmers(
  farmers: FarmerProfile[],
  entries: FarmerIncomeEntry[],
  period: { year: number; month?: number | null; weekStart?: string | null },
): FarmerProfile[] {
  const submitted = new Set<string>()
  for (const e of entries) {
    if (period.weekStart) {
      if (e.entry_scope === 'weekly' && e.week_start === period.weekStart) {
        submitted.add(e.farmer_id)
      }
    } else if (period.month) {
      if (e.year === period.year && e.month === period.month) {
        submitted.add(e.farmer_id)
      }
    } else {
      if (e.year === period.year) {
        submitted.add(e.farmer_id)
      }
    }
  }
  return farmers
    .filter(f => f.is_active && !submitted.has(f.id))
    .sort((a, b) => a.full_name.localeCompare(b.full_name))
}

export function findUnsubmittedCoops(
  cooperatives: CoopOption[],
  monthlyRecords: FarmerMonthlyRecord[],
): CoopOption[] {
  const submitted = new Set(monthlyRecords.map(r => r.cooperativeId))
  return cooperatives
    .filter(c => c.is_active !== false && !submitted.has(c.id))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export const FARMER_MONTHLY_EXCEL_HEADERS = [
  'Month and Year',
  'Name of Farmer',
  'Name of Cooperative/Enterprise',
  'No. of lactating cows',
  'Volume of Milk Delivered (L)',
  'Price/L',
  'Gross Income',
  'Cost of Feeds/Forage',
  'Cost of Biologics',
  'Cost of Labor',
  'Other Costs',
  'Total Costs',
  'Net Income',
  'Region(s)',
  'Source',
] as const

export interface ExcelCellSpec {
  v: string | number
  f?: string
}

/**
 * Produces Sheet 1 rows matching the boss's exact 13 columns (+ Region & Source)
 * with live Excel formulas for Gross Income, Total Costs, and Net Income.
 */
export function farmerMonthlyToExcelData(records: FarmerMonthlyRecord[]): ExcelCellSpec[][] {
  const header: ExcelCellSpec[] = FARMER_MONTHLY_EXCEL_HEADERS.map(h => ({ v: h }))
  const rows: ExcelCellSpec[][] = records.map((r, idx) => {
    const excelRow = idx + 2 // 1-indexed header is row 1
    return [
      { v: r.monthYearLabel },
      { v: r.farmerName },
      { v: r.cooperativeName },
      { v: r.lactatingCows },
      { v: r.milkVolumeLiters },
      { v: r.pricePerLiter },
      { v: r.grossIncome, f: `E${excelRow}*F${excelRow}` },
      { v: r.costFeedsForage },
      { v: r.costBiologics },
      { v: r.costLabor },
      { v: r.costOther },
      { v: r.totalCosts, f: `SUM(H${excelRow}:K${excelRow})` },
      { v: r.netIncome, f: `G${excelRow}-L${excelRow}` },
      { v: r.regions.join(', ') },
      { v: r.sourceKind === 'monthly_override' ? 'Coop Monthly' : `From Weekly (${r.weeksCount} wk)` },
    ]
  })
  return [header, ...rows]
}

export function coopSummaryFromFarmersToMatrix(rows: CoopAggregatedRow[]): Array<Array<string | number>> {
  const header = [
    'Cooperative / Enterprise',
    'Region(s)',
    'Active Farmers',
    'Total Registered Farmers',
    'No. of Lactating Cows',
    'Volume of Milk Delivered (L)',
    'Weighted Avg Price/L',
    'Gross Income (₱)',
    'Cost of Feeds/Forage (₱)',
    'Cost of Biologics (₱)',
    'Cost of Labor (₱)',
    'Other Costs (₱)',
    'Total Costs (₱)',
    'Net Income (₱)',
    'Avg Net / Farmer (₱)',
    'Net Margin (%)',
    'Latest Period',
  ]
  const body = rows.map(r => [
    r.name,
    r.regions.join(', '),
    r.farmersCount,
    r.totalFarmersInCoop,
    r.lactatingCows,
    r.volumeLiters,
    r.weightedPricePerLiter ?? 0,
    r.grossIncome,
    r.costFeeds,
    r.costBiologics,
    r.costLabor,
    r.costOther,
    r.totalCosts,
    r.netIncome,
    r.avgNetPerFarmer ?? 0,
    r.marginPct ?? 0,
    r.latestPeriod || '—',
  ])
  return [header, ...body]
}

export function weeklyFarmerEntriesToMatrix(
  entries: FarmerIncomeEntry[],
  farmersById: Map<string, FarmerProfile>,
  coopsById: Map<string, CoopOption>,
): Array<Array<string | number>> {
  const header = [
    'Week Start',
    'Week End',
    'Month and Year',
    'ISO Week',
    'Name of Farmer',
    'Name of Cooperative/Enterprise',
    'Region(s)',
    'No. of lactating cows',
    'Volume of Milk Delivered (L)',
    'Price/L',
    'Gross Income',
    'Cost of Feeds/Forage',
    'Cost of Biologics',
    'Cost of Labor',
    'Other Costs',
    'Total Costs',
    'Net Income',
    'Remarks',
  ]
  const body = entries.map(e => {
    const farmer = farmersById.get(e.farmer_id)
    const coop = coopsById.get(e.cooperative_id) || e.cooperatives || null
    return [
      e.week_start || '',
      e.week_end || '',
      formatMonthYear(e.year, e.month),
      e.week_number ?? '',
      farmer?.full_name || e.coop_farmers?.full_name || 'Unknown Farmer',
      coop?.name || e.cooperatives?.name || e.cooperative_id,
      getCoopRegions(coop).join(', '),
      e.lactating_cows,
      e.milk_volume_liters,
      e.price_per_liter,
      e.gross_income,
      e.cost_feeds_forage,
      e.cost_biologics,
      e.cost_labor,
      e.cost_other,
      e.total_costs,
      e.net_income,
      e.remarks || '',
    ]
  })
  return [header, ...body]
}

export function formatSignedPhp(value: number): string {
  if (value < 0) return `-${formatPhp(Math.abs(value))}`
  return formatPhp(value)
}

export function formatPercent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  return `${value.toFixed(digits)}%`
}
