/**
 * Pure Cooperative Weekly Income Engine.
 * Zero React or Supabase dependencies so it can be unit-tested with node:test.
 */

export type IncomeGranularity = 'weekly' | 'monthly' | 'quarterly' | 'yearly'

export interface CoopOption {
  id: string
  name: string
  short_name: string | null
  region: string | null
  regions?: string[]
  is_active: boolean | null
}

export interface CoopIncomeRecord {
  id: string
  cooperative_id: string
  week_start: string
  week_end: string
  year: number
  quarter: number
  month: number
  week_number: number
  estimated_income: number
  mfp_income: number | null
  other_income: number | null
  active_farmers: number | null
  milk_volume_liters: number | null
  remarks: string | null
  submitted_by: string | null
  created_at: string
  updated_at: string
  cooperatives?: CoopOption | null
}

export interface WeekMetadata {
  week_start: string
  week_end: string
  year: number
  quarter: number
  month: number
  week_number: number
}

export interface CoopIncomeFilter {
  year?: number | null // null = all years (used in Yearly mode)
  month?: number | null // 1..12
  quarter?: number | null // 1..4
  weekStart?: string | null // YYYY-MM-DD
  region?: string | null
  cooperativeId?: string | null
  search?: string | null
}

export interface IncomeTrendPoint {
  key: string
  label: string
  estimatedIncome: number
  mfpIncome: number
  otherIncome: number
  milkVolumeLiters: number
  activeFarmersTotal: number
  avgPerFarmer: number | null
  reportingCoops: number
  avgPerCoop: number
  entriesCount: number
}

export interface CoopIncomeSummaryRow {
  cooperativeId: string
  name: string
  shortName: string
  region: string
  regions: string[]
  totalIncome: number
  mfpIncome: number
  otherIncome: number
  avgWeeklyIncome: number
  weeksSubmitted: number
  avgActiveFarmers: number | null
  estIncomePerFarmer: number | null
  totalMilkVolume: number
  avgPricePerLiter: number | null
  latestWeekStart: string
  latestUpdatedAt: string
}

export interface RegionIncomeSummaryRow {
  region: string
  totalIncome: number
  coopCount: number
  entriesCount: number
  milkVolumeLiters: number
  sharePct: number
}

export interface PeriodComparison {
  current: number
  previous: number
  deltaPct: number | null
  label: string
}

