import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { supabaseAdmin } from '@/lib/supabase/service'

const VALID_STATUSES = ['unread', 'in_progress', 'done'] as const

export async function GET(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const statusFilter = searchParams.get('status')
  const cursor = searchParams.get('cursor') // ISO timestamp for pagination
  const limit = Math.min(parseInt(searchParams.get('limit') ?? '100', 10), 200)

  let query = supabaseAdmin
    .from('items')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (statusFilter) {
    query = query.eq('status', statusFilter)
  }

  // Cursor-based pagination: return items created before the cursor timestamp
  if (cursor) {
    query = query.lt('created_at', cursor)
  }

  const { data, error } = await query

  if (error) {
    console.error('GET /api/items error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json(data ?? [])
}

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await req.json()
    const {
      url,
      title,
      description,
      thumbnail_url,
      favicon_url,
      content_type = 'link',
      source = 'manual',
      estimated_minutes,
      notes,
      tags = [],
    } = body

    if (!title || typeof title !== 'string' || title.trim() === '') {
      return NextResponse.json({ error: 'title is required' }, { status: 400 })
    }

    // Insert item
    const { data: item, error } = await supabaseAdmin
      .from('items')
      .insert({
        user_id: userId,
        url: url ?? null,
        title: title.trim(),
        description: description ?? null,
        thumbnail_url: thumbnail_url ?? null,
        favicon_url: favicon_url ?? null,
        content_type,
        source,
        status: 'unread',
        estimated_minutes: estimated_minutes ?? null,
        tags: Array.isArray(tags) ? tags : [],
        notes: notes ?? null,
        skip_count: 0,
        enrichment_status: 'done',
      })
      .select()
      .single()

    if (error) {
      console.error('Supabase insert error:', error)
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    return NextResponse.json(item, { status: 201 })
  } catch (err) {
    console.error('POST /api/items error:', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const body = await req.json()
    const { id, ...updates } = body

    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }

    // Validate status enum before hitting the DB
    if (updates.status !== undefined && !VALID_STATUSES.includes(updates.status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` },
        { status: 400 }
      )
    }

    // Only allow patching these fields
    const allowed = [
      'status',
      'skip_count',
      'last_skipped_at',
      'notes',
      'consumed_at',
      'tags',
      'title',
      'url',
      'estimated_minutes',
      'content_type',
    ]
    const patch: Record<string, unknown> = {}
    for (const key of allowed) {
      if (key in updates) patch[key] = updates[key]
    }

    if (updates.status === 'done' && !patch.consumed_at) {
      patch.consumed_at = new Date().toISOString()
    }

    const { data: item, error } = await supabaseAdmin
      .from('items')
      .update(patch)
      .eq('id', id)
      .eq('user_id', userId) // Ensure user owns this item
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 })
    }

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 })
    }

    return NextResponse.json(item)
  } catch {
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')

  if (!id) {
    return NextResponse.json({ error: 'id is required' }, { status: 400 })
  }

  const { error } = await supabaseAdmin
    .from('items')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
