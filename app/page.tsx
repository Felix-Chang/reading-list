import { UserButton } from '@clerk/nextjs'
import { currentUser } from '@clerk/nextjs/server'
import { createServiceClient } from '@/lib/supabase/server'
import { Plus } from 'lucide-react'

export default async function DashboardPage() {
  const user = await currentUser()
  const firstName = user?.firstName || user?.emailAddresses[0]?.emailAddress?.split('@')[0] || 'Reader'

  // Auto-create profile on first login (Clerk → Supabase)
  console.log('=== DashboardPage: user =', user?.id ?? 'null')
  if (user) {
    const supabase = createServiceClient()
    console.log('=== Supabase URL:', process.env.NEXT_PUBLIC_SUPABASE_URL)
    console.log('=== Service key set:', !!process.env.SUPABASE_SERVICE_ROLE_KEY)
    const { data, error } = await supabase.from('profiles').upsert({
      id: user.id,
      display_name: user.fullName ?? user.firstName ?? 'User',
      avatar_url: user.imageUrl,
    }).select()
    console.log('=== Upsert result:', JSON.stringify({ data, error }))
  }

  return (
    <div className="flex h-screen bg-background">
      {/* Sidebar */}
      <aside className="w-80 border-r border-border bg-white flex flex-col">
        {/* Header */}
        <div className="border-b border-border px-6 py-5">
          <div className="flex items-baseline justify-between mb-4">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Reading List</h1>
            <UserButton afterSignOutUrl="/login" />
          </div>
          <p className="text-xs text-muted-foreground">
            Welcome back, {firstName}
          </p>
        </div>

        {/* Add button */}
        <div className="px-6 py-4">
          <button className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary/90 text-primary-foreground rounded-lg px-4 py-3 font-semibold transition-colors">
            <Plus className="w-5 h-5" />
            Add Item
          </button>
        </div>

        {/* Tags section */}
        <div className="flex-1 overflow-auto px-6 py-6">
          <div className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-4">
            Your Tags
          </div>
          <div className="space-y-3">
            {/* Placeholder for tag rings */}
            <div className="p-4 rounded-lg border border-border bg-muted/30 text-center">
              <p className="text-sm text-muted-foreground">
                No tags yet<br />
                <span className="text-xs">Add an item to create your first tag</span>
              </p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-border p-6 text-xs text-muted-foreground">
          <p className="font-medium text-foreground mb-2">📖 Your Ritual</p>
          <p>Open the queue each morning. Read intentionally. Track your progress.</p>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 overflow-auto flex flex-col">
        {/* Header bar */}
        <div className="border-b border-border bg-white px-8 py-6">
          <h2 className="text-3xl font-bold text-foreground">Today's Queue</h2>
          <p className="mt-2 text-sm text-muted-foreground">0 items · 0 min of reading</p>
        </div>

        {/* Content area */}
        <div className="flex-1 flex items-center justify-center p-8">
          {/* Empty state */}
          <div className="flex flex-col items-center justify-center text-center max-w-md">
            <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mb-6">
              <span className="text-3xl">📚</span>
            </div>
            <h3 className="text-xl font-semibold text-foreground mb-2">Your queue is empty</h3>
            <p className="text-sm text-muted-foreground mb-6">
              Start building your reading ritual by adding your first item.
            </p>
            <button className="flex items-center gap-2 bg-primary text-primary-foreground px-6 py-2 rounded-lg font-semibold hover:bg-primary/90 transition-colors">
              <Plus className="w-4 h-4" />
              Add Your First Item
            </button>
          </div>
        </div>
      </main>
    </div>
  )
}