export interface ValidatedCoopIncomeInput {
  week_start: string
  week_end: string
  year: number
  quarter: number
  month: number
  week_number: number
  estimated_income: number
  mfp_income: number | null
  other_income: number | null
  active_farmers: number | null
  milk_volume_liters: number | null
  remarks: string | null
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const
export const MONTH_OPTIONS = MONTH_SHORT.map((label, idx) => ({ value: idx + 1, label }))

export const QUARTER_OPTIONS = [
  { value: 1, label: 'Q1 (Jan–Mar)' },
  { value: 2, label: 'Q2 (Apr–Jun)' },
  { value: 3, label: 'Q3 (Jul–Sep)' },
  { value: 4, label: 'Q4 (Oct–Dec)' },
] as const

const CANONICAL_REGION_ORDER = [
  'CAR', 'I', 'II', 'III', 'IV-A', 'IV-B', 'V',
  'NCR', 'VI', 'VII', 'NIR', 'VIII', 'IX', 'X',
  'XI', 'XII', 'CARAGA', 'BARMM',
] as const

const REGION_ORDER_INDEX = new Map<string, number>(
  CANONICAL_REGION_ORDER.map((r, i) => [r, i]),
)

export function normalizeRegionLabel(raw: string | null | undefined): string {
  if (!raw) return ''
  let s = String(raw).trim()
  if (!s) return ''
  s = s.replace(/^region\s+/i, '').trim()
  const upper = s.toUpperCase().replace(/\s+/g, '')
  if (!upper || upper === 'UNASSIGNED' || upper === 'N/A' || upper === '-') return ''
  if (upper === 'IVA' || upper === 'IV-A' || upper === 'CALABARZON') return 'IV-A'
  if (upper === 'IVB' || upper === 'IV-B' || upper === 'MIMAROPA') return 'IV-B'
  if (REGION_ORDER_INDEX.has(upper)) return upper
  return s.toUpperCase()
}

export function sortRegions(regions: Iterable<string>): string[] {
  const unique = new Set<string>()
  for (const r of regions) {
    const trimmed = String(r).trim()
    if (trimmed) unique.add(trimmed)
  }
  return Array.from(unique).sort((a, b) => {
    if (a === 'Unassigned' && b !== 'Unassigned') return 1
    if (b === 'Unassigned' && a !== 'Unassigned') return -1
    const ia = REGION_ORDER_INDEX.get(a)
    const ib = REGION_ORDER_INDEX.get(b)
    if (ia !== undefined && ib !== undefined) return ia - ib
    if (ia !== undefined) return -1
    if (ib !== undefined) return 1
    return a.localeCompare(b)
  })
}

export function getCoopRegions(coop?: CoopOption | null): string[] {
  if (coop?.regions && coop.regions.length > 0) {
    const cleaned = coop.regions.map(r => normalizeRegionLabel(r)).filter(Boolean)
    if (cleaned.length > 0) return sortRegions(cleaned)
  }
  if (coop?.region) {
    const parts = coop.region
      .split(',')
      .map(p => normalizeRegionLabel(p))
      .filter(Boolean)
    if (parts.length > 0) return sortRegions(parts)
  }
  return ['Unassigned']
}

export function enrichCooperativesWithRegions(
  cooperatives: CoopOption[],
  links: Array<{ supplier_id?: string | null; region?: string | null }>,
): CoopOption[] {
  const regionMap = new Map<string, Set<string>>()

  const addRegion = (coopId: string, raw: string | null | undefined) => {
    if (!raw) return
    for (const part of String(raw).split(',')) {
      const norm = normalizeRegionLabel(part)
      if (!norm) continue
      let set = regionMap.get(coopId)
      if (!set) {
        set = new Set<string>()
        regionMap.set(coopId, set)
      }
      set.add(norm)
    }
  }

  for (const c of cooperatives) {
    if (c.regions && c.regions.length > 0) {
      for (const r of c.regions) addRegion(c.id, r)
    }
    addRegion(c.id, c.region)
  }

  for (const link of links) {
    const sid = link.supplier_id ? String(link.supplier_id).trim() : ''
    if (!sid) continue
    addRegion(sid, link.region)
  }

  return cooperatives.map(c => {
    const set = regionMap.get(c.id)
    const regions = set && set.size > 0 ? sortRegions(set) : []
    return {
      ...c,
      regions,
      region: regions.length > 0 ? regions.join(', ') : null,
    }
  })
}

export function enrichIncomeRecordsWithCooperatives(
  records: CoopIncomeRecord[],
  enrichedCoops: CoopOption[],
): CoopIncomeRecord[] {
  const byId = new Map(enrichedCoops.map(c => [c.id, c]))
  return records.map(r => {
    const match = byId.get(r.cooperative_id)
    return match ? { ...r, cooperatives: match } : r
  })
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function parseUtcDate(iso: string): Date {
  const m = ISO_DATE_RE.exec(iso.trim())
  if (!m) {
    throw new Error(`Invalid date format "${iso}". Use YYYY-MM-DD.`)
  }
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== mo - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new Error(`Invalid calendar date "${iso}".`)
  }
  return dt
}

function formatUtcIso(dt: Date): string {
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function shiftIsoDays(iso: string, days: number): string {
  const dt = parseUtcDate(iso)
  dt.setUTCDate(dt.getUTCDate() + days)
  return formatUtcIso(dt)
}

/** ISO-8601 week number (1..53) computed purely in UTC. */
function isoWeekNumber(utcDate: Date): number {
  const target = new Date(Date.UTC(utcDate.getUTCFullYear(), utcDate.getUTCMonth(), utcDate.getUTCDate()))
  const dayNum = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
}

/**
 * Normalizes any YYYY-MM-DD date to its Monday–Sunday reporting week.
 * Year, month, and quarter are consistently derived from `week_start` (Monday)
 * so weekly, monthly, quarterly, and yearly totals always sum identically.
 */
export function normalizeToMonday(dateStr: string): WeekMetadata {
  const dt = parseUtcDate(dateStr)
  const dow = dt.getUTCDay() // 0=Sun, 1=Mon..6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow
  const monday = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate() + offsetToMonday))
  const sunday = new Date(Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate() + 6))

  const year = monday.getUTCFullYear()
  const month = monday.getUTCMonth() + 1
  const quarter = Math.ceil(month / 3)
  const week_number = isoWeekNumber(monday)

  return {
    week_start: formatUtcIso(monday),
    week_end: formatUtcIso(sunday),
    year,
    quarter,
    month,
    week_number,
  }
}

