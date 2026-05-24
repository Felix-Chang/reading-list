# Reading List — Smart Queue for Content Consumption

## What This Is

A personal web app that solves **retrieval decision paralysis**. You accumulate articles, videos, courses, and links faster than you can consume them. They scatter across bookmarks, tabs, notes, saved Instagram reels. When you have 20 free minutes, you waste 5 deciding what to read and then bail.

**The solution:** A daily queue that decides for you. Every morning, the app suggests 3–5 curated items based on a smart algorithm. You open the app, consume one item, mark it done. A daily ritual, not a guilt app.

**Design philosophy:** Organization emerges from use, not imposed upfront. Items land in Inbox. Tags are optional. The app surfaces what you should consume — you don't have to think about it.

---

## Start Here — Build Order

Any Claude session picking this up should follow this sequence:

1. **@DESIGN.md** — Queue algorithm first (`lib/queue.ts`)
   - Test in isolation with mock data
   - Validate scoring, serendipity, time budget constraints
   - Prove core mechanic works

2. **Next.js scaffold + Supabase + Auth** (`app/`, `lib/supabase/`)
   - Initialize Next.js 14 with TypeScript
   - Configure Supabase: run @supabase/schema.sql migration
   - Set up Google OAuth (Supabase Auth)

3. **Dashboard UI** (built around proven algorithm)
   - Sidebar: tag list + completion rings
   - Main: daily queue + card grid
   - Keep minimal (no animations)

4. **Capture modal** (`app/api/items/route.ts`, `components/capture/`)
   - Cmd+K modal for paste URL / type note
   - Metadata enrichment (YouTube oEmbed, GitHub API, Open Graph)
   - Real-time sync via Supabase subscriptions

5. **Browser extension** (v1.1, after daily ritual is proven)
   - Chrome Manifest V3
   - One-click save to Inbox

---

## Core Design Decisions (Why This Matters)

These four premises were validated in a design session. They guide every implementation choice:

1. **Retrieval friction > capture friction**
   - Pasting a URL is fast; deciding what to read is slow
   - Queue algorithm is the actual product
   - Capture is simple (Cmd+K + paste)

2. **Soft tagging beats folders**
   - Tags optional at capture time (everything lands in Inbox)
   - Lazy tagging reduces decision paralysis upfront
   - Hierarchy emerges from use (flat, no nesting in v1)

3. **Full canvas shipped before extension**
   - MVP proves daily ritual works visually (dashboard, rings, queue)
   - Browser extension is a convenience optimization (v1.1)
   - If you don't use the web app, extension won't help

4. **Completion rings > checkboxes**
   - Circular progress per tag (like Canvas per-course rings)
   - Visual feedback drives return visits
   - Ring animates on item completion

---

## Tech Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 14 (App Router) + TypeScript |
| Styling | Tailwind CSS + shadcn/ui |
| Auth | Supabase Auth (Google OAuth) |
| Database | Supabase (PostgreSQL + real-time) |
| Hosting | Vercel |
| Extension | Chrome Extension Manifest V3 (React popup, v1.1) |

---

## Core Features (MVP)

### Quick Capture
- Cmd+K modal: paste URL or type title
- Metadata auto-fetch (YouTube oEmbed, GitHub API, Open Graph)
- Tags optional (defaults to Inbox)
- Supported types: link, video, document, note
- Background enrichment (optimistic UI + async refresh)

### Canvas Dashboard
- **Sidebar:** Tag list, completion rings per tag, Inbox count badge
- **Main area:** Daily queue (3–5 items, time estimate) + card grid below
- **Cards:** Title, domain, estimated time, status badge, buttons (Mark Done, Skip, Open)
- **Real-time sync:** Supabase subscriptions for instant updates across tabs

### Completion Rings
- SVG circular progress per tag (done / total ratio)
- Animate on item completion
- Click ring → filter grid to that tag

### Item Status
Three states: `unread` → `in_progress` → `done`

### Queue Algorithm
**Fully specified in @DESIGN.md — that is the source of truth.**

Core idea: score items by age + tag priority + duration fit + serendipity.
Resurface old items, boost forgotten tags, respect daily time budget.

### Responsive / Mobile
- Bottom nav on mobile, sidebar on desktop
- Web Share Target API for iOS/Android share sheet

---

## Project Structure

```
reading-list/
├── app/
│   ├── (auth)/login/page.tsx
│   ├── (dashboard)/
│   │   ├── layout.tsx
│   │   ├── page.tsx              # Canvas dashboard
│   │   ├── inbox/page.tsx
│   │   └── item/[id]/page.tsx
│   └── api/
│       ├── metadata/route.ts     # URL enrichment
│       ├── items/route.ts        # CRUD
│       └── queue/route.ts        # Smart queue
├── components/
│   ├── capture/                  # CaptureModal, URLInput
│   ├── cards/                    # ItemCard, ItemGrid
│   ├── queue/                    # DailyQueue
│   ├── rings/                    # CompletionRing
│   └── ui/                       # shadcn/ui primitives
├── lib/
│   ├── supabase/                 # client.ts, server.ts
│   ├── metadata.ts
│   ├── queue.ts                  # ← START HERE
│   ├── youtube.ts
│   └── github.ts
├── extension/                    # Chrome MV3 extension (v1.1)
│   ├── manifest.json
│   ├── popup/
│   └── background.ts
└── supabase/
    └── schema.sql                # Executable migration
```

---

## File References

**These documents are the source of truth for this project:**

- **@DESIGN.md** — Approved design direction, full queue algorithm spec, data layer mapping, build rationale
- **@DATABASE.md** — PostgreSQL schema, RLS policies, indexes, triggers, data access patterns
- **@OFFICE_HOURS.md** — Session notes, validated premises, success criteria, open questions
- **@supabase/schema.sql** — Executable SQL; run this to set up the database

**A fresh Claude session should read these in order: CLAUDE.md → DESIGN.md → DATABASE.md → start coding.**

---

## Related

- **[OFFICE_HOURS.md](./OFFICE_HOURS.md)** — Session history, builder signals, next steps breakdown by week
