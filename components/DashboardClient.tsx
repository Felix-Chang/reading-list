'use client'

import { useState, useCallback } from 'react'
import { UserButton } from '@clerk/nextjs'
import { AddItemModal } from '@/components/capture/AddItemModal'
import type { Item } from '@/lib/types'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getDomain(url: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

function getFaviconUrl(domain: string | null): string | null {
  if (!domain) return null
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=16`
}

// ─── CompletionRing ───────────────────────────────────────────────────────────

interface CompletionRingProps {
  done: number
  total: number
  color: string
  label: string
  size?: number
}

function CompletionRing({ done, total, color, label, size = 52 }: CompletionRingProps) {
  const r = 20
  const circumference = 2 * Math.PI * r
  const pct = total === 0 ? 0 : Math.min(done / total, 1)
  const offset = circumference * (1 - pct)

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative" style={{ width: size, height: size }}>
        <svg
          viewBox="0 0 52 52"
          width={size}
          height={size}
          style={{ transform: 'rotate(-90deg)' }}
          aria-hidden="true"
        >
          <circle cx="26" cy="26" r={r} fill="none" stroke="#E2DDD6" strokeWidth="3.5" />
          <circle
            cx="26" cy="26" r={r}
            fill="none"
            stroke={color}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 0.4s ease' }}
          />
        </svg>
        <span
          className="absolute inset-0 flex items-center justify-center"
          style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 500, color: '#0F0F0F' }}
        >
          {total === 0 ? '—' : `${done}/${total}`}
        </span>
      </div>
      <span className="text-[10px] text-muted-foreground font-medium">{label}</span>
    </div>
  )
}

// ─── StatusPill ───────────────────────────────────────────────────────────────

function StatusPill({ status }: { status: string }) {
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 text-[#1D5EFF] shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-current" />
        In progress
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-gray-100 text-gray-500 shrink-0">
      <span className="w-1.5 h-1.5 rounded-full bg-current" />
      Unread
    </span>
  )
}

// ─── ItemCardFull (queue items, top 5) ───────────────────────────────────────

interface ItemCardFullProps {
  item: Item
  tagColor: string
  onDone: (id: string) => void
  onSkip: (id: string) => void
  fading?: boolean
  shaking?: boolean
}

function ItemCardFull({ item, tagColor, onDone, onSkip, fading, shaking }: ItemCardFullProps) {
  const domain = getDomain(item.url)
  const faviconUrl = getFaviconUrl(domain)
  const isInProgress = item.status === 'in_progress'

  return (
    <div
      className={[
        'bg-white rounded-xl p-5 border transition-all duration-150',
        isInProgress
          ? 'border-[#1D5EFF] shadow-[0_0_0_3px_rgba(29,94,255,0.08)]'
          : 'border-[#E2DDD6] hover:border-[#1D5EFF] hover:shadow-[0_0_0_3px_rgba(29,94,255,0.06)]',
        fading ? 'card-fade-out' : '',
        shaking ? 'card-skip-shake' : '',
      ].filter(Boolean).join(' ')}
    >
      {/* Top: title + status */}
      <div className="flex items-start justify-between gap-3 mb-2.5">
        <h3 className="text-[15px] font-semibold leading-snug text-foreground line-clamp-2 flex-1">
          {item.title}
        </h3>
        <StatusPill status={item.status} />
      </div>

      {/* Meta: favicon + domain + tag + time */}
      <div className="flex items-center gap-2.5 flex-wrap">
        {domain && (
          <span className="flex items-center gap-1.5">
            {faviconUrl && (
              <img
                src={faviconUrl}
                alt=""
                width={14}
                height={14}
                className="rounded-sm opacity-80"
                onError={(e) => { e.currentTarget.style.display = 'none' }}
              />
            )}
            <span className="text-[11px] text-muted-foreground" style={{ fontFamily: 'var(--font-mono)' }}>
              {domain}
            </span>
          </span>
        )}
        {item.tags && item.tags.length > 0 && (
          <span className="text-[11px] font-semibold" style={{ color: tagColor }}>
            {item.tags[0]}
          </span>
        )}
        {item.enrichment_status === 'pending' ? (
          <span className="skeleton h-[10px] w-[32px] ml-auto" />
        ) : item.estimated_minutes ? (
          <span className="text-[11px] text-muted-foreground ml-auto" style={{ fontFamily: 'var(--font-mono)' }}>
            {item.estimated_minutes} min
          </span>
        ) : null}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 mt-4">
        <button
          onClick={() => onDone(item.id)}
          className="text-[12px] font-semibold px-3.5 py-2 rounded-md bg-[#1D5EFF] text-white hover:opacity-90 transition-opacity"
        >
          Mark Done
        </button>
        {item.url && (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[12px] font-semibold px-3.5 py-2 rounded-md border border-[#E2DDD6] text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
          >
            Open →
          </a>
        )}
        <button
          onClick={() => onSkip(item.id)}
          className="text-[12px] font-medium text-muted-foreground hover:text-foreground transition-colors ml-1"
        >
          Skip
        </button>
      </div>
    </div>
  )
}

// ─── ItemCardCompact (backlog items) ──────────────────────────────────────────

function ItemCardCompact({ item, tagColor }: { item: Item; tagColor: string }) {
  const domain = getDomain(item.url)
  const faviconUrl = getFaviconUrl(domain)

  return (
    <div className="bg-white rounded-xl px-5 py-4 border border-[#E2DDD6] hover:border-[#1D5EFF]/40 transition-colors">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[14px] font-semibold text-foreground leading-snug line-clamp-2 flex-1">
          {item.title}
        </p>
        {item.url && (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-[12px] text-muted-foreground hover:text-[#1D5EFF] transition-colors"
          >
            Open →
          </a>
        )}
      </div>
      <div className="flex items-center gap-2.5 mt-2 flex-wrap">
        {domain && (
          <span className="flex items-center gap-1.5">
            {faviconUrl && (
              <img
                src={faviconUrl}
                alt=""
                width={12}
                height={12}
                className="rounded-sm opacity-70"
                onError={(e) => { e.currentTarget.style.display = 'none' }}
              />
            )}
            <span className="text-[11px] text-muted-foreground" style={{ fontFamily: 'var(--font-mono)' }}>
              {domain}
            </span>
          </span>
        )}
        {item.tags && item.tags.length > 0 && (
          <span className="text-[11px] font-semibold" style={{ color: tagColor }}>
            {item.tags[0]}
          </span>
        )}
        {item.estimated_minutes && (
          <span className="text-[11px] text-muted-foreground ml-auto" style={{ fontFamily: 'var(--font-mono)' }}>
            {item.estimated_minutes} min
          </span>
        )}
      </div>
    </div>
  )
}

// ─── Empty States ─────────────────────────────────────────────────────────────

function EmptyDayOne({ onItemAdded, availableTags }: { onItemAdded: (item: Item) => void; availableTags: string[] }) {
  return (
    <div className="flex flex-col items-center justify-center text-center min-h-[420px] px-8">
      <p className="text-[11px] uppercase tracking-[1px] text-muted-foreground mb-4" style={{ fontFamily: 'var(--font-mono)' }}>
        Day 1
      </p>
      <h3
        className="text-[52px] leading-[0.95] uppercase font-extrabold text-foreground mb-5"
        style={{ fontFamily: 'var(--font-display)', letterSpacing: '-1px' }}
      >
        Build your<br />ritual.
      </h3>
      <p className="text-[14px] text-muted-foreground max-w-[280px] leading-relaxed mb-7">
        Paste a URL, save an article, drop a note. Every morning, the queue picks what you should read today.
      </p>
      <AddItemModal onItemAdded={onItemAdded} availableTags={availableTags} />
    </div>
  )
}

function EmptyQueueCleared() {
  return (
    <div className="flex flex-col items-center justify-center text-center min-h-[420px] px-8">
      <p className="text-[11px] uppercase tracking-[1px] text-muted-foreground mb-4" style={{ fontFamily: 'var(--font-mono)' }}>
        All done
      </p>
      <h3
        className="text-[52px] leading-[0.95] uppercase font-extrabold text-foreground mb-5"
        style={{ fontFamily: 'var(--font-display)', letterSpacing: '-1px' }}
      >
        Queue<br />cleared.
      </h3>
      <p className="text-[14px] text-muted-foreground max-w-[280px] leading-relaxed">
        Done for today. The queue refreshes tomorrow.
      </p>
    </div>
  )
}

// ─── Tag color palette ────────────────────────────────────────────────────────

const DEFAULT_TAG_COLORS = [
  '#1D5EFF', '#E05B2B', '#16A34A', '#9333EA', '#D97706', '#0891B2',
]

// ─── DashboardClient ──────────────────────────────────────────────────────────

interface DashboardClientProps {
  initialItems: Item[]
  firstName: string
  tagFocusMap?: Record<string, boolean>
}

export function DashboardClient({ initialItems, firstName, tagFocusMap = {} }: DashboardClientProps) {
  void tagFocusMap // available for queue algorithm — used when queue API is wired up
  const [items, setItems] = useState<Item[]>(initialItems)
  const [fadingIds, setFadingIds] = useState<Set<string>>(new Set())
  const [shakingIds, setShakingIds] = useState<Set<string>>(new Set())

  function handleItemAdded(item: Item) {
    setItems((prev) => [item, ...prev])
  }

  const handleDone = useCallback(async (id: string) => {
    setFadingIds((prev) => new Set(prev).add(id))
    setTimeout(() => {
      setItems((prev) => prev.filter((i) => i.id !== id))
      setFadingIds((prev) => { const n = new Set(prev); n.delete(id); return n })
    }, 210)
    try {
      await fetch(`/api/items/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'done' }),
      })
    } catch (e) {
      console.error('Failed to mark done:', e)
    }
  }, [])

  const handleSkip = useCallback(async (id: string) => {
    const item = items.find((i) => i.id === id)
    setShakingIds((prev) => new Set(prev).add(id))
    setTimeout(() => setShakingIds((prev) => { const n = new Set(prev); n.delete(id); return n }), 200)
    setTimeout(() => setFadingIds((prev) => new Set(prev).add(id)), 190)
    setTimeout(() => {
      setItems((prev) => prev.filter((i) => i.id !== id))
      setFadingIds((prev) => { const n = new Set(prev); n.delete(id); return n })
    }, 420)
    try {
      await fetch(`/api/items/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skip_count: (item?.skip_count ?? 0) + 1,
          last_skipped_at: new Date().toISOString(),
        }),
      })
    } catch (e) {
      console.error('Failed to skip:', e)
    }
  }, [items])

  // ── Derived ────────────────────────────────────────────────────────────────

  const queueItems = items.slice(0, 5)
  const backlogItems = items.slice(5)
  const totalMinutes = queueItems.reduce((sum, i) => sum + (i.estimated_minutes ?? 0), 0)

  // Tag data: count + color
  const tagData = items.reduce<Record<string, number>>((acc, item) => {
    for (const tag of item.tags ?? []) acc[tag] = (acc[tag] ?? 0) + 1
    return acc
  }, {})
  const tagColorMap: Record<string, string> = {}
  Object.keys(tagData).forEach((tag, i) => {
    tagColorMap[tag] = DEFAULT_TAG_COLORS[i % DEFAULT_TAG_COLORS.length]
  })

  // Available tags for chip input suggestions
  const availableTags = Object.keys(tagData)

  // Empty state type
  const emptyType =
    items.length === 0 ? 'day-one' :
    queueItems.filter(i => i.status !== 'done').length === 0 ? 'cleared' :
    null

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="flex h-screen bg-background">

      {/* Sidebar — desktop only */}
      <aside className="hidden md:flex w-[280px] flex-col border-r border-[#E2DDD6] bg-white shrink-0 overflow-hidden">

        <div className="px-6 py-7 border-b border-[#E2DDD6]">
          <div className="flex items-center justify-between mb-1">
            <span
              className="text-[30px] font-extrabold uppercase leading-none tracking-tight text-foreground"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Queue
            </span>
            <UserButton />
          </div>
          <p className="text-[11px] text-muted-foreground">Welcome back, {firstName}</p>
        </div>

        <div className="px-6 pt-4 pb-1">
          <AddItemModal onItemAdded={handleItemAdded} availableTags={availableTags} />
        </div>

        {/* Completion rings */}
        {Object.keys(tagData).length > 0 && (
          <div className="px-6 py-5 border-b border-[#E2DDD6]">
            <p className="text-[10px] font-bold uppercase tracking-[1.1px] text-muted-foreground mb-4">
              Progress
            </p>
            <div className="flex gap-3 flex-wrap">
              {Object.keys(tagData).slice(0, 4).map((tag) => (
                <CompletionRing
                  key={tag}
                  done={0}
                  total={tagData[tag]}
                  color={tagColorMap[tag]}
                  label={tag}
                />
              ))}
            </div>
          </div>
        )}

        {/* Tag list */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <p className="text-[10px] font-bold uppercase tracking-[1.1px] text-muted-foreground mb-2">
            Tags
          </p>
          {Object.keys(tagData).length === 0 ? (
            <p className="text-[12px] text-muted-foreground italic mt-3 leading-relaxed">
              Tags appear when you add your first item.
            </p>
          ) : (
            <div>
              <div className="flex items-center justify-between py-2.5 border-b border-[#E2DDD6]">
                <span className="text-[13px] font-medium text-foreground">All items</span>
                <span className="text-[11px] text-muted-foreground" style={{ fontFamily: 'var(--font-mono)' }}>{items.length}</span>
              </div>
              {Object.entries(tagData).map(([tag, count]) => (
                <div key={tag} className="flex items-center justify-between py-2.5 border-b border-[#E2DDD6] last:border-0">
                  <span className="text-[13px] font-medium" style={{ color: tagColorMap[tag] }}>{tag}</span>
                  <span className="text-[11px] text-muted-foreground" style={{ fontFamily: 'var(--font-mono)' }}>{count}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[#E2DDD6] px-6 py-4">
          <p className="text-[11px] text-muted-foreground italic leading-relaxed">
            Open the queue. Read one thing. Close the tab.
          </p>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto flex flex-col pb-16 md:pb-0">

        <div className="sticky top-0 z-10 bg-[#F5F2EC]/95 backdrop-blur-sm border-b border-[#E2DDD6] px-6 md:px-14 py-8 md:py-10">
          <h1
            className="text-[48px] md:text-[60px] font-extrabold uppercase leading-[0.95] text-foreground"
            style={{ fontFamily: 'var(--font-display)', letterSpacing: '-1px' }}
          >
            Today&apos;s Queue
          </h1>
          {items.length > 0 && (
            <p className="mt-2 text-[12px] text-muted-foreground" style={{ fontFamily: 'var(--font-mono)' }}>
              {queueItems.length} item{queueItems.length !== 1 ? 's' : ''} · {totalMinutes} min
            </p>
          )}
        </div>

        <div className="flex-1 px-6 md:px-14 py-8 md:py-10">
          {emptyType === 'day-one' && <EmptyDayOne onItemAdded={handleItemAdded} availableTags={availableTags} />}
          {emptyType === 'cleared' && <EmptyQueueCleared />}

          {!emptyType && (
            <div className="max-w-[720px] space-y-10">
              <section>
                <p className="text-[10px] font-bold uppercase tracking-[1.2px] text-muted-foreground mb-4 flex items-center gap-3">
                  Up next
                  <span className="flex-1 h-px bg-[#E2DDD6]" />
                </p>
                <div className="space-y-3">
                  {queueItems.map((item) => (
                    <ItemCardFull
                      key={item.id}
                      item={item}
                      tagColor={tagColorMap[item.tags?.[0] ?? ''] ?? '#1D5EFF'}
                      onDone={handleDone}
                      onSkip={handleSkip}
                      fading={fadingIds.has(item.id)}
                      shaking={shakingIds.has(item.id)}
                    />
                  ))}
                </div>
              </section>

              {backlogItems.length > 0 && (
                <section>
                  <p className="text-[10px] font-bold uppercase tracking-[1.2px] text-muted-foreground mb-4 flex items-center gap-3">
                    All items — {backlogItems.length} more
                    <span className="flex-1 h-px bg-[#E2DDD6]" />
                  </p>
                  <div className="space-y-2">
                    {backlogItems.map((item) => (
                      <ItemCardCompact
                        key={item.id}
                        item={item}
                        tagColor={tagColorMap[item.tags?.[0] ?? ''] ?? '#1D5EFF'}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Mobile bottom nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#E2DDD6] grid grid-cols-4 z-20">
        <button className="flex flex-col items-center justify-center gap-1 py-3 text-[#1D5EFF] min-h-[56px]">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <rect x="3" y="4" width="14" height="2" rx="1" fill="currentColor"/>
            <rect x="3" y="9" width="10" height="2" rx="1" fill="currentColor"/>
            <rect x="3" y="14" width="12" height="2" rx="1" fill="currentColor"/>
          </svg>
          <span className="text-[10px] font-semibold">Queue</span>
        </button>
        <button className="flex flex-col items-center justify-center gap-1 py-3 text-muted-foreground min-h-[56px]">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M10 3a7 7 0 100 14A7 7 0 0010 3z" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M4 10h12M10 4v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
          <span className="text-[10px] font-semibold">Tags</span>
        </button>
        <button className="flex flex-col items-center justify-center gap-1 py-3 text-muted-foreground min-h-[56px]">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <rect x="3" y="3" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M3 8h14" stroke="currentColor" strokeWidth="1.5"/>
          </svg>
          <span className="text-[10px] font-semibold">Inbox</span>
        </button>
        <button className="flex flex-col items-center justify-center gap-1 py-3 text-muted-foreground min-h-[56px]" aria-label="Add item">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.5"/>
            <path d="M10 7v6M7 10h6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
          </svg>
          <span className="text-[10px] font-semibold">Add</span>
        </button>
      </nav>
    </div>
  )
}
