import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const FARMER_SELECT =
  'id,cooperative_id,user_id,full_name,email,default_lactating_cows,is_active,created_by,created_at,updated_at,cooperatives(id,name,short_name,region,is_active)'

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = profile.role
    if (role !== 'super_admin' && role !== 'cooperative') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('coop_farmers')
      .select('id,cooperative_id,user_id,full_name,email,default_lactating_cows,is_active')
      .eq('id', id)
      .maybeSingle()

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 400 })
    if (!existing) return NextResponse.json({ error: 'Farmer not found.' }, { status: 404 })

    if (role === 'cooperative' && existing.cooperative_id !== profile.cooperative_id) {
      return NextResponse.json({ error: 'You can only manage farmers in your cooperative.' }, { status: 403 })
    }

    const body = (await request.json()) as Record<string, unknown>
    const updates: Record<string, unknown> = {}

    if (typeof body.full_name === 'string') {
      const name = body.full_name.trim()
      if (!name) return NextResponse.json({ error: 'Farmer full name cannot be empty.' }, { status: 400 })
      updates.full_name = name
    }

    if (body.default_lactating_cows !== undefined) {
      const n = Number(String(body.default_lactating_cows).replace(/,/g, '').trim())
      if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
        return NextResponse.json(
          { error: 'Default lactating cows must be a non-negative whole number.' },
          { status: 400 },
        )
      }
      updates.default_lactating_cows = n
    }

    if (typeof body.is_active === 'boolean') {
      updates.is_active = body.is_active
    }

    // Optional: attach login account to a previously coop-managed farmer
    let createdAuthUserId: string | null = null
    if (body.activate_login === true) {
      if (existing.user_id) {
        return NextResponse.json(
          { error: 'This farmer already has a login account.' },
          { status: 400 },
        )
      }
      const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const rawPassword = typeof body.password === 'string' ? body.password : ''
      if (!rawEmail || !rawEmail.includes('@')) {
        return NextResponse.json({ error: 'A valid email address is required.' }, { status: 400 })
      }
      if (rawPassword.length < 6) {
        return NextResponse.json({ error: 'Password must be at least 6 characters.' }, { status: 400 })
      }
      const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: rawEmail,
        password: rawPassword,
        email_confirm: true,
      })
      if (authErr || !authData.user) {
        return NextResponse.json(
          { error: authErr?.message || 'Failed to create login account.' },
          { status: 400 },
        )
      }
      createdAuthUserId = authData.user.id

      const targetName = typeof updates.full_name === 'string' ? updates.full_name : existing.full_name
      const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
        id: createdAuthUserId,
        email: rawEmail,
        full_name: targetName,
        role: 'farmer',
        center: null,
        cooperative_id: existing.cooperative_id,
      })
      if (profileErr) {
        await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId)
        return NextResponse.json({ error: profileErr.message }, { status: 400 })
      }
      updates.user_id = createdAuthUserId
      updates.email = rawEmail
    }

    // Optional: password reset for an existing linked farmer account
    if (typeof body.new_password === 'string' && body.new_password.length > 0) {
      if (!existing.user_id) {
        return NextResponse.json(
          { error: 'This farmer does not have a login account yet.' },
          { status: 400 },
        )
      }
      if (body.new_password.length < 6) {
        return NextResponse.json({ error: 'New password must be at least 6 characters.' }, { status: 400 })
      }
      const { error: pwdErr } = await supabaseAdmin.auth.admin.updateUserById(existing.user_id, {
        password: body.new_password,
      })
      if (pwdErr) {
        return NextResponse.json({ error: pwdErr.message }, { status: 400 })
      }
    }

    let updatedRow = existing
    if (Object.keys(updates).length > 0) {
      const { data: saved, error: updateErr } = await supabaseAdmin
        .from('coop_farmers')
        .update(updates)
        .eq('id', id)
        .select(FARMER_SELECT)
        .single()
      if (updateErr) {
        if (createdAuthUserId) {
          await supabaseAdmin.from('profiles').delete().eq('id', createdAuthUserId)
          await supabaseAdmin.auth.admin.deleteUser(createdAuthUserId)
        }
        return NextResponse.json({ error: updateErr.message }, { status: 400 })
      }
      updatedRow = saved as typeof existing

      if (existing.user_id && typeof updates.full_name === 'string') {
        await supabaseAdmin
          .from('profiles')
          .update({ full_name: updates.full_name })
          .eq('id', existing.user_id)
      }
    }

    return NextResponse.json({ farmer: updatedRow })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update farmer.' },
      { status: 500 },
    )
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = profile.role
    if (role !== 'super_admin' && role !== 'cooperative') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const { id } = await params
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('coop_farmers')
      .select('id,cooperative_id,user_id')
      .eq('id', id)
      .maybeSingle()

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 400 })
    if (!existing) return NextResponse.json({ error: 'Farmer not found.' }, { status: 404 })

    if (role === 'cooperative' && existing.cooperative_id !== profile.cooperative_id) {
      return NextResponse.json({ error: 'You can only remove farmers in your cooperative.' }, { status: 403 })
    }

    const { count } = await supabaseAdmin
      .from('farmer_income_entries')
      .select('id', { count: 'exact', head: true })
      .eq('farmer_id', id)

    if ((count || 0) > 0) {
      // Soft-deactivate to preserve historical income roll-ups
      const { error: deactErr } = await supabaseAdmin
        .from('coop_farmers')
        .update({ is_active: false })
        .eq('id', id)
      if (deactErr) return NextResponse.json({ error: deactErr.message }, { status: 400 })
      return NextResponse.json({ success: true, deactivated: true })
    }

    const { error: delErr } = await supabaseAdmin.from('coop_farmers').delete().eq('id', id)
    if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 })

    if (existing.user_id) {
      await supabaseAdmin.from('profiles').delete().eq('id', existing.user_id)
      await supabaseAdmin.auth.admin.deleteUser(existing.user_id)
    }

    return NextResponse.json({ success: true, deleted: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete farmer.' },
      { status: 500 },
    )
  }
}
