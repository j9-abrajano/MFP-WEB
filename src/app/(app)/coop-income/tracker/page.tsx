import { redirect } from 'next/navigation'
import { CoopIncomeTracker } from '@/components/coop-income/CoopIncomeTracker'
import { getCurrentUser } from '@/lib/auth-session'
import {
  enrichIncomeRecordsWithCooperatives,
  getCurrentManilaWeekStart,
  isMissingTableError,
  normalizeIncomeRow,
  type CoopIncomeRecord,
} from '@/lib/coop-income'
import { loadEnrichedCooperatives } from '@/lib/coop-regions'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'

export default async function CoopIncomeTrackerPage() {
  const { user, profile } = await getCurrentUser()
  if (!user) redirect('/login')

  if (profile?.role === 'cooperative') {
    redirect('/coop-income')
  }
  if (profile?.role !== 'super_admin' && profile?.role !== 'encoder') {
    redirect('/dashboard')
  }

  const supabase = await createClient()
  const currentWeekStart = getCurrentManilaWeekStart()

  const { cooperatives, error: coopsError } = await loadEnrichedCooperatives(supabase)

  let entries: CoopIncomeRecord[] = []
  let loadError: string | null = coopsError || null
  let missingMigration = false

  try {
    const rawRows = await fetchAllRows<CoopIncomeRecord>(() =>
      supabase
        .from('cooperative_weekly_income')
        .select(
          'id,cooperative_id,week_start,week_end,year,quarter,month,week_number,estimated_income,mfp_income,other_income,active_farmers,milk_volume_liters,remarks,submitted_by,created_at,updated_at,cooperatives(id,name,short_name,region,is_active)',
        )
        .order('week_start', { ascending: false })
        .order('id', { ascending: true }),
    )
    entries = enrichIncomeRecordsWithCooperatives(
      rawRows.map(normalizeIncomeRow),
      cooperatives,
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load weekly income entries.'
    loadError = msg
    missingMigration = isMissingTableError(msg)
  }

  return (
    <CoopIncomeTracker
      cooperatives={cooperatives}
      initialEntries={entries}
      currentWeekStart={currentWeekStart}
      canEdit={profile.role === 'super_admin'}
      userRole={profile.role}
      loadError={loadError}
      missingMigration={missingMigration}
    />
  )
}
