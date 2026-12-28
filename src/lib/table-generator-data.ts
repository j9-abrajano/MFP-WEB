import type { SupabaseClient } from '@supabase/supabase-js'
import { REPORT_MIN_YEAR } from '@/lib/app-years'
import type { UserProfile } from '@/lib/auth-session'
import { centerDisplayLabel, mfpCenterAliases, sbfpCenterAliases } from '@/lib/center-aliases'
import {
  enrichIncomeRecordsWithCooperatives,
  getCoopRegions,
  isMissingTableError,
  normalizeIncomeRow,
  type CoopIncomeRecord,
} from '@/lib/coop-income'
import { loadEnrichedCooperatives } from '@/lib/coop-regions'
import {
  PROGRAM_PROCUREMENT_ENCODER_COLUMNS,
  SBFP_DATA_ENCODER_COLUMNS,
  SBFP_DROPOFF_ENCODER_COLUMNS,
  SBFP_DROPOFF_FINANCE_COLUMNS,
} from '@/lib/encoder-selects'
import { loadMfpListRows } from '@/lib/mfp-list-data'
import { PROGRAM_MONTHS } from '@/lib/monitoring-programs'
import { inferSbfpMilkType, normalizeSbfpMilkType } from '@/lib/sbfp-pack-price'
import { totalPacksDelivered } from '@/lib/sbfp-raw-milk'
import { sumPaymentEntries } from '@/lib/sbfp-report-sync'
import { sanitizeSpoilagePacks, spoilagePercentage } from '@/lib/sbfp-spoilage'
import { fetchAllRows } from '@/lib/supabase-paginate'
import type { TableRecord } from '@/lib/table-generator-engine'
import type { TableSourceId } from '@/lib/table-generator-schema'

const MONTH_NAMES = [
  '01 - January', '02 - February', '03 - March', '04 - April',
  '05 - May', '06 - June', '07 - July', '08 - August',
  '09 - September', '10 - October', '11 - November', '12 - December',
]

function numOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function strOrEmpty(v: unknown): string {
  if (v === null || v === undefined) return ''
  return String(v).trim()
}

function dateOrEmpty(v: unknown): string {
  if (v === null || v === undefined) return ''
  const s = String(v).trim()
  return s.length >= 10 ? s.slice(0, 10) : s
}

export type TableLoadOptions = {
  source: TableSourceId
  includeHistorical?: boolean
}

export type TableLoadResult = {
  records: TableRecord[]
  scopedCenter: string | null
  error: string | null
}

