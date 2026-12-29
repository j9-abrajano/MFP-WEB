import { redirect } from 'next/navigation'
import { TableGeneratorWorkspace } from '@/components/table-generator/TableGeneratorWorkspace'
import { getCurrentUser } from '@/lib/auth-session'
import { loadTableGeneratorRecords } from '@/lib/table-generator-data'
import { parseTableSource } from '@/lib/table-generator-schema'
import { createClient } from '@/lib/supabase/server'

export default async function TableGeneratorPage({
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
        <h1 className="page-title">Table Generator</h1>
        <p role="alert" className="mt-3 text-red-700">
          Could not determine your account profile. Please contact an administrator.
        </p>
      </div>
    )
  }

  const params = await searchParams
  const allowCoopIncome = profile.role === 'super_admin' || profile.role === 'encoder'
  const source = parseTableSource(params.source, allowCoopIncome)
  const includeHistorical = params.history === '1' && source === 'mfp'

  const supabase = await createClient()
  const { records, scopedCenter, error } = await loadTableGeneratorRecords(supabase, profile, {
    source,
    includeHistorical,
  })

  return (
    <TableGeneratorWorkspace
      key={source}
      source={source}
      includeHistorical={includeHistorical}
      allowCoopIncome={allowCoopIncome}
      records={records}
      scopedCenter={scopedCenter}
      loadError={error}
    />
  )
}
