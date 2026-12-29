import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth-session'
import {
  normalizeRegionLabel,
  sortRegions,
  type CoopOption,
} from '@/lib/coop-income'
import { supabaseAdmin } from '@/lib/supabase/admin'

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

async function countTableRefs(
  table: string,
  column: string,
  coopId: string,
): Promise<number> {
  try {
    const { count, error } = await supabaseAdmin
      .from(table)
      .select('id', { count: 'exact', head: true })
      .eq(column, coopId)
    if (error) return 0
    return count || 0
  } catch {
    return 0
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, profile } = await getCurrentUser()
    if (!user || !profile) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (profile.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only Super Admin can update cooperatives.' },
        { status: 403 },
      )
    }

    const { id } = await params
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('cooperatives')
      .select('id,name,short_name,region,is_active')
      .eq('id', id)
      .maybeSingle()

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 400 })
    if (!existing) return NextResponse.json({ error: 'Cooperative not found.' }, { status: 404 })

    const body = (await request.json()) as Record<string, unknown>
    const updates: Record<string, unknown> = {}

    if (typeof body.name === 'string') {
      const name = body.name.trim()
      if (!name) {
        return NextResponse.json({ error: 'Cooperative / Enterprise name cannot be empty.' }, { status: 400 })
      }
      if (name.length > 200) {
        return NextResponse.json({ error: 'Name cannot exceed 200 characters.' }, { status: 400 })
      }
      const { data: dup } = await supabaseAdmin
        .from('cooperatives')
        .select('id,name')
        .ilike('name', name.replace(/[%_\\]/g, '\\$&'))
        .neq('id', id)
        .maybeSingle()
      if (dup) {
        return NextResponse.json(
          { error: `A cooperative named "${dup.name}" already exists.` },
          { status: 409 },
        )
      }
      updates.name = name
    }

    if (body.short_name !== undefined) {
      const shortName = typeof body.short_name === 'string' ? body.short_name.trim() : ''
      if (shortName.length > 80) {
        return NextResponse.json({ error: 'Short name cannot exceed 80 characters.' }, { status: 400 })
      }
      updates.short_name = shortName || null
    }

    let regionsOverride: string[] | undefined
    if (body.regions !== undefined || body.region !== undefined) {
      const regions = parseRegionsInput(body.regions, body.region)
      regionsOverride = regions
      updates.region = regions.length > 0 ? regions.join(', ') : null
    }

    if (typeof body.is_active === 'boolean') {
      updates.is_active = body.is_active
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ cooperative: existing })
    }

    const { data: saved, error: updErr } = await supabaseAdmin
      .from('cooperatives')
      .update(updates)
      .eq('id', id)
      .select('id,name,short_name,region,is_active')
      .single()

    if (updErr || !saved) {
      return NextResponse.json(
        { error: updErr?.message || 'Failed to update cooperative.' },
        { status: 400 },
      )
    }

    const cooperative: CoopOption = {
      ...(saved as CoopOption),
      regions: regionsOverride ?? parseRegionsInput(undefined, saved.region),
    }

    return NextResponse.json({ cooperative })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to update cooperative.' },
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
    if (profile.role !== 'super_admin') {
      return NextResponse.json(
        { error: 'Only Super Admin can remove cooperatives.' },
        { status: 403 },
      )
    }

    const { id } = await params
    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from('cooperatives')
      .select('id,name')
      .eq('id', id)
      .maybeSingle()

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 400 })
    if (!existing) return NextResponse.json({ error: 'Cooperative not found.' }, { status: 404 })

    const counts = await Promise.all([
      countTableRefs('sbfp_data', 'supplier_id', id),
      countTableRefs('mfp_program_procurement', 'supplier_id', id),
      countTableRefs('mfp_data', 'supplier_id', id),
      countTableRefs('coop_farmers', 'cooperative_id', id),
      countTableRefs('farmer_income_entries', 'cooperative_id', id),
      countTableRefs('profiles', 'cooperative_id', id),
    ])

    const totalRefs = counts.reduce((s, c) => s + c, 0)
    if (totalRefs > 0) {
      const { error: deactErr } = await supabaseAdmin
        .from('cooperatives')
        .update({ is_active: false })
        .eq('id', id)
      if (deactErr) return NextResponse.json({ error: deactErr.message }, { status: 400 })
      return NextResponse.json({ success: true, deactivated: true })
    }

    const { error: delErr } = await supabaseAdmin.from('cooperatives').delete().eq('id', id)
    if (delErr) return NextResponse.json({ error: delErr.message }, { status: 400 })

    return NextResponse.json({ success: true, deleted: true })
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to delete cooperative.' },
      { status: 500 },
    )
  }
}