export function getCurrentManilaDateIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function getCurrentManilaWeekStart(now: Date = new Date()): string {
  return normalizeToMonday(getCurrentManilaDateIso(now)).week_start
}

export function formatShortDate(iso: string): string {
  if (!ISO_DATE_RE.test(iso)) return iso
  const dt = parseUtcDate(iso)
  const m = MONTH_SHORT[dt.getUTCMonth()]
  const d = dt.getUTCDate()
  return `${m} ${d}`
}

export function formatWeekRange(weekStart: string, weekEnd: string, weekNumber?: number): string {
  if (!ISO_DATE_RE.test(weekStart) || !ISO_DATE_RE.test(weekEnd)) return weekStart
  const s = parseUtcDate(weekStart)
  const e = parseUtcDate(weekEnd)
  const sameYear = s.getUTCFullYear() === e.getUTCFullYear()
  const startLabel = `${MONTH_SHORT[s.getUTCMonth()]} ${s.getUTCDate()}${sameYear ? '' : `, ${s.getUTCFullYear()}`}`
  const endLabel = `${MONTH_SHORT[e.getUTCMonth()]} ${e.getUTCDate()}, ${e.getUTCFullYear()}`
  const prefix = weekNumber ? `W${String(weekNumber).padStart(2, '0')} · ` : ''
  return `${prefix}${startLabel} – ${endLabel}`
}

function parseOptionalNonNegative(
  raw: unknown,
  fieldLabel: string,
  integerOnly = false,
): { value: number | null; error?: string } {
  if (raw === null || raw === undefined || raw === '') return { value: null }
  const num = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim())
  if (!Number.isFinite(num)) return { value: null, error: `${fieldLabel} must be a valid number.` }
  if (num < 0) return { value: null, error: `${fieldLabel} cannot be negative.` }
  if (integerOnly && !Number.isInteger(num)) {
    return { value: null, error: `${fieldLabel} must be a whole number.` }
  }
  return { value: integerOnly ? num : Math.round(num * 100) / 100 }
}

