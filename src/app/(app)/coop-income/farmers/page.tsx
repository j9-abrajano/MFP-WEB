import { redirect } from 'next/navigation'
import { CoopFarmersManager } from '@/components/farmer-income/CoopFarmersManager'
import { getCurrentUser } from '@/lib/auth-session'
import { loadScopedEnrichedCooperatives } from '@/lib/coop-regions'
import { isMissingFarmerIncomeTableError, type FarmerProfile } from '@/lib/farmer-income'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'

export default async function CoopFarmersPage() {
  const { user, profile } = await getCurrentUser()
  if (!user) redirect('/login')

  if (profile?.role === 'farmer') redirect('/farmer-income')
  if (profile?.role === 'super_admin' || profile?.role === 'encoder') redirect('/coop-income/tracker')
  if (profile?.role !== 'cooperative') redirect('/dashboard')

  const coopId = profile.cooperative_id?.trim() || ''
  if (!coopId) redirect('/coop-income')

  const supabase = await createClient()
  const { cooperatives } = await loadScopedEnrichedCooperatives(supabase, { cooperativeId: coopId })

  let farmers: FarmerProfile[] = []
  let loadError: string | null = null
  let missingMigration = false

  try {
    farmers = await fetchAllRows<FarmerProfile>(() =>
      supabase
        .from('coop_farmers')
        .select('id,cooperative_id,user_id,full_name,email,default_lactating_cows,is_active,created_by,created_at,updated_at')
        .eq('cooperative_id', coopId)
        .order('full_name', { ascending: true }),
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load farmers.'
    loadError = msg
    missingMigration = isMissingFarmerIncomeTableError(msg)
  }

  return (
    <CoopFarmersManager
      cooperative={cooperatives[0] || null}
      initialFarmers={farmers}
      loadError={loadError}
      missingMigration={missingMigration}
    />
  )
}
