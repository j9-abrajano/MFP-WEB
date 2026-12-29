import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'super_admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { id } = await params
    const body = await request.json()
    const { full_name, role, center, cooperative_id } = body

    const isCoopScopedRole = role === 'cooperative' || role === 'farmer'
    if (isCoopScopedRole && (!cooperative_id || !String(cooperative_id).trim())) {
      return NextResponse.json(
        { error: 'Please select a Cooperative for cooperative and farmer accounts.' },
        { status: 400 },
      )
    }

    const targetCoopId = isCoopScopedRole ? String(cooperative_id).trim() : null

    const { error } = await supabaseAdmin.from('profiles').update({
      full_name,
      role,
      center: isCoopScopedRole ? null : (center || null),
      cooperative_id: targetCoopId,
    }).eq('id', id)

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })

    if (role === 'farmer' && targetCoopId) {
      const { data: existingFarmer } = await supabaseAdmin
        .from('coop_farmers')
        .select('id')
        .eq('user_id', id)
        .maybeSingle()
      if (existingFarmer?.id) {
        await supabaseAdmin
          .from('coop_farmers')
          .update({ full_name, cooperative_id: targetCoopId })
          .eq('id', existingFarmer.id)
      }
    }

    return NextResponse.json({ success: true })

  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unexpected error' }, { status: 500 })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
    if (profile?.role !== 'super_admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

    const { id } = await params

    // Clean up linked coop_farmers row (delete if no entries; otherwise detach login & deactivate)
    const { data: linkedFarmer } = await supabaseAdmin
      .from('coop_farmers')
      .select('id')
      .eq('user_id', id)
      .maybeSingle()

    if (linkedFarmer?.id) {
      const { count: entryCount } = await supabaseAdmin
        .from('farmer_income_entries')
        .select('id', { count: 'exact', head: true })
        .eq('farmer_id', linkedFarmer.id)

      if ((entryCount || 0) > 0) {
        await supabaseAdmin
          .from('coop_farmers')
          .update({ is_active: false, user_id: null })
          .eq('id', linkedFarmer.id)
      } else {
        await supabaseAdmin.from('coop_farmers').delete().eq('id', linkedFarmer.id)
      }
    }

    // Delete from auth (cascades to public.profiles typically, but let's do both just in case)
    await supabaseAdmin.from('profiles').delete().eq('id', id)
    const { error } = await supabaseAdmin.auth.admin.deleteUser(id)

    if (error) return NextResponse.json({ error: error.message }, { status: 400 })

    return NextResponse.json({ success: true })

  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unexpected error' }, { status: 500 })
  }
}
