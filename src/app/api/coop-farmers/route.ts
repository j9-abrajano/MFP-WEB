import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-session'
import { loadScopedEnrichedCooperatives } from '@/lib/coop-regions'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { fetchAllRows } from '@/lib/supabase-paginate'
import type { FarmerProfile } from '@/lib/farmer-income'

const FARMER_SELECT =
  'id,cooperative_id,user_id,full_name,email,default_lactating_cows,is_active,created_by,created_at,updated_at,cooperatives(id,name,short_name,region,is_active)'

function parseNonNegInt(raw: unknown, fallback = 0): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') return fallback
  const n = Number(String(raw).replace(/,/g, '').trim())
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return null
  return n
}

export async function GET(request: Request) {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = profile.role
    if (role !== 'super_admin' && role !== 'encoder' && role !== 'cooperative' && role !== 'farmer') {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const url = new URL(request.url)
    const coopParam = (url.searchParams.get('cooperative_id') || '').trim() || undefined
    const supabase = await createClient()

    if (role === 'farmer') {
      const { data, error } = await supabase
        .from('coop_farmers')
        .select(FARMER_SELECT)
        .eq('user_id', user.id)
      if (error) return NextResponse.json({ error: error.message }, { status: 400 })
      return NextResponse.json({ farmers: data || [] })
    }

    if (role === 'cooperative') {
      const coopId = profile.cooperative_id?.trim()
      if (!coopId) {
        return NextResponse.json({ error: 'No cooperative is assigned to this account.' }, { status: 400 })
      }
      const rows = await fetchAllRows<FarmerProfile>(() =>
        supabase
          .from('coop_farmers')
          .select(FARMER_SELECT)
          .eq('cooperative_id', coopId)
          .order('full_name', { ascending: true }),
      )
      return NextResponse.json({ farmers: rows })
    }

    if (role === 'encoder') {
      const { allowedCoopIds } = await loadScopedEnrichedCooperatives(supabase, {
        isCenterScoped: true,
        center: profile.center,
      })
      if (!allowedCoopIds || allowedCoopIds.length === 0) {
        return NextResponse.json({ farmers: [] })
      }
      const scopedIds = coopParam
        ? allowedCoopIds.filter(id => id === coopParam)
        : allowedCoopIds
      if (scopedIds.length === 0) {
        return NextResponse.json({ farmers: [] })
      }
      const rows = await fetchAllRows<FarmerProfile>(() =>
        supabase
          .from('coop_farmers')
          .select(FARMER_SELECT)
          .in('cooperative_id', scopedIds)
          .order('full_name', { ascending: true }),
      )
      return NextResponse.json({ farmers: rows })
    }

    // super_admin
    const rows = await fetchAllRows<FarmerProfile>(() => {
      let q = supabase
        .from('coop_farmers')
        .select(FARMER_SELECT)
        .order('full_name', { ascending: true })
      if (coopParam) q = q.eq('cooperative_id', coopParam)
      return q
    })
    return NextResponse.json({ farmers: rows })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load farmers.' },
      { status: 500 },
    )
  }
}

export async function POST(request: Request) {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const role = profile.role
    if (role !== 'super_admin' && role !== 'cooperative') {
      return NextResponse.json(
        { error: 'Only Cooperatives and Super Admin can create farmer profiles.' },
        { status: 403 },
      )
    }

    const body = (await request.json()) as Record<string, unknown>

    let targetCoopId = ''
    if (role === 'cooperative') {
      targetCoopId = profile.cooperative_id?.trim() || ''
      if (!targetCoopId) {
        return NextResponse.json(
          { error: 'Your account is not linked to a cooperative yet.' },
          { status: 400 },
        )
      }
    } else {
      targetCoopId = typeof body.cooperative_id === 'string' ? body.cooperative_id.trim() : ''
      if (!targetCoopId) {
        return NextResponse.json({ error: 'Please select a cooperative.' }, { status: 400 })
      }
    }

    const fullName = typeof body.full_name === 'string' ? body.full_name.trim() : ''
    if (!fullName) {
      return NextResponse.json({ error: 'Farmer full name is required.' }, { status: 400 })
    }

    const defaultCows = parseNonNegInt(body.default_lactating_cows, 0)
    if (defaultCows === null) {
      return NextResponse.json(
        { error: 'Default lactating cows must be a non-negative whole number.' },
        { status: 400 },
      )
    }

    const createLogin = body.create_login !== false
    let email: string | null = null
    let newUserId: string | null = null

    if (createLogin) {
      const rawEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      const rawPassword = typeof body.password === 'string' ? body.password : ''
      if (!rawEmail || !rawEmail.includes('@')) {
        return NextResponse.json(
          { error: 'A valid email address is required to create a farmer login.' },
          { status: 400 },
        )
      }
      if (rawPassword.length < 6) {
        return NextResponse.json(
          { error: 'Password must be at least 6 characters.' },
          { status: 400 },
        )
      }
      email = rawEmail

      const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: rawEmail,
        password: rawPassword,
        email_confirm: true,
      })
      if (authErr || !authData.user) {
        return NextResponse.json(
          { error: authErr?.message || 'Failed to create farmer login account.' },
          { status: 400 },
        )
      }
      newUserId = authData.user.id

      const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
        id: newUserId,
        email: rawEmail,
        full_name: fullName,
        role: 'farmer',
        center: null,
        cooperative_id: targetCoopId,
      })
      if (profileErr) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId)
        return NextResponse.json({ error: profileErr.message }, { status: 400 })
      }
    } else {
      email = null
    }

    const { data: farmerRow, error: farmerErr } = await supabaseAdmin
      .from('coop_farmers')
      .insert({
        cooperative_id: targetCoopId,
        user_id: newUserId,
        full_name: fullName,
        email,
        default_lactating_cows: defaultCows,
        is_active: true,
        created_by: user.id,
      })
      .select(FARMER_SELECT)
      .single()

    if (farmerErr) {
      if (newUserId) {
        await supabaseAdmin.from('profiles').delete().eq('id', newUserId)
        await supabaseAdmin.auth.admin.deleteUser(newUserId)
      }
      return NextResponse.json({ error: farmerErr.message }, { status: 400 })
    }

    return NextResponse.json({ farmer: farmerRow })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create farmer.' },
      { status: 500 },
    )
  }
}
