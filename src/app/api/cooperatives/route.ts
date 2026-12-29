import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-session'
import {
  normalizeRegionLabel,
  sortRegions,
  type CoopOption,
} from '@/lib/coop-income'
import { loadScopedEnrichedCooperatives } from '@/lib/coop-regions'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

function parseRegionsInput(rawRegions: unknown, rawRegion: unknown): string[] {
  const collected: string[] = []
  if (Array.isArray(rawRegions)) {
    for (const item of rawRegions) {
      const norm = normalizeRegionLabel(typeof item === 'string' ? item : String(item ?? ''))
      if (norm) collected.push(norm)
    }
  } else if (typeof rawRegion === 'string' && rawRegion.trim()) {
    for (const part of rawRegion.split(',')) {
      const norm = normalizeRegionLabel(part)
      if (norm) collected.push(norm)
    }
  }
  return sortRegions(collected)
}

export async function GET() {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()
    const role = profile.role

    const scope =
      role === 'cooperative' || role === 'farmer'
        ? { cooperativeId: profile.cooperative_id?.trim() || '__none__' }
        : role === 'encoder'
        ? { isCenterScoped: true, center: profile.center }
        : {}

    const { cooperatives, error } = await loadScopedEnrichedCooperatives(supabase, scope)
    if (error) {
      return NextResponse.json({ error }, { status: 400 })
    }

    return NextResponse.json({ cooperatives })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load cooperatives.' },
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
    if (profile.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only Super Admin can add cooperatives.' },
        { status: 403 },
      )
    }

    const body = (await request.json()) as Record<string, unknown>
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    if (!name) {
      return NextResponse.json({ error: 'Cooperative / Enterprise name is required.' }, { status: 400 })
    }
    if (name.length > 200) {
      return NextResponse.json({ error: 'Name cannot exceed 200 characters.' }, { status: 400 })
    }

    const shortNameRaw = typeof body.short_name === 'string' ? body.short_name.trim() : ''
    if (shortNameRaw.length > 80) {
      return NextResponse.json({ error: 'Short name cannot exceed 80 characters.' }, { status: 400 })
    }
    const shortName = shortNameRaw || null
    const regions = parseRegionsInput(body.regions, body.region)
    const regionStr = regions.length > 0 ? regions.join(', ') : null

    // Reject case-insensitive duplicate names
    const { data: existingDup, error: dupErr } = await supabaseAdmin
      .from('cooperatives')
      .select('id,name')
      .ilike('name', name.replace(/[%_\\]/g, '\\$&'))
      .maybeSingle()

    if (dupErr) {
      return NextResponse.json({ error: dupErr.message }, { status: 400 })
    }
    if (existingDup) {
      return NextResponse.json(
        { error: `A cooperative named "${existingDup.name}" already exists.` },
        { status: 409 },
      )
    }

    // Validate optional login creation before inserting the cooperative
    const createLogin = body.create_login === true
    let loginEmail = ''
    let loginPassword = ''
    let contactName = name
    if (createLogin) {
      loginEmail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      loginPassword = typeof body.password === 'string' ? body.password : ''
      const rawContact = typeof body.contact_name === 'string' ? body.contact_name.trim() : ''
      contactName = rawContact || name

      if (!loginEmail || !loginEmail.includes('@')) {
        return NextResponse.json(
          { error: 'A valid login email address is required.' },
          { status: 400 },
        )
      }
      if (loginPassword.length < 6) {
        return NextResponse.json(
          { error: 'Password must be at least 6 characters.' },
          { status: 400 },
        )
      }
    }

    const { data: inserted, error: insErr } = await supabaseAdmin
      .from('cooperatives')
      .insert({
        name,
        short_name: shortName,
        region: regionStr,
        is_active: true,
      })
      .select('id,name,short_name,region,is_active')
      .single()

    if (insErr || !inserted) {
      return NextResponse.json(
        { error: insErr?.message || 'Failed to create cooperative.' },
        { status: 400 },
      )
    }

    const newCoop: CoopOption = {
      ...(inserted as CoopOption),
      regions,
    }

    let loginCreated = false
    if (createLogin) {
      const { data: authData, error: authErr } = await supabaseAdmin.auth.admin.createUser({
        email: loginEmail,
        password: loginPassword,
        email_confirm: true,
      })

      if (authErr || !authData.user) {
        return NextResponse.json(
          {
            cooperative: newCoop,
            loginCreated: false,
            error: `Cooperative saved, but login account failed: ${authErr?.message || 'Unknown error'}`,
          },
          { status: 207 },
        )
      }

      const newUserId = authData.user.id
      const { error: profileErr } = await supabaseAdmin.from('profiles').insert({
        id: newUserId,
        email: loginEmail,
        full_name: contactName,
        role: 'cooperative',
        center: null,
        cooperative_id: newCoop.id,
      })

      if (profileErr) {
        await supabaseAdmin.auth.admin.deleteUser(newUserId)
        return NextResponse.json(
          {
            cooperative: newCoop,
            loginCreated: false,
            error: `Cooperative saved, but profile creation failed: ${profileErr.message}`,
          },
          { status: 207 },
        )
      }
      loginCreated = true
    }

    return NextResponse.json({ cooperative: newCoop, loginCreated })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to create cooperative.' },
      { status: 500 },
    )
  }
}
