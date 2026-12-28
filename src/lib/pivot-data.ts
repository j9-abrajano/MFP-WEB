import type { SupabaseClient } from '@supabase/supabase-js'
import { REPORT_MIN_YEAR } from '@/lib/app-years'
import type { UserProfile } from '@/lib/auth-session'
import { centerDisplayLabel, mfpCenterAliases, sbfpCenterAliases } from '@/lib/center-aliases'
import {
  PROGRAM_PROCUREMENT_ENCODER_COLUMNS,
  SBFP_DATA_ENCODER_COLUMNS,
} from '@/lib/encoder-selects'
import { loadMfpListRows } from '@/lib/mfp-list-data'
import { PROGRAM_MONTHS } from '@/lib/monitoring-programs'
import type { PivotRecord } from '@/lib/pivot-engine'
import type { PivotSourceId } from '@/lib/pivot-schema'
import { inferSbfpMilkType, normalizeSbfpMilkType } from '@/lib/sbfp-pack-price'
import { totalPacksDelivered } from '@/lib/sbfp-raw-milk'
import { sanitizeSpoilagePacks } from '@/lib/sbfp-spoilage'
import { fetchAllRows } from '@/lib/supabase-paginate'

const MONTH_NAMES = [
  '01 - January',
  '02 - February',
  '03 - March',
  '04 - April',
  '05 - May',
  '06 - June',
  '07 - July',
  '08 - August',
  '09 - September',
  '10 - October',
  '11 - November',
  '12 - December',
]

function isoMonthLabel(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return ''
  const match = /^(\d{4})-(\d{2})/.exec(value.trim())
  if (!match) return ''
  const m = Number(match[2])
  if (!Number.isFinite(m) || m < 1 || m > 12) return ''
  return `${match[1]}-${match[2]}`
}

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function strOrEmpty(v: unknown): string {
  if (v === null || v === undefined) return ''
  return String(v).trim()
}

export type PivotLoadOptions = {
  source: PivotSourceId
  includeHistorical?: boolean
}

export type PivotLoadResult = {
  records: PivotRecord[]
  scopedCenter: string | null
  error: string | null
}

