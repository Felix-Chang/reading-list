import { auth, currentUser } from '@clerk/nextjs/server'
import { createServiceClient } from '@/lib/supabase/server'

/**
 * GET /api/profile
 *
 * Auto-creates or updates the user's profile on first login.
 * Called during SSR in app/page.tsx after authentication.
 *
 * Uses service role client to bypass RLS (trusted server operation).
 */
export async function GET() {
  try {
    console.log('=== Profile endpoint called ===')

    const { userId } = await auth()
    console.log('userId:', userId)
    if (!userId) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const user = await currentUser()
    console.log('user:', user?.id, user?.firstName, user?.imageUrl)
    if (!user) {
      return Response.json({ error: 'User not found' }, { status: 404 })
    }

    const supabase = createServiceClient()

    // Upsert profile: create if not exists, update if exists
    const { data, error } = await supabase
      .from('profiles')
      .upsert({
        id: userId,
        display_name: user.fullName ?? user.firstName ?? 'User',
        avatar_url: user.imageUrl,
      })
      .select()

    console.log('Upsert result:', { data, error })

    if (error) {
      console.error('Profile upsert error:', error)
      return Response.json({ error: error.message }, { status: 500 })
    }

    return Response.json({ ok: true, data })
  } catch (error) {
    console.error('Profile endpoint error:', error)
    return Response.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 }
    )
  }
}