export async function loadTableGeneratorRecords(
  supabase: SupabaseClient,
  profile: UserProfile,
  options: TableLoadOptions,
): Promise<TableLoadResult> {
  const isEncoder = profile.role === 'encoder'
  const rawCenter = profile.center?.trim() || ''
  if (isEncoder && !rawCenter) {
    return {
      records: [],
      scopedCenter: null,
      error: 'An assigned center is required to use Table Generator.',
    }
  }
  const scopedCenter = isEncoder ? centerDisplayLabel(rawCenter) : null

  try {
    if (options.source === 'mfp') {
      const mfpRows = await loadMfpListRows(supabase, profile, {
        year: options.includeHistorical ? '__ALL_YEARS__' : undefined,
      })
      const records: TableRecord[] = mfpRows
        .filter(row => (options.includeHistorical ? true : (Number(row.year) || 0) >= REPORT_MIN_YEAR))
        .map(row => {
          const coopObj = row.cooperatives as { name?: string | null } | null | undefined
          return {
            year: numOrNull(row.year),
            funded_by: strOrEmpty(row.funded_by),
            batch: strOrEmpty(row.batch),
            region: strOrEmpty(row.region),
            center: row.center ? centerDisplayLabel(String(row.center)) : '',
            province: strOrEmpty(row.province),
            division: strOrEmpty(row.division),
            municipality: strOrEmpty(row.municipality),
            elementary_school: strOrEmpty(row.elementary_school),
            milk_type: strOrEmpty(row.milk_type),
            beneficiaries: numOrNull(row.beneficiaries),
            feeding_days: numOrNull(row.feeding_days),
            milk_packs: numOrNull(row.milk_packs),
            target_milk_packs_to_deliver: numOrNull(row.target_milk_packs_to_deliver),
            total_milk_packs_delivered: numOrNull(row.total_milk_packs_delivered),
            total_volume_requirements: numOrNull(row.total_volume_requirements),
            raw_milk_liters: numOrNull(row.raw_milk_liters),
            whole_milk_kg: numOrNull(row.whole_milk_kg),
            skimmed_milk_kg: numOrNull(row.skimmed_milk_kg),
            sugar: numOrNull(row.sugar),
            supplier_name: strOrEmpty(coopObj?.name),
            price: numOrNull(row.price),
            milk_cost: numOrNull(row.milk_cost),
            service_fee: numOrNull(row.service_fee),
            total_funds_transferred: numOrNull(row.total_funds_transferred),
            mode_of_procurement: strOrEmpty(row.mode_of_procurement),
            moa_signing: dateOrEmpty(row.moa_signing),
            fund_transfer: dateOrEmpty(row.fund_transfer),
            date_started: dateOrEmpty(row.date_started),
            date_completed: dateOrEmpty(row.date_completed),
            liquidation: dateOrEmpty(row.liquidation),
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

      const records: TableRecord[] = sbfpRows
        .filter(r => r.milk_type !== '__PPMP__' && r.milk_type !== '__HIRING__' && r.include_in_report !== false)
        .map(r => {
          const target = Number(r.packs_to_deliver) || 0
          const delivered = totalPacksDelivered(r)
          const remaining = Math.max(0, target - delivered)
          const accPct = target > 0 ? Math.round((delivered / target) * 1000) / 10 : null
          const spoilage = sanitizeSpoilagePacks(r.spoilage_packs as number | string | null | undefined)
          const spPct = spoilagePercentage(spoilage, target)
          const contractAmt = numOrNull(r.contract_amount)
          const amountPaid = sumPaymentEntries(r.payment_entries)
          const balanceToPay = contractAmt !== null ? Math.round((contractAmt - amountPaid) * 100) / 100 : null
          const milkType =
            normalizeSbfpMilkType(strOrEmpty(r.milk_type)) ||
            inferSbfpMilkType(strOrEmpty(r.sdo), strOrEmpty(r.remarks)) ||
            strOrEmpty(r.milk_type)
          const coop = (r.cooperatives as { name?: string | null } | null)?.name || ''

          return {
            year: numOrNull(r.year),
            region: strOrEmpty(r.region),
            center: r.center ? centerDisplayLabel(String(r.center)) : '',
            sdo: strOrEmpty(r.sdo),
            procurement_status: strOrEmpty(r.procurement_status),
            milk_type: strOrEmpty(milkType),
            mode_of_procurement: strOrEmpty(r.mode_of_procurement),
            supplier_name: strOrEmpty(coop),
            pr_date_received: dateOrEmpty(r.pr_date_received),
            pr_number: strOrEmpty(r.pr_number),
            ors_date: dateOrEmpty(r.ors_date),
            po_number: strOrEmpty(r.po_number),
            batch: strOrEmpty(r.batch),
            beneficiaries: numOrNull(r.beneficiaries_pm),
            feeding_days: numOrNull(r.feeding_days),
            delivery_start: dateOrEmpty(r.delivery_start),
            delivery_end: dateOrEmpty(r.delivery_end),
            packs_to_deliver: target,
            packs_delivered: delivered,
            remaining_packs: remaining,
            accomplishment_pct: accPct,
            spoilage_packs: spoilage,
            spoilage_pct: spPct,
            amount: numOrNull(r.amount),
            contract_amount: contractAmt,
            pack_unit_price: numOrNull(r.pack_unit_price),
            status_of_payment: strOrEmpty(r.status_of_payment),
            amount_paid: amountPaid > 0 ? Math.round(amountPaid * 100) / 100 : 0,
            balance_to_pay: balanceToPay,
            remarks: strOrEmpty(r.remarks),
          }
        })
      return { records, scopedCenter, error: null }
    }

    if (options.source === 'sbfp_dropoffs') {
      const fetchDropoffs = (cols: string) =>
        fetchAllRows<Record<string, unknown>>(() => {
          let q = supabase
            .from('sbfp_dropoff_points')
            .select(cols)
            .gte('year', REPORT_MIN_YEAR)
            .order('year', { ascending: false })
            .order('id', { ascending: true })
          if (isEncoder && rawCenter) {
            q = q.in('center', sbfpCenterAliases(rawCenter))
          }
          return q
        })

      let rows: Record<string, unknown>[] = []
      try {
        rows = await fetchDropoffs(SBFP_DROPOFF_FINANCE_COLUMNS)
      } catch {
        rows = await fetchDropoffs(SBFP_DROPOFF_ENCODER_COLUMNS)
      }

      const records: TableRecord[] = rows.map(r => ({
        year: numOrNull(r.year),
        region: strOrEmpty(r.region),
        center: r.center ? centerDisplayLabel(String(r.center)) : '',
        province: strOrEmpty(r.province),
        municipality: strOrEmpty(r.municipality),
        district: strOrEmpty(r.district),
        sdo: strOrEmpty(r.sdo),
        dropoff_name: strOrEmpty(r.dropoff_name),
        beneficiaries: numOrNull(r.beneficiaries),
        feeding_days: numOrNull(r.feeding_days),
        milk_packs: numOrNull(r.milk_packs),
        contract_amount: numOrNull(r.contract_amount),
        service_fee: numOrNull(r.service_fee),
        include_in_masterlist: r.include_in_masterlist !== false,
        remarks: strOrEmpty(r.remarks),
      }))
      return { records, scopedCenter, error: null }
    }

    if (options.source === 'coop_income') {
      if (profile.role !== 'super_admin' && profile.role !== 'encoder') {
        return {
          records: [],
          scopedCenter: null,
          error: 'Cooperative Weekly Income is available to Super Admin and Center users only.',
        }
      }

      const { cooperatives } = await loadEnrichedCooperatives(supabase)
      let rawRows: CoopIncomeRecord[] = []
      try {
        rawRows = await fetchAllRows<CoopIncomeRecord>(() =>
          supabase
            .from('cooperative_weekly_income')
            .select(
              'id,cooperative_id,week_start,week_end,year,quarter,month,week_number,estimated_income,mfp_income,other_income,active_farmers,milk_volume_liters,remarks,submitted_by,created_at,updated_at,cooperatives(id,name,short_name,region,is_active)',
            )
            .order('week_start', { ascending: false })
            .order('id', { ascending: true }),
        )
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load weekly income.'
        return {
          records: [],
          scopedCenter: null,
          error: isMissingTableError(msg)
            ? 'The cooperative_weekly_income table is not yet migrated in Supabase.'
            : msg,
        }
      }

      const enriched = enrichIncomeRecordsWithCooperatives(
        rawRows.map(normalizeIncomeRow),
        cooperatives,
      )

      const records: TableRecord[] = enriched.map(r => {
        const monthDef = PROGRAM_MONTHS.find(m => m.value === r.month)
        const estPerFarmer =
          r.active_farmers && r.active_farmers > 0
            ? Math.round((r.estimated_income / r.active_farmers) * 100) / 100
            : null
        const avgPrice =
          r.milk_volume_liters && r.milk_volume_liters > 0
            ? Math.round((r.estimated_income / r.milk_volume_liters) * 100) / 100
            : null
        return {
          week_start: r.week_start,
          week_end: r.week_end,
          year: r.year,
          quarter: `Q${r.quarter}`,
          month_label: monthDef ? MONTH_NAMES[r.month - 1] : String(r.month),
          week_number: r.week_number,
          cooperative_name: r.cooperatives?.name || r.cooperative_id,
          short_name: r.cooperatives?.short_name || r.cooperatives?.name || '',
          regions: getCoopRegions(r.cooperatives).join(', '),
          estimated_income: r.estimated_income,
          mfp_income: r.mfp_income,
          other_income: r.other_income,
          active_farmers: r.active_farmers,
          est_income_per_farmer: estPerFarmer,
          milk_volume_liters: r.milk_volume_liters,
          avg_price_per_liter: avgPrice,
          remarks: r.remarks || '',
        }
      })
      return { records, scopedCenter: null, error: null }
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

    const records: TableRecord[] = programRows
      .filter(r => r.include_in_report !== false)
      .map(r => {
        const target = Number(r.packs_to_deliver) || 0
        const delivered = totalPacksDelivered(r)
        const remaining = Math.max(0, target - delivered)
        const accPct = target > 0 ? Math.round((delivered / target) * 1000) / 10 : null
        const spoilage = sanitizeSpoilagePacks(r.spoilage_packs as number | string | null | undefined)
        const spPct = spoilagePercentage(spoilage, target)
        const contractAmt = numOrNull(r.contract_amount)
        const amountPaid = sumPaymentEntries(r.payment_entries)
        const balanceToPay = contractAmt !== null ? Math.round((contractAmt - amountPaid) * 100) / 100 : null
        const mNum = Number(r.month) || 0
        const monthDef = PROGRAM_MONTHS.find(m => m.value === mNum)
        const milkType =
          normalizeSbfpMilkType(strOrEmpty(r.milk_type)) ||
          inferSbfpMilkType(strOrEmpty(r.label), strOrEmpty(r.remarks)) ||
          strOrEmpty(r.milk_type)

        return {
          program: strOrEmpty(r.program).toUpperCase(),
          year: numOrNull(r.year),
          month_label: monthDef ? MONTH_NAMES[mNum - 1] : '',
          region: strOrEmpty(r.region),
          center: r.center ? centerDisplayLabel(String(r.center)) : '',
          province: strOrEmpty(r.province),
          label: strOrEmpty(r.label),
          procurement_status: strOrEmpty(r.procurement_status),
          milk_type: strOrEmpty(milkType),
          mode_of_procurement: strOrEmpty(r.mode_of_procurement),
          supplier_name: r.supplier_id ? coopById.get(String(r.supplier_id)) || '' : '',
          pr_date_received: dateOrEmpty(r.pr_date_received),
          pr_number: strOrEmpty(r.pr_number),
          ors_date: dateOrEmpty(r.ors_date),
          po_number: strOrEmpty(r.po_number),
          batch: strOrEmpty(r.batch),
          beneficiaries: numOrNull(r.beneficiaries),
          delivery_start: dateOrEmpty(r.delivery_start),
          delivery_end: dateOrEmpty(r.delivery_end),
          packs_to_deliver: target,
          packs_delivered: delivered,
          remaining_packs: remaining,
          accomplishment_pct: accPct,
          spoilage_packs: spoilage,
          spoilage_pct: spPct,
          amount: numOrNull(r.amount),
          contract_amount: contractAmt,
          pack_unit_price: numOrNull(r.pack_unit_price),
          status_of_payment: strOrEmpty(r.status_of_payment),
          amount_paid: amountPaid > 0 ? Math.round(amountPaid * 100) / 100 : 0,
          balance_to_pay: balanceToPay,
          remarks: strOrEmpty(r.remarks),
        }
      })

    return { records, scopedCenter, error: null }
  } catch (err) {
    return {
      records: [],
      scopedCenter,
      error: err instanceof Error ? err.message : 'Failed to load table data.',
    }
  }
}