export function validateCoopIncomeInput(payload: Record<string, unknown>):
  | { ok: true; data: ValidatedCoopIncomeInput }
  | { ok: false; error: string } {
  const rawDate = typeof payload.week_start === 'string' ? payload.week_start.trim() : ''
  if (!rawDate) {
    return { ok: false, error: 'Reporting week date is required.' }
  }

  let week: WeekMetadata
  try {
    week = normalizeToMonday(rawDate)
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Invalid reporting week.' }
  }

  const est = parseOptionalNonNegative(payload.estimated_income, 'Estimated Income')
  if (est.error) return { ok: false, error: est.error }
  if (est.value === null) return { ok: false, error: 'Estimated Income (₱) is required.' }

  const mfp = parseOptionalNonNegative(payload.mfp_income, 'MFP Income')
  if (mfp.error) return { ok: false, error: mfp.error }

  const other = parseOptionalNonNegative(payload.other_income, 'Other / Commercial Income')
  if (other.error) return { ok: false, error: other.error }

  const farmers = parseOptionalNonNegative(payload.active_farmers, 'Active Farmers', true)
  if (farmers.error) return { ok: false, error: farmers.error }

  const volume = parseOptionalNonNegative(payload.milk_volume_liters, 'Milk Volume (L)')
  if (volume.error) return { ok: false, error: volume.error }

  const remarksRaw = typeof payload.remarks === 'string' ? payload.remarks.trim() : ''
  if (remarksRaw.length > 1000) {
    return { ok: false, error: 'Remarks cannot exceed 1,000 characters.' }
  }

  return {
    ok: true,
    data: {
      ...week,
      estimated_income: est.value,
      mfp_income: mfp.value,
      other_income: other.value,
      active_farmers: farmers.value,
      milk_volume_liters: volume.value,
      remarks: remarksRaw || null,
    },
  }
}

export function normalizeIncomeRow(raw: CoopIncomeRecord): CoopIncomeRecord {
  return {
    ...raw,
    year: Number(raw.year),
    quarter: Number(raw.quarter),
    month: Number(raw.month),
    week_number: Number(raw.week_number),
    estimated_income: Number(raw.estimated_income) || 0,
    mfp_income: raw.mfp_income === null || raw.mfp_income === undefined ? null : Number(raw.mfp_income),
    other_income: raw.other_income === null || raw.other_income === undefined ? null : Number(raw.other_income),
    active_farmers: raw.active_farmers === null || raw.active_farmers === undefined ? null : Number(raw.active_farmers),
    milk_volume_liters:
      raw.milk_volume_liters === null || raw.milk_volume_liters === undefined
        ? null
        : Number(raw.milk_volume_liters),
  }
}

export function filterCoopIncomeRows(
  rows: CoopIncomeRecord[],
  filter: CoopIncomeFilter,
): CoopIncomeRecord[] {
  const search = (filter.search || '').trim().toLowerCase()
  const region = (filter.region || '').trim()
  const coopId = (filter.cooperativeId || '').trim()

  return rows.filter(r => {
    if (filter.year !== null && filter.year !== undefined && r.year !== filter.year) return false
    if (filter.quarter !== null && filter.quarter !== undefined && r.quarter !== filter.quarter) return false
    if (filter.month !== null && filter.month !== undefined && r.month !== filter.month) return false
    if (filter.weekStart && r.week_start !== filter.weekStart) return false
    if (coopId && r.cooperative_id !== coopId) return false
    if (region) {
      const coopRegions = getCoopRegions(r.cooperatives)
      if (!coopRegions.includes(region)) return false
    }
    if (search) {
      const hay = [
        r.cooperatives?.name || '',
        r.cooperatives?.short_name || '',
        getCoopRegions(r.cooperatives).join(' '),
        r.remarks || '',
        r.week_start,
      ]
        .join(' ')
        .toLowerCase()
      if (!hay.includes(search)) return false
    }
    return true
  })
}

