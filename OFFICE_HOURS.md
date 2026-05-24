# Office Hours Session 1 — 2026-05-23

**Mode:** Builder (side project, scratch own itch)  
**Status:** Complete — Design approved, ready to build  
**See:** @DESIGN.md for approved design · @DATABASE.md for schema

---

## Session Summary

Validated core product direction: **daily ritual + serendipity engine** for fighting reading/content consumption decision paralysis.

Key insight: The real friction is **retrieval** (what should I read?), not capture (pasting a URL). Queue algorithm is the keystone product; visual polish is secondary.

---

## Premises (All Validated)

You agreed with all four:

1. **Retrieval friction > capture friction**
   - Pasting URLs is fast enough
   - The hard part is deciding what to read
   - The queue solves that problem

2. **Full canvas shipped before extension**
   - MVP ships with dashboard, rings, queue visible and working
   - You want to feel the daily ritual forming before optimizing capture
   - Browser extension deferred to v1.1

3. **Soft tagging beats folders**
   - Optional, lazy tag assignment
   - Throw into Inbox and tag on whim rather than sort upfront
   - Reduces decision paralysis at capture time

4. **Completion rings > checkboxes**
   - Circular progress per tag is the satisfying feedback loop
   - Visual representation drives return visits
   - Like Canvas per-course rings, but for your reading topics

---

## Your Intent

- **Core problem you're solving:** Too much to read, indecisive, need help surfacing the right thing
- **Personal pain point:** Too much content, scattered across bookmarks/tabs/notes/Instagram, can't decide what to consume
- **Bigger picture:** You believe others feel this too, but starting with solving it for yourself

---

## Design Direction Chosen: Smart Algorithm, Minimal UI

**What you're betting on:** The queue engine is the magic. Algorithmic delight over visual polish.

**Why this approach:**
- Prove the core mechanic (smart queue) works before optimizing the experience
- If the algorithm nails serendipity + daily ritual, people use it even if the UI is plain
- If the algorithm is boring, no CSS fixes it

**What to build first:** Queue algorithm in isolation (`lib/queue.ts`), test with mock data, validate it feels smart before touching the dashboard.

---

## Open Design Questions (Defer to Post-Launch)

1. **Tag priority source** — Manual pin or inferred from completion patterns?
2. **Queue refresh cadence** — Fixed daily or "refresh when user completes all items"?
3. **Serendipity edge case** — How to surface old skipped items without frustrating?
4. **Notifications** — Does the app need to ping you, or is opening it the ritual?
5. **Item detail view** — Plain textarea for notes or richer (embed video, highlights)?

---

## Success Criteria (How You'll Know It Works)

- **Habit formation:** You open the app ≥5 days/week within 2 weeks
- **Queue quality:** >50% of queued items you actually consume
- **Serendipity works:** ≥20% of daily queue from tags you haven't focused on recently
- **Time accuracy:** Estimated vs actual read time within ±2 minutes

---

## Builder Signals Observed

✓ Articulated real personal problem (too much, can't decide)  
✓ Identified the actual friction point (retrieval, not capture)  
✓ Taste for elegant constraints (soft tags > folders, rings > checkboxes)  
✓ Domain expertise (studied Canvas UX, understands daily habit tools)  
✓ Agency (already built spec, scoped tech, ready to code)  

---

## Next Steps

### Immediate (This Week)

1. **Build queue algorithm first** (`lib/queue.ts`)
   - Implement scoring function with all factors (age, tag priority, duration, serendipity)
   - Create mock test data (20+ items, 5 tags)
   - Validate: old items resurface, tags can be pinned, serendipity produces surprises, time budget works

2. **Set up Next.js scaffold + Supabase**
   - Initialize Next.js 14 project
   - Configure Supabase (auth, database, real-time)
   - Run schema.sql migration

### Next (Week 2)

3. **Build dashboard UI** (around the proven algorithm)
   - Sidebar: tag list + rings
   - Main: queue strip + card grid
   - Cards: title, domain, time, status, buttons
   - Keep it plain (no animations yet)

4. **Build capture modal** (`Cmd+K` → URL input → metadata fetch)
   - Metadata enrichment endpoint
   - Tag selector
   - Real-time sync

### Later (v1.1)

5. **Browser extension** (once daily ritual is proven)
6. **Advanced features** (item detail view, notifications, etc.)

---

## Related Files

- **[CLAUDE.md](./CLAUDE.md)** — Project scope, tech stack, feature list
- **[DESIGN.md](./DESIGN.md)** — Approved design (this direction)
- **[DATABASE.md](./DATABASE.md)** — Schema, RLS, indexes
- **[supabase/schema.sql](./supabase/schema.sql)** — Executable SQL


