# UI Overhaul Plan

**Reviewed:** 2026-05-24  
**Design direction:** Approved v2 mockup — `~/.gstack/projects/Felix-Chang-reading-list/designs/dashboard-overhaul-20260524/dashboard-mockup-v2.html`  
**Approach:** Airy bordered cards, cobalt + cream color system, Barlow Condensed display type, completion rings

---

## Approved Design Decisions

| Decision | Choice |
|---|---|
| Card structure | Bordered cards (12px radius, 20px 24px padding) |
| Backlog cards | Condensed variant — no action buttons |
| Typography | Barlow Condensed 800 for display, Plus Jakarta Sans for body, DM Mono for times |
| Primary color | Cobalt `#1D5EFF` (replaces indigo) |
| Background | Cream `#F5F2EC` (keep existing) |
| Sidebar brand name | "Queue" (display) vs "Reading List" (browser tab) |
| Mark Done animation | Card fade-out (150ms) + ring stroke animation (400ms) |
| Enrichment loading | Skeleton shimmer on domain/time fields |
| Queue Cleared state | Distinct "Done for today. Come back tomorrow." empty state |
| Mobile | Bottom nav at <768px — full implementation |
| Favicon | Google S2 favicon API (16px) next to domain |
| Tag colors | Per-tag color from `tags.color` column; rings match tag color |

---

## Implementation Tasks

### T1 — globals.css: Replace design tokens (P1, human: ~30min / CC: ~5min)
- File: `app/globals.css`
- Replace `--primary` (`oklch(0.45 0.18 264)`) → `--cobalt: #1D5EFF`
- Update `--background` → `#F5F2EC`
- Update `--foreground` → `#0F0F0F`
- Update `--border` → `#E2DDD6`
- Add `--font-display: 'Barlow Condensed', sans-serif`
- Verify: Visual regression on existing components (button, badge, dialog)

### T2 — layout.tsx: Add Barlow Condensed font (P1, human: ~15min / CC: ~3min)
- File: `app/layout.tsx`
- Import `Barlow_Condensed` from `next/font/google` (weight: 700, 800)
- Add `--font-display` CSS variable
- Verify: Font loads without FOUT on first render

### T3 — DashboardClient.tsx: Overhaul sidebar (P1, human: ~2h / CC: ~20min)
- File: `components/DashboardClient.tsx`
- Sidebar brand: "Queue" in `font-display 30px uppercase font-800`, UserButton avatar
- Remove sidebar footer emoji (`📖`)
- Rings section: Implement SVG `CompletionRing` component with `stroke-dashoffset` animation
  - Props: `done: number`, `total: number`, `color: string` (from tag), `label: string`
  - Animation: CSS transition `stroke-dashoffset 0.4s ease` on value change
  - Ring size: 52px, stroke-width 3.5, r=20
- Tag list: use `tag.color` for the tag name text color; show tag count in DM Mono
- Sidebar header: 28px 24px padding

### T4 — ItemCard variants: Full vs Compact (P1, human: ~1.5h / CC: ~15min)
- File: `components/DashboardClient.tsx`
- `ItemCardFull` (queue items, top 5):
  - `border border-[#E2DDD6] rounded-xl p-5 bg-white hover:border-cobalt hover:shadow-cobalt`
  - Card top: title (15px font-600) + status pill (top-right)
  - Card meta: favicon (16px, Google S2 API) + domain (DM Mono 11px) + tag (color) + time (DM Mono)
  - Card actions row: `Mark Done` (cobalt button) + `Open →` (ghost button) + `Skip` (text button)
  - In-progress card: cobalt border + cobalt shadow by default
- `ItemCardCompact` (backlog items):
  - Same card structure but `p-4` smaller padding
  - No actions row — just title + meta row
  - On click, expands to show actions (optional enhancement)
- Status pills: unread = slate bg/text; in_progress = cobalt bg/text

### T5 — Mark Done animation (P1, human: ~1h / CC: ~10min)
- File: `components/DashboardClient.tsx`
- `handleMarkDone(itemId)`:
  1. Immediately add item ID to `fadingOut` Set state
  2. Card gets CSS class `animate-fade-out` (opacity: 0, height: 0, margin: 0, transition: 150ms ease-out)
  3. After 160ms, remove from `items` state + call `PATCH /api/items/[id]` with `{status: 'done'}`
  4. Ring `done` count increments → triggers ring animation via CSS transition
- Add `@keyframes fadeOut` to globals.css: opacity 1→0, max-height: 200px→0
- Verify: ring updates correctly after fade; no layout shift

### T6 — Skip animation (P2, human: ~45min / CC: ~8min)
- `handleSkip(itemId)`:
  1. Same fade-out as done
  2. Call `PATCH /api/items/[id]` with `{skip_count: item.skip_count + 1, last_skipped_at: new Date()}`
  3. Remove from queue state
