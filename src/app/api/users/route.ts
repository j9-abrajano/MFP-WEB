import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'super_admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const body = await request.json()
    const { email, password, full_name, role, center, cooperative_id } = body

    const isCoopScopedRole = role === 'cooperative' || role === 'farmer'
    if (isCoopScopedRole && (!cooperative_id || !String(cooperative_id).trim())) {
      return NextResponse.json(
        { error: 'Please select a Cooperative for cooperative and farmer accounts.' },
        { status: 400 },
      )
    }

    // 1. Create user in auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    })

    if (authError) return NextResponse.json({ error: authError.message }, { status: 400 })

    const newUserId = authData.user.id
    const targetCoopId = isCoopScopedRole ? String(cooperative_id).trim() : null

    // 2. Insert into profiles
    const { error: profileError } = await supabaseAdmin.from('profiles').insert({
      id: newUserId,
      email,
      full_name,
      role,
      center: isCoopScopedRole ? null : (center || null),
      cooperative_id: targetCoopId,
    })

    if (profileError) {
      // Rollback auth user
      await supabaseAdmin.auth.admin.deleteUser(newUserId)
      return NextResponse.json({ error: profileError.message }, { status: 400 })
    }

    // 3. Auto-link/create coop_farmers record when creating a 'farmer' account
    if (role === 'farmer' && targetCoopId) {
      const { error: farmerErr } = await supabaseAdmin.from('coop_farmers').insert({
        cooperative_id: targetCoopId,
        user_id: newUserId,
        full_name: String(full_name || email).trim(),
        email: String(email).trim().toLowerCase(),
        default_lactating_cows: 0,
        is_active: true,
        created_by: user.id,
      })
      // Ignore missing-table error if migration hasn't been executed yet
      if (farmerErr && !farmerErr.message.toLowerCase().includes('coop_farmers')) {
        await supabaseAdmin.from('profiles').delete().eq('id', newUserId)
        await supabaseAdmin.auth.admin.deleteUser(newUserId)
        return NextResponse.json({ error: farmerErr.message }, { status: 400 })
      }
    }

    return NextResponse.json({ success: true, user: authData.user })

  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unexpected error' }, { status: 500 })
  }
}
