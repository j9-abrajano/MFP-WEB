import { redirect } from 'next/navigation'
import { FarmerWeeklyPortal } from '@/components/farmer-income/FarmerWeeklyPortal'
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

const ENTRY_SELECT =
  'id,cooperative_id,farmer_id,entry_scope,week_start,week_end,year,quarter,month,week_number,lactating_cows,milk_volume_liters,price_per_liter,cost_feeds_forage,cost_biologics,cost_labor,cost_other,gross_income,total_costs,net_income,remarks,submitted_by,updated_by,created_at,updated_at'

export default async function FarmerIncomePage() {
  const { user, profile } = await getCurrentUser()
  if (!user) redirect('/login')

  if (profile?.role === 'cooperative') redirect('/coop-income')
  if (profile?.role === 'super_admin' || profile?.role === 'encoder') redirect('/coop-income/tracker')
  if (profile?.role !== 'farmer') redirect('/dashboard')

  const supabase = await createClient()
  const currentWeekStart = getCurrentManilaWeekStart()

  let farmer: FarmerProfile | null = null
  let entries: FarmerIncomeEntry[] = []
  let loadError: string | null = null
  let missingMigration = false

  try {
    const { data: farmerRow, error: fErr } = await supabase
      .from('coop_farmers')
      .select('id,cooperative_id,user_id,full_name,email,default_lactating_cows,is_active,created_by,created_at,updated_at')
      .eq('user_id', user.id)
      .maybeSingle()

    if (fErr) throw new Error(fErr.message)
    farmer = (farmerRow as FarmerProfile | null) || null

    if (farmer) {
      const rawEntries = await fetchAllRows<FarmerIncomeEntry>(() =>
        supabase
          .from('farmer_income_entries')
          .select(ENTRY_SELECT)
          .eq('farmer_id', farmer!.id)
          .order('year', { ascending: false })
          .order('month', { ascending: false })
          .order('week_start', { ascending: false }),
      )
      entries = rawEntries.map(r => normalizeFarmerIncomeRow(r as unknown as Record<string, unknown>))
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load farmer income data.'
    loadError = msg
    missingMigration = isMissingFarmerIncomeTableError(msg)
  }

  const targetCoopId = farmer?.cooperative_id || profile.cooperative_id?.trim() || ''
  const { cooperatives } = targetCoopId
    ? await loadScopedEnrichedCooperatives(supabase, { cooperativeId: targetCoopId })
    : { cooperatives: [] }

  return (
    <FarmerWeeklyPortal
      farmer={farmer}
      cooperative={cooperatives[0] || null}
      initialEntries={entries}
      currentWeekStart={currentWeekStart}
      loadError={loadError}
      missingMigration={missingMigration}
    />
  )
}