export function aggregateIncomeSeries(
  rows: CoopIncomeRecord[],
  granularity: IncomeGranularity,
  selectedYear?: number | null,
): IncomeTrendPoint[] {
  type Bucket = {
    key: string
    label: string
    estimatedIncome: number
    mfpIncome: number
    otherIncome: number
    milkVolumeLiters: number
    activeFarmersTotal: number
    farmerIncomeTotal: number
    coops: Set<string>
    entriesCount: number
  }

  const buckets = new Map<string, Bucket>()
  const ensure = (key: string, label: string): Bucket => {
    let b = buckets.get(key)
    if (!b) {
      b = {
        key,
        label,
        estimatedIncome: 0,
        mfpIncome: 0,
        otherIncome: 0,
        milkVolumeLiters: 0,
        activeFarmersTotal: 0,
        farmerIncomeTotal: 0,
        coops: new Set(),
        entriesCount: 0,
      }
      buckets.set(key, b)
    }
    return b
  }

  // Pre-seed full calendars for clean x-axes in monthly & quarterly modes
  if (granularity === 'monthly' && selectedYear) {
    for (let m = 1; m <= 12; m++) {
      ensure(`${selectedYear}-${String(m).padStart(2, '0')}`, MONTH_SHORT[m - 1])
    }
  } else if (granularity === 'quarterly' && selectedYear) {
    for (let q = 1; q <= 4; q++) {
      ensure(`${selectedYear}-Q${q}`, `Q${q} ${selectedYear}`)
    }
  }

  for (const r of rows) {
    let key: string
    let label: string
    if (granularity === 'weekly') {
      key = r.week_start
      label = `W${String(r.week_number).padStart(2, '0')} (${formatShortDate(r.week_start)})`
    } else if (granularity === 'monthly') {
      key = `${r.year}-${String(r.month).padStart(2, '0')}`
      label = selectedYear ? MONTH_SHORT[r.month - 1] : `${MONTH_SHORT[r.month - 1]} ${r.year}`
    } else if (granularity === 'quarterly') {
      key = `${r.year}-Q${r.quarter}`
      label = `Q${r.quarter} ${r.year}`
    } else {
      key = String(r.year)
      label = String(r.year)
    }

    const b = ensure(key, label)
    b.estimatedIncome += Number(r.estimated_income) || 0
    b.mfpIncome += Number(r.mfp_income) || 0
    b.otherIncome += Number(r.other_income) || 0
    b.milkVolumeLiters += Number(r.milk_volume_liters) || 0
    if (r.active_farmers && r.active_farmers > 0) {
      b.activeFarmersTotal += r.active_farmers
      b.farmerIncomeTotal += Number(r.estimated_income) || 0
    }
    b.coops.add(r.cooperative_id)
    b.entriesCount += 1
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(b => {
      const reportingCoops = b.coops.size
      return {
        key: b.key,
        label: b.label,
        estimatedIncome: Math.round(b.estimatedIncome * 100) / 100,
        mfpIncome: Math.round(b.mfpIncome * 100) / 100,
        otherIncome: Math.round(b.otherIncome * 100) / 100,
        milkVolumeLiters: Math.round(b.milkVolumeLiters * 100) / 100,
        activeFarmersTotal: b.activeFarmersTotal,
        avgPerFarmer:
          b.activeFarmersTotal > 0
            ? Math.round((b.farmerIncomeTotal / b.activeFarmersTotal) * 100) / 100
            : null,
        reportingCoops,
        avgPerCoop:
          reportingCoops > 0 ? Math.round((b.estimatedIncome / reportingCoops) * 100) / 100 : 0,
        entriesCount: b.entriesCount,
      }
    })
}

export function summarizeByCooperative(
  filteredRows: CoopIncomeRecord[],
  allCooperatives: CoopOption[],
  regionFilter?: string | null,
  searchFilter?: string | null,
): { submitted: CoopIncomeSummaryRow[]; missing: CoopOption[] } {
  const coopById = new Map(allCooperatives.map(c => [c.id, c]))
  const grouped = new Map<
    string,
    {
      rows: CoopIncomeRecord[]
      totalIncome: number
      mfpIncome: number
      otherIncome: number
      milkVolume: number
      farmerCounts: number[]
      farmerIncomeSum: number
      farmerSum: number
      volumeIncomeSum: number
      volumeSum: number
      latestWeekStart: string
      latestUpdatedAt: string
    }
  >()

  for (const r of filteredRows) {
    let g = grouped.get(r.cooperative_id)
    if (!g) {
      g = {
        rows: [],
        totalIncome: 0,
        mfpIncome: 0,
        otherIncome: 0,
        milkVolume: 0,
        farmerCounts: [],
        farmerIncomeSum: 0,
        farmerSum: 0,
        volumeIncomeSum: 0,
        volumeSum: 0,
        latestWeekStart: r.week_start,
        latestUpdatedAt: r.updated_at,
      }
      grouped.set(r.cooperative_id, g)
    }
    const inc = Number(r.estimated_income) || 0
    g.rows.push(r)
    g.totalIncome += inc
    g.mfpIncome += Number(r.mfp_income) || 0
    g.otherIncome += Number(r.other_income) || 0
    const vol = Number(r.milk_volume_liters) || 0
    g.milkVolume += vol
    if (vol > 0) {
      g.volumeIncomeSum += inc
      g.volumeSum += vol
    }
    if (r.active_farmers && r.active_farmers > 0) {
      g.farmerCounts.push(r.active_farmers)
      g.farmerIncomeSum += inc
      g.farmerSum += r.active_farmers
    }
    if (r.week_start > g.latestWeekStart) g.latestWeekStart = r.week_start
    if (r.updated_at > g.latestUpdatedAt) g.latestUpdatedAt = r.updated_at
  }

  const submitted: CoopIncomeSummaryRow[] = []
  for (const [cooperativeId, g] of grouped.entries()) {
    const coop = coopById.get(cooperativeId) || g.rows[0]?.cooperatives
    const weeks = g.rows.length
    const avgActiveFarmers =
      g.farmerCounts.length > 0
        ? Math.round((g.farmerCounts.reduce((s, n) => s + n, 0) / g.farmerCounts.length) * 10) / 10
        : null
    const regions = getCoopRegions(coop)
    submitted.push({
      cooperativeId,
      name: coop?.name || 'Unknown Cooperative',
      shortName: coop?.short_name || coop?.name || 'Unknown',
      region: regions.join(', '),
      regions,
      totalIncome: Math.round(g.totalIncome * 100) / 100,
      mfpIncome: Math.round(g.mfpIncome * 100) / 100,
      otherIncome: Math.round(g.otherIncome * 100) / 100,
      avgWeeklyIncome: weeks > 0 ? Math.round((g.totalIncome / weeks) * 100) / 100 : 0,
      weeksSubmitted: weeks,
      avgActiveFarmers,
      estIncomePerFarmer:
        g.farmerSum > 0 ? Math.round((g.farmerIncomeSum / g.farmerSum) * 100) / 100 : null,
      totalMilkVolume: Math.round(g.milkVolume * 100) / 100,
      avgPricePerLiter:
        g.volumeSum > 0 ? Math.round((g.volumeIncomeSum / g.volumeSum) * 100) / 100 : null,
      latestWeekStart: g.latestWeekStart,
      latestUpdatedAt: g.latestUpdatedAt,
    })
  }

  submitted.sort((a, b) => b.totalIncome - a.totalIncome || a.name.localeCompare(b.name))

  const region = (regionFilter || '').trim()
  const search = (searchFilter || '').trim().toLowerCase()
  const missing = allCooperatives
    .filter(c => c.is_active !== false && !grouped.has(c.id))
    .filter(c => {
      const cRegions = getCoopRegions(c)
      if (region && !cRegions.includes(region)) return false
      if (search) {
        const hay = `${c.name} ${c.short_name || ''} ${cRegions.join(' ')}`.toLowerCase()
        if (!hay.includes(search)) return false
      }
      return true
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  return { submitted, missing }
}

export function summarizeByRegion(filteredRows: CoopIncomeRecord[]): RegionIncomeSummaryRow[] {
  const map = new Map<string, { totalIncome: number; coops: Set<string>; entries: number; volume: number }>()
  let grandTotal = 0

  for (const r of filteredRows) {
    const regs = getCoopRegions(r.cooperatives)
    const inc = Number(r.estimated_income) || 0
    const vol = Number(r.milk_volume_liters) || 0
    const incShare = inc / regs.length
    const volShare = vol / regs.length
    grandTotal += inc

    for (const region of regs) {
      let entry = map.get(region)
      if (!entry) {
        entry = { totalIncome: 0, coops: new Set(), entries: 0, volume: 0 }
        map.set(region, entry)
      }
      entry.totalIncome += incShare
      entry.coops.add(r.cooperative_id)
      entry.entries += 1
      entry.volume += volShare
    }
  }

  return Array.from(map.entries())
    .map(([region, v]) => ({
      region,
      totalIncome: Math.round(v.totalIncome * 100) / 100,
      coopCount: v.coops.size,
      entriesCount: v.entries,
      milkVolumeLiters: Math.round(v.volume * 100) / 100,
      sharePct: grandTotal > 0 ? Math.round((v.totalIncome / grandTotal) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.totalIncome - a.totalIncome || a.region.localeCompare(b.region))
}

function sumIncome(rows: CoopIncomeRecord[]): number {
  return rows.reduce((s, r) => s + (Number(r.estimated_income) || 0), 0)
}

export function computePeriodComparison(
  allRows: CoopIncomeRecord[],
  granularity: IncomeGranularity,
  filter: CoopIncomeFilter,
): PeriodComparison {
  const baseScoped = filterCoopIncomeRows(allRows, {
    region: filter.region,
    cooperativeId: filter.cooperativeId,
    search: filter.search,
  })

  if (granularity === 'weekly' && filter.weekStart) {
    const prevWeek = shiftIsoDays(filter.weekStart, -7)
    const current = sumIncome(baseScoped.filter(r => r.week_start === filter.weekStart))
    const previous = sumIncome(baseScoped.filter(r => r.week_start === prevWeek))
    return {
      current,
      previous,
      deltaPct: previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
      label: 'vs prev week',
    }
  }

  if (granularity === 'monthly' && filter.year && filter.month) {
    const prevYear = filter.month === 1 ? filter.year - 1 : filter.year
    const prevMonth = filter.month === 1 ? 12 : filter.month - 1
    const current = sumIncome(baseScoped.filter(r => r.year === filter.year && r.month === filter.month))
    const previous = sumIncome(baseScoped.filter(r => r.year === prevYear && r.month === prevMonth))
    return {
      current,
      previous,
      deltaPct: previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
      label: `vs ${MONTH_SHORT[prevMonth - 1]} ${prevYear}`,
    }
  }

  if (granularity === 'quarterly' && filter.year && filter.quarter) {
    const prevYear = filter.quarter === 1 ? filter.year - 1 : filter.year
    const prevQuarter = filter.quarter === 1 ? 4 : filter.quarter - 1
    const current = sumIncome(baseScoped.filter(r => r.year === filter.year && r.quarter === filter.quarter))
    const previous = sumIncome(baseScoped.filter(r => r.year === prevYear && r.quarter === prevQuarter))
    return {
      current,
      previous,
      deltaPct: previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
      label: `vs Q${prevQuarter} ${prevYear}`,
    }
  }

  if (filter.year) {
    const prevYear = filter.year - 1
    const current = sumIncome(baseScoped.filter(r => r.year === filter.year))
    const previous = sumIncome(baseScoped.filter(r => r.year === prevYear))
    return {
      current,
      previous,
      deltaPct: previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
      label: `vs ${prevYear}`,
    }
  }

  // Fallback: compare latest two buckets in the granularity series
  const series = aggregateIncomeSeries(baseScoped, granularity, null)
  if (series.length < 2) {
    return {
      current: series[0]?.estimatedIncome ?? 0,
      previous: 0,
      deltaPct: null,
      label: 'no prior period',
    }
  }
  const current = series[series.length - 1].estimatedIncome
  const previous = series[series.length - 2].estimatedIncome
  return {
    current,
    previous,
    deltaPct: previous > 0 ? Math.round(((current - previous) / previous) * 1000) / 10 : null,
    label: `vs ${series[series.length - 2].label}`,
  }
}

export function formatPhp(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—'
  const sign = amount < 0 ? '-' : ''
  return `${sign}₱${Math.abs(amount).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function formatCompactPhp(amount: number): string {
  const sign = amount < 0 ? '-' : ''
  const abs = Math.abs(amount)
  if (abs >= 1_000_000_000) return `${sign}₱${(abs / 1_000_000_000).toFixed(2)}B`
  if (abs >= 1_000_000) return `${sign}₱${(abs / 1_000_000).toFixed(2)}M`
  if (abs >= 1_000) return `${sign}₱${(abs / 1_000).toFixed(1)}K`
  return `${sign}₱${abs.toFixed(0)}`
}

export function isMissingTableError(message: string | undefined | null): boolean {
  if (!message) return false
  const m = message.toLowerCase()
  return (
    m.includes('cooperative_weekly_income') &&
    (m.includes('does not exist') || m.includes('schema cache') || m.includes('could not find'))
  )
}

export function coopSummaryToMatrix(rows: CoopIncomeSummaryRow[]): Array<Array<string | number>> {
  return [
    [
      'Cooperative',
      'Short Name',
      'Region',
      'Total Est. Income (PHP)',
      'MFP Income (PHP)',
      'Other Income (PHP)',
      'Avg Weekly Income (PHP)',
      'Weeks Submitted',
      'Avg Active Farmers',
      'Est. Income / Farmer (PHP)',
      'Total Milk Volume (L)',
      'Avg Price / L (PHP)',
      'Latest Week Start',
    ],
    ...rows.map(r => [
      r.name,
      r.shortName,
      r.region,
      r.totalIncome,
      r.mfpIncome,
      r.otherIncome,
      r.avgWeeklyIncome,
      r.weeksSubmitted,
      r.avgActiveFarmers ?? '',
      r.estIncomePerFarmer ?? '',
      r.totalMilkVolume,
      r.avgPricePerLiter ?? '',
      r.latestWeekStart,
    ]),
  ]
}

export function coopEntriesToMatrix(rows: CoopIncomeRecord[]): Array<Array<string | number>> {
  return [
    [
      'Week Start',
      'Week End',
      'Year',
      'Quarter',
      'Month',
      'ISO Week',
      'Cooperative',
      'Region',
      'Est. Income (PHP)',
      'MFP Income (PHP)',
      'Other Income (PHP)',
      'Active Farmers',
      'Est. Income / Farmer (PHP)',
      'Milk Volume (L)',
      'Remarks',
    ],
    ...rows.map(r => [
      r.week_start,
      r.week_end,
      r.year,
      `Q${r.quarter}`,
      MONTH_SHORT[r.month - 1] || String(r.month),
      r.week_number,
      r.cooperatives?.name || r.cooperative_id,
      r.cooperatives?.region || 'Unassigned',
      r.estimated_income,
      r.mfp_income ?? '',
      r.other_income ?? '',
      r.active_farmers ?? '',
      r.active_farmers && r.active_farmers > 0
        ? Math.round((r.estimated_income / r.active_farmers) * 100) / 100
        : '',
      r.milk_volume_liters ?? '',
      r.remarks || '',
    ]),
  ]
}

export function missingCoopsToMatrix(coops: CoopOption[]): Array<Array<string | number>> {
  return [
    ['Cooperative', 'Short Name', 'Region'],
    ...coops.map(c => [c.name, c.short_name || '', (c.region || 'Unassigned').trim() || 'Unassigned']),
  ]
}

export function escapeCsvCell(value: string | number | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value)
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function matrixToCsv(matrix: Array<Array<string | number>>): string {
  return matrix.map(row => row.map(escapeCsvCell).join(',')).join('\r\n')
}
