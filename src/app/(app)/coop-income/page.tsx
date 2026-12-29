import { redirect } from 'next/navigation'
import { CoopFarmerDashboard } from '@/components/farmer-income/CoopFarmerDashboard'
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
].join(',')

export default async function CoopIncomePortalPage() {
  const { user, profile } = await getCurrentUser()
  if (!user) redirect('/login')

  if (profile?.role === 'farmer') redirect('/farmer-income')
  if (profile?.role === 'super_admin' || profile?.role === 'encoder') redirect('/coop-income/tracker')
  if (profile?.role !== 'cooperative') redirect('/dashboard')

  const coopId = profile.cooperative_id?.trim() || ''
  const currentWeekStart = getCurrentManilaWeekStart()

  if (!coopId) {
    return (
      <div className="p-6">
        <h1 className="page-title">Cooperative Income Dashboard</h1>
        <div
          role="alert"
          className="card"
          style={{ marginTop: '1rem', padding: '1rem 1.25rem', borderColor: '#fca5a5', background: '#fef2f2', color: '#991b1b' }}
        >
          Your account is not linked to a cooperative yet. Please ask your DA-PCC Super Admin to assign your cooperative in User Management.
        </div>
      </div>
    )
  }

  const supabase = await createClient()
  const { cooperatives } = await loadScopedEnrichedCooperatives(supabase, { cooperativeId: coopId })
  const coopData = cooperatives[0] || null

  let farmers: FarmerProfile[] = []
  let entries: FarmerIncomeEntry[] = []
  let loadError: string | null = null
  let missingMigration = false

  try {
    const [farmerRows, rawEntries] = await Promise.all([
      fetchAllRows<FarmerProfile>(() =>
        supabase
          .from('coop_farmers')
          .select(FARMER_SELECT)
          .eq('cooperative_id', coopId)
          .order('full_name', { ascending: true }),
      ),
      fetchAllRows<FarmerIncomeEntry>(() =>
        supabase
          .from('farmer_income_entries')
          .select(ENTRY_SELECT)
          .eq('cooperative_id', coopId)
          .order('year', { ascending: false })
          .order('month', { ascending: false })
          .order('week_start', { ascending: false }),
      ),
    ])
    farmers = farmerRows
    entries = rawEntries.map(r => normalizeFarmerIncomeRow(r as unknown as Record<string, unknown>))
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load cooperative income data.'
    loadError = msg
    missingMigration = isMissingFarmerIncomeTableError(msg)
  }

  return (
    <CoopFarmerDashboard
      cooperative={coopData}
      initialFarmers={farmers}
      initialEntries={entries}
      currentWeekStart={currentWeekStart}
      loadError={loadError}
      missingMigration={missingMigration}
    />
  )
}
