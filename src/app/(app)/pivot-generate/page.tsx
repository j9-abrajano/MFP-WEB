import { redirect } from 'next/navigation'
import { PivotGenerateWorkspace } from '@/components/pivot/PivotGenerateWorkspace'
import { getCurrentUser } from '@/lib/auth-session'
import { loadPivotRecords } from '@/lib/pivot-data'
import { parsePivotSource } from '@/lib/pivot-schema'
import { createClient } from '@/lib/supabase/server'

export default async function PivotGeneratePage({
  searchParams,
}: {
  searchParams: Promise<{ source?: string; history?: string }>
}) {
  const { user, profile } = await getCurrentUser()
  if (!user) redirect('/login')
  if (profile?.role === 'cooperative') redirect('/coop-income')
  if (profile?.role === 'farmer') redirect('/farmer-income')

  if (!profile) {
    return (
      <div className="p-6">
        <h1 className="page-title">Pivot Generate</h1>
        <p role="alert" className="mt-3 text-red-700">
          Could not determine your account profile. Please contact an administrator.
        </p>
      </div>
    )
  }

  const params = await searchParams
  const allowFarmerIncome = profile.role === 'super_admin' || profile.role === 'encoder'
  const rawSource = parsePivotSource(params.source)
  const source = rawSource === 'farmer_income' && !allowFarmerIncome ? 'mfp' : rawSource
  const includeHistorical = params.history === '1' && source === 'mfp'

  const supabase = await createClient()
  const { records, scopedCenter, error } = await loadPivotRecords(supabase, profile, {
    source,
    includeHistorical,
  })

  return (
    <PivotGenerateWorkspace
      key={source}
      source={source}
      includeHistorical={includeHistorical}
      allowFarmerIncome={allowFarmerIncome}
      records={records}
      scopedCenter={scopedCenter}
      loadError={error}
    />
  )
}