- Visual: subtle shake animation (keyframes: translateX 0→4px→-4px→0, 200ms) before fade to communicate "noted, deprioritized"

### T7 — Skeleton shimmer for enrichment (P2, human: ~1h / CC: ~10min)
- Items with `enrichment_status: 'pending'` show shimmer on domain and time fields
- Shimmer: `bg-gradient-to-r from-[#E2DDD6] via-[#F5F2EC] to-[#E2DDD6] bg-size-200 animate-shimmer`
- Add `@keyframes shimmer { from { background-position: -200% 0 } to { background-position: 200% 0 } }`
- Subscribe to Supabase realtime on `items` filtered by user_id; on `UPDATE` where `enrichment_status` changes to `done`, update card in state

### T8 — Empty state variants (P1, human: ~1h / CC: ~10min)
- File: `components/DashboardClient.tsx`
- Derive `emptyType`:
  - `items.length === 0` AND user has no history → `'day-one'`
  - `queueItems.length === 0` AND `items.some(i => i.status === 'done')` → `'cleared'`
  - `queueItems.length === 0` AND backlog items exist → handled by queue algorithm (should not occur)
- `EmptyDay1`: "Day 1" eyebrow (DM Mono), "Build your ritual." heading (Barlow Condensed 56px), body copy, Add button
- `EmptyCleared`: "All done" eyebrow, "Queue cleared." heading, "Done for today. Come back tomorrow." body, no CTA (intentional — ritual complete)

### T9 — Favicon integration (P2, human: ~30min / CC: ~5min)
- In `ItemCardFull` and `ItemCardCompact`, add `<img>` for favicon:
  ```tsx
  src={`https://www.google.com/s2/favicons?domain=${domain}&sz=16`}
  className="w-4 h-4 rounded-sm mr-1.5"
  onError={(e) => e.currentTarget.style.display = 'none'}
  ```
- No fallback needed — `onError` hides if unavailable
- Privacy note: this makes a request to Google per domain. Acceptable for MVP.

### T10 — Mobile bottom nav (P1, human: ~3h / CC: ~25min)
- New file: `components/BottomNav.tsx`
- Tabs: Queue | Tags | Inbox | + (add)
- Layout: `fixed bottom-0 left-0 right-0 bg-white border-t h-[64px] safe-area-pb grid grid-cols-4`
- Each tab: 48px touch target, icon + label
- `<main>` gets `pb-16 md:pb-0` to avoid content hiding behind nav
- `<aside>` gets `hidden md:flex` to hide on mobile
- Mobile main: full-width, no sidebar
- Add at `md:` breakpoint (768px):
  - Show sidebar, hide bottom nav
  - Restore h-screen layout

### T11 — Login page: update to match design system (P3, human: ~30min / CC: ~5min)
- File: `app/login/[[...rest]]/page.tsx`
- Current: dark gradient `from-slate-900 to-slate-800` — inconsistent with cream app
- Replace with cream background, center-aligned `<SignIn>` component, "Queue" wordmark above
- Verify: Clerk SignIn component inherits brand colors via Clerk appearance prop

---

## NOT in scope

- Thumbnail images for items (schema has `thumbnail_url` but no UI for it — defer to v1.1)
- Tag creation flow (add new tag from sidebar — defer)
- Item detail view / notes editing (defer)
- Ring click → filter grid (defer — rings are display only in v1)
- Dark mode (cream + cobalt system works great dark; defer until user requests)
- Browser extension (v1.1 per DESIGN.md)

---

## What already exists

- `globals.css`: warm cream bg tokens, shadcn token system — update in place, don't replace
- `AddItemModal.tsx`: Cmd+K capture flow — keep unchanged
- `lib/queue.ts`: scoring algorithm — not touched by UI overhaul
- `app/api/items/route.ts`, `app/api/metadata/route.ts` — not touched

---

## Approved Mockups

| Screen | Path | Direction |
|---|---|---|
| Dashboard (populated) | `~/.gstack/projects/Felix-Chang-reading-list/designs/dashboard-overhaul-20260524/dashboard-mockup-v2.html` | Cobalt + cream, Barlow Condensed display, bordered airy cards, completion rings |
| Dashboard (empty) | same file, "Empty state" tab | "Build your ritual." Day 1 empty state |

---

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | — |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | — | — |
| Eng Review | `/plan-eng-review` | Architecture & tests (required) | 0 | — | — |
| Design Review | `/plan-design-review` | UI/UX gaps | 1 | issues_open | score: 4/10 → 8/10, 9 decisions made |
| DX Review | `/plan-devex-review` | Developer experience gaps | 0 | — | — |

**UNRESOLVED:** 0  
**VERDICT:** Design Review passed (8/10). Eng Review required before shipping.
