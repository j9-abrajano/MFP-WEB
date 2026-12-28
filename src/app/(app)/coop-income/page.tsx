import { redirect } from 'next/navigation'
import { CoopWeeklyPortal } from '@/components/coop-income/CoopWeeklyPortal'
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

export default async function CoopIncomePortalPage() {
  const { user, profile } = await getCurrentUser()
  if (!user) redirect('/login')

  if (profile?.role === 'super_admin' || profile?.role === 'encoder') {
    redirect('/coop-income/tracker')
  }
  if (profile?.role !== 'cooperative') {
    redirect('/dashboard')
  }

  const coopId = profile.cooperative_id?.trim() || ''
  const currentWeekStart = getCurrentManilaWeekStart()

  if (!coopId) {
    return (
      <div className="p-6">
        <h1 className="page-title">Weekly Income Portal</h1>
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
  const { cooperatives: enrichedCoops } = await loadEnrichedCooperatives(supabase, coopId)
  const coopData = enrichedCoops[0] || null

  let entries: CoopIncomeRecord[] = []
  let loadError: string | null = null
  let missingMigration = false

  try {
    const rawRows = await fetchAllRows<CoopIncomeRecord>(() =>
      supabase
        .from('cooperative_weekly_income')
        .select(
          'id,cooperative_id,week_start,week_end,year,quarter,month,week_number,estimated_income,mfp_income,other_income,active_farmers,milk_volume_liters,remarks,submitted_by,created_at,updated_at,cooperatives(id,name,short_name,region,is_active)',
        )
        .eq('cooperative_id', coopId)
        .order('week_start', { ascending: false }),
    )
    entries = enrichIncomeRecordsWithCooperatives(
      rawRows.map(normalizeIncomeRow),
      enrichedCoops,
    )
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to load weekly income entries.'
    loadError = msg
    missingMigration = isMissingTableError(msg)
  }

  return (
    <CoopWeeklyPortal
      cooperative={coopData}
      initialEntries={entries}
      currentWeekStart={currentWeekStart}
      loadError={loadError}
      missingMigration={missingMigration}
    />
  )
}
