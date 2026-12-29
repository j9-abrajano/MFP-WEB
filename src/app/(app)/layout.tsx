import { redirect } from 'next/navigation'
import Sidebar from '@/components/Sidebar'
import { AppShell } from '@/components/AppShell'
import { getCurrentUser } from '@/lib/auth-session'
import { createClient } from '@/lib/supabase/server'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await getCurrentUser()

  if (!user) redirect('/login')

  let cooperativeName = ''
  if ((profile?.role === 'cooperative' || profile?.role === 'farmer') && profile.cooperative_id) {
    const supabase = await createClient()
    const { data: coop } = await supabase
      .from('cooperatives')
      .select('name,short_name')
      .eq('id', profile.cooperative_id)
      .maybeSingle()
    cooperativeName = coop?.short_name || coop?.name || ''
  }

  return (
    <AppShell
      userId={user.id}
      userRole={profile?.role ?? 'viewer'}
      userName={profile?.full_name ?? user.email ?? ''}
      cooperativeName={cooperativeName}
      sidebar={
        <Sidebar
          userRole={profile?.role ?? 'viewer'}
          userCenter={profile?.center ?? ''}
          userName={profile?.full_name ?? user.email ?? ''}
          cooperativeName={cooperativeName}
        />
      }
    >
      {children}
    </AppShell>
  )
}
