import { currentUser } from '@clerk/nextjs/server'
import { createServiceClient } from '@/lib/supabase/server'
import { DashboardClient } from '@/components/DashboardClient'
import type { Item } from '@/lib/types'

export default async function DashboardPage() {
  const user = await currentUser()
  const firstName =
    user?.firstName ||
    user?.emailAddresses[0]?.emailAddress?.split('@')[0] ||
    'Reader'

  let initialItems: Item[] = []
  let tagFocusMap: Record<string, boolean> = {}

  if (user) {
    const supabase = createServiceClient()

    // Auto-create or update profile on login (Clerk → Supabase)
    await supabase.from('profiles').upsert({
      id: user.id,
      display_name: user.fullName ?? user.firstName ?? 'User',
      avatar_url: user.imageUrl,
    })

    // Fetch unread + in_progress items (capped at 100)
    const [itemsResult, tagsResult] = await Promise.all([
      supabase
        .from('items')
        .select('*')
        .eq('user_id', user.id)
        .neq('status', 'done')
        .order('created_at', { ascending: false })
        .limit(100),
      supabase
        .from('tags')
        .select('name, is_focus')
        .eq('user_id', user.id),
    ])

    if (itemsResult.error) {
      console.error('Failed to fetch items:', itemsResult.error)
    } else {
      initialItems = (itemsResult.data ?? []) as Item[]
    }

    if (!tagsResult.error && tagsResult.data) {
      for (const tag of tagsResult.data) {
        tagFocusMap[tag.name] = tag.is_focus ?? false
      }
    }
  }

  return (
    <DashboardClient
      initialItems={initialItems}
      firstName={firstName}
      tagFocusMap={tagFocusMap}
    />
  )
}