export async function loadPivotRecords(
  supabase: SupabaseClient,
  profile: UserProfile,
  options: PivotLoadOptions,
): Promise<PivotLoadResult> {
  const isEncoder = profile.role === 'encoder'
  const rawCenter = profile.center?.trim() || ''
  if (isEncoder && !rawCenter) {
    return {
      records: [],
      scopedCenter: null,
      error: 'An assigned center is required to view Pivot Generate.',
    }
  }
  const scopedCenter = isEncoder ? centerDisplayLabel(rawCenter) : null

  try {
    if (options.source === 'mfp') {
      const mfpRows = await loadMfpListRows(supabase, profile, {
        year: options.includeHistorical ? '__ALL_YEARS__' : undefined,
      })

      const records: PivotRecord[] = mfpRows
        .filter(row => {
          if (options.includeHistorical) return true
          return (Number(row.year) || 0) >= REPORT_MIN_YEAR
        })
        .map(row => {
          const coopObj = row.cooperatives as { name?: string | null } | null | undefined
          return {
            year: numOrNull(row.year),
            started_month: isoMonthLabel(row.date_started),
            completed_month: isoMonthLabel(row.date_completed),
            funded_by: strOrEmpty(row.funded_by),
            batch: strOrEmpty(row.batch),
            milk_type: strOrEmpty(row.milk_type),
            mode_of_procurement: strOrEmpty(row.mode_of_procurement),
            supplier_name: strOrEmpty(coopObj?.name),
            region: strOrEmpty(row.region),
            center: row.center ? centerDisplayLabel(String(row.center)) : '',
            province: strOrEmpty(row.province),
            division: strOrEmpty(row.division),
            municipality: strOrEmpty(row.municipality),
            elementary_school: strOrEmpty(row.elementary_school),

            beneficiaries: numOrNull(row.beneficiaries),
            milk_packs: numOrNull(row.milk_packs),
            target_milk_packs_to_deliver: numOrNull(row.target_milk_packs_to_deliver),
            total_milk_packs_delivered: numOrNull(row.total_milk_packs_delivered),
            feeding_days: numOrNull(row.feeding_days),
            total_volume_requirements: numOrNull(row.total_volume_requirements),
            raw_milk_liters: numOrNull(row.raw_milk_liters),
            whole_milk_kg: numOrNull(row.whole_milk_kg),
            skimmed_milk_kg: numOrNull(row.skimmed_milk_kg),
            sugar: numOrNull(row.sugar),
            milk_cost: numOrNull(row.milk_cost),
            service_fee: numOrNull(row.service_fee),
            total_funds_transferred: numOrNull(row.total_funds_transferred),
          }
        })

      return { records, scopedCenter, error: null }
    }

    if (options.source === 'sbfp') {
      const sbfpRows = await fetchAllRows<Record<string, unknown>>(() => {
        let q = supabase
          .from('sbfp_data')
          .select(SBFP_DATA_ENCODER_COLUMNS)
          .gte('year', REPORT_MIN_YEAR)
          .order('year', { ascending: false })
          .order('id', { ascending: true })
        if (isEncoder && rawCenter) {
          q = q.in('center', sbfpCenterAliases(rawCenter))
        }
        return q
      })

      const records: PivotRecord[] = sbfpRows
        .filter(r => {
          if (r.milk_type === '__PPMP__' || r.milk_type === '__HIRING__') return false
          if (r.include_in_report === false) return false
          return true
        })
        .map(r => {
          const target = Number(r.packs_to_deliver) || 0
          const delivered = totalPacksDelivered(r)
          const remaining = Math.max(0, target - delivered)
          const spoilage = sanitizeSpoilagePacks(r.spoilage_packs as number | string | null | undefined)
          const milkType =
            normalizeSbfpMilkType(strOrEmpty(r.milk_type)) ||
            inferSbfpMilkType(strOrEmpty(r.sdo), strOrEmpty(r.remarks)) ||
            strOrEmpty(r.milk_type)
          const coop = (r.cooperatives as { name?: string | null } | null)?.name || ''
          return {
            year: numOrNull(r.year),
            center: r.center ? centerDisplayLabel(String(r.center)) : '',
            region: strOrEmpty(r.region),
            sdo: strOrEmpty(r.sdo),
            procurement_status: strOrEmpty(r.procurement_status),
            status_of_payment: strOrEmpty(r.status_of_payment),
            milk_type: strOrEmpty(milkType),
            mode_of_procurement: strOrEmpty(r.mode_of_procurement),
            supplier_name: strOrEmpty(coop),
            batch: strOrEmpty(r.batch),

            packs_to_deliver: target,
            packs_delivered: delivered,
            remaining_packs: remaining,
            spoilage_packs: spoilage,
            beneficiaries: numOrNull(r.beneficiaries_pm),
            feeding_days: numOrNull(r.feeding_days),
            amount: numOrNull(r.amount),
            contract_amount: numOrNull(r.contract_amount),
            pack_unit_price: numOrNull(r.pack_unit_price),
          }
        })

      return { records, scopedCenter, error: null }
    }

    // Monitoring programs (dswd | lds | lgu | others | all_programs)
    const [{ data: coopRows }, programRows] = await Promise.all([
      supabase.from('cooperatives').select('id,name,short_name'),
      fetchAllRows<Record<string, unknown>>(() => {
        let q = supabase
          .from('mfp_program_procurement')
          .select(PROGRAM_PROCUREMENT_ENCODER_COLUMNS)
          .gte('year', REPORT_MIN_YEAR)
          .order('year', { ascending: false })
          .order('month', { ascending: true })
          .order('id', { ascending: true })
        if (options.source !== 'all_programs') {
          q = q.eq('program', options.source)
        }
        if (isEncoder && rawCenter) {
          q = q.in('center', mfpCenterAliases(rawCenter))
        }
        return q
      }),
    ])

    const coopById = new Map<string, string>()
    for (const c of (coopRows || []) as Array<{ id: string; name?: string | null; short_name?: string | null }>) {
      if (c.id) coopById.set(c.id, strOrEmpty(c.name || c.short_name))
    }

    const records: PivotRecord[] = programRows
      .filter(r => r.include_in_report !== false)
      .map(r => {
        const target = Number(r.packs_to_deliver) || 0
        const delivered = totalPacksDelivered(r)
        const remaining = Math.max(0, target - delivered)
        const spoilage = sanitizeSpoilagePacks(r.spoilage_packs as number | string | null | undefined)
        const mNum = Number(r.month) || 0
        const monthDef = PROGRAM_MONTHS.find(m => m.value === mNum)
        const monthLabel = monthDef ? MONTH_NAMES[mNum - 1] : ''
        const prog = strOrEmpty(r.program).toUpperCase()
        const milkType =
          normalizeSbfpMilkType(strOrEmpty(r.milk_type)) ||
          inferSbfpMilkType(strOrEmpty(r.label), strOrEmpty(r.remarks)) ||
          strOrEmpty(r.milk_type)

        return {
          program: prog,
          year: numOrNull(r.year),
          month_label: monthLabel,
          center: r.center ? centerDisplayLabel(String(r.center)) : '',
          region: strOrEmpty(r.region),
          province: strOrEmpty(r.province),
          label: strOrEmpty(r.label),
          procurement_status: strOrEmpty(r.procurement_status),
          status_of_payment: strOrEmpty(r.status_of_payment),
          milk_type: strOrEmpty(milkType),
          mode_of_procurement: strOrEmpty(r.mode_of_procurement),
          supplier_name: r.supplier_id ? coopById.get(String(r.supplier_id)) || '' : '',
          batch: strOrEmpty(r.batch),

          packs_to_deliver: target,
          packs_delivered: delivered,
          remaining_packs: remaining,
          spoilage_packs: spoilage,
          beneficiaries: numOrNull(r.beneficiaries),
          amount: numOrNull(r.amount),
          contract_amount: numOrNull(r.contract_amount),
        }
      })

    return { records, scopedCenter, error: null }
  } catch (err) {
    return {
      records: [],
      scopedCenter,
      error: err instanceof Error ? err.message : 'Failed to load pivot data.',
    }
  }
}
