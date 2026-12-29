import { redirect } from 'next/navigation'
import { AdminFarmerIncomeTracker } from '@/components/farmer-income/AdminFarmerIncomeTracker'
import { getCurrentUser } from '@/lib/auth-session'
import { getCurrentManilaWeekStart } from '@/lib/coop-income'
import { loadScopedEnrichedCooperatives } from '@/lib/coop-regions'
import {
  isMissingFarmerIncomeTableError,
  normalizeFarmerIncomeRow,
  type FarmerIncomeEntry,
  type FarmerProfile,
} from '@/lib/farmer-income'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'

const FARMER_SELECT =
  'id,cooperative_id,user_id,full_name,email,default_lactating_cows,is_active,created_by,created_at,updated_at'

const ENTRY_SELECT = [
  'id', 'cooperative_id', 'farmer_id', 'entry_scope',
  'week_start', 'week_end', 'year', 'quarter', 'month', 'week_number',
  'lactating_cows', 'milk_volume_liters', 'price_per_liter',
  'cost_feeds_forage', 'cost_biologics', 'cost_labor', 'cost_other',
  'gross_income', 'total_costs', 'net_income', 'remarks',
  'submitted_by', 'updated_by', 'created_at', 'updated_at',
  'coop_farmers(id,full_name,is_active)',
  'cooperatives(id,name,short_name,region,is_active)',
].join(',')

export default async function CoopIncomeTrackerPage() {
  const { user, profile } = await getCurrentUser()
  if (!user) redirect('/login')

  if (profile?.role === 'farmer') redirect('/farmer-income')
  if (profile?.role === 'cooperative') redirect('/coop-income')
  if (profile?.role !== 'super_admin' && profile?.role !== 'encoder') redirect('/dashboard')

  const isEncoder = profile.role === 'encoder'
  const scopedCenter = isEncoder ? (profile.center?.trim() || 'Unassigned') : null
  const supabase = await createClient()
  const currentWeekStart = getCurrentManilaWeekStart()

  const { cooperatives, allowedCoopIds, error: coopsError } = await loadScopedEnrichedCooperatives(
    supabase,
    isEncoder
      ? { isCenterScoped: true, center: profile.center }
      : {},
  )

  let farmers: FarmerProfile[] = []
  let entries: FarmerIncomeEntry[] = []
  let loadError: string | null = coopsError || null
  let missingMigration = false

  if (!isEncoder || (allowedCoopIds && allowedCoopIds.length > 0)) {
    try {
      const [farmerRows, rawEntries] = await Promise.all([
        fetchAllRows<FarmerProfile>(() => {
          let q = supabase
            .from('coop_farmers')
            .select(FARMER_SELECT)
            .order('full_name', { ascending: true })
          if (allowedCoopIds) q = q.in('cooperative_id', allowedCoopIds)
          return q
        }),
        fetchAllRows<FarmerIncomeEntry>(() => {
          let q = supabase
            .from('farmer_income_entries')
            .select(ENTRY_SELECT)
            .order('year', { ascending: false })
            .order('month', { ascending: false })
            .order('week_start', { ascending: false })
          if (allowedCoopIds) q = q.in('cooperative_id', allowedCoopIds)
          return q
        }),
      ])
      farmers = farmerRows
      entries = rawEntries.map(r => normalizeFarmerIncomeRow(r as unknown as Record<string, unknown>))
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load farmer income entries.'
      loadError = msg
      missingMigration = isMissingFarmerIncomeTableError(msg)
    }
  }

  return (
    <AdminFarmerIncomeTracker
      cooperatives={cooperatives}
      initialFarmers={farmers}
      initialEntries={entries}
      currentWeekStart={currentWeekStart}
      canEdit={profile.role === 'super_admin'}
      userRole={profile.role}
      scopedCenter={scopedCenter}
      loadError={loadError}
      missingMigration={missingMigration}
    />
  )
}
