/**
 * Queue Algorithm: Scoring engine for daily reading ritual.
 * Scores items by: age (0.4) + tag priority (0.3) + duration fit (0.15)
 *                  - skip penalty (0.2) + serendipity (0.1)
 * Returns 3–5 items that fit daily budget, with forgotten tags boosted
 * and recently completed tags de-boosted.
 */

export interface QueueItem {
  id: string
  title: string
  url: string | null
  content_type: 'link' | 'video' | 'document' | 'note'
  status: 'unread' | 'in_progress' | 'done'
  estimated_minutes: number | null
  tags: string[] // denormalized tag names
  skip_count: number
  last_skipped_at: string | null
  created_at: string
  consumed_at: string | null
}

export interface QueueInput {
  items: QueueItem[]
  daily_budget_minutes: number // default 30
  recently_completed_tags: Record<string, number> // tag → count in last 7 days
  forgotten_tags: string[] // tags untouched 2+ weeks
}

export interface QueueResult {
  queue: QueueItem[]
  total_estimated_minutes: number
  scores: Record<string, number> // item.id → final score
}

/**
 * Normalize a value to 0–1 range. Linear scaling.
 */
function normalize(value: number, max: number): number {
  if (max === 0) return 0
  const clamped = Math.max(0, Math.min(value, max))
  return clamped / max
}

/**
 * Score a single item based on all factors.
 * Returns a number that can be sorted descending.
 */
function scoreItem(
  item: QueueItem,
  config: {
    max_days: number // normalize age over this span (e.g., 60 days)
    max_skip_count: number // normalize skip penalty over this (e.g., 5)
    daily_budget: number
    recently_completed_tags: Record<string, number>
    forgotten_tags: string[]
  }
): number {
  // 1. Days since added (0.4 weight)
  const created = new Date(item.created_at).getTime()
  const now = Date.now()
  const days_since_added = (now - created) / (1000 * 60 * 60 * 24)
  const age_score = normalize(days_since_added, config.max_days) * 0.4

  // 2. Tag priority (0.3 weight) — assume at least one tag has is_focus=true if boost needed
  // This will be passed in via tag_is_focus field when called from DB
  // For now: check if any tag is in a "focus" list (we'll expand this in real DB context)
  const tag_priority_score = 0 * 0.3 // Placeholder; real scoring happens with DB join

  // 3. Estimated minutes fit (0.15 weight)
  const estimated_minutes = item.estimated_minutes ?? 0
  const fits_budget = estimated_minutes === 0 || estimated_minutes <= config.daily_budget
  const duration_score = (fits_budget ? 1 : Math.max(0, 1 - (estimated_minutes - config.daily_budget) / config.daily_budget)) * 0.15

  // 4. Skip penalty (0.2 weight)
  // Higher skip_count = lower score
  const skip_score = -normalize(item.skip_count, config.max_skip_count) * 0.2

  // 5. Serendipity factor (0.1 weight)
  let serendipity = 0
  for (const tag of item.tags) {
    // De-boost recently completed tags
    const recent_count = config.recently_completed_tags[tag] ?? 0
    serendipity -= recent_count * 0.5

    // Boost forgotten tags
    if (config.forgotten_tags.includes(tag)) {
      serendipity += 1.0
    }

    // One-time bonus for skipped items (encourage surfacing things you passed on)
    if (item.skip_count > 0 && item.skip_count <= 3) {
      serendipity += 0.3
    }
  }
  const serendipity_score = serendipity * 0.1

  return age_score + tag_priority_score + duration_score + skip_score + serendipity_score
}

/**
 * Main queue algorithm: score all items, filter by status,
 * apply time budget, return top 3–5.
 */
export function generateQueue(input: QueueInput): QueueResult {
  const config = {
    max_days: 60,
    max_skip_count: 5,
    daily_budget: input.daily_budget_minutes,
    recently_completed_tags: input.recently_completed_tags,
    forgotten_tags: input.forgotten_tags,
  }

  // Only include unread and in_progress items
  const unread_items = input.items.filter(
    (item) => item.status === 'unread' || item.status === 'in_progress'
  )

  // Score each item
  const scores: Record<string, number> = {}
  const scored_items = unread_items.map((item) => {
    const score = scoreItem(item, config)
    scores[item.id] = score
    return { item, score }
  })

  // Sort by score descending
  scored_items.sort((a, b) => b.score - a.score)

  // Greedily select items up to daily budget
  let total_time = 0
  const queue: QueueItem[] = []

  for (const { item, score } of scored_items) {
    const estimated = item.estimated_minutes ?? 0

    // Add item if it fits within budget
    if (total_time + estimated <= config.daily_budget) {
      queue.push(item)
      total_time += estimated
      // Stop when we have 5 items or budget is almost full
      if (queue.length >= 5) break
    } else if (queue.length === 0) {
      // Special case: if we have no items yet, include first item even if over budget
      queue.push(item)
      total_time += estimated
      break
    }
  }

  // If we have no items (shouldn't happen with reasonable data), add the top-scoring item
  if (queue.length === 0 && scored_items.length > 0) {
    queue.push(scored_items[0].item)
    total_time = scored_items[0].item.estimated_minutes ?? 0
  }

  return {
    queue,
    total_estimated_minutes: total_time,
    scores,
  }
}

/**
 * Example: generate a queue with tag priority scoring.
 * Real implementation will JOIN items + tags + item_tags in the DB query.
 */
export function scoreItemWithTagPriority(
  item: QueueItem,
  tag_focus_map: Record<string, boolean>,
  config: {
    max_days: number
    max_skip_count: number
    daily_budget: number
    recently_completed_tags: Record<string, number>
    forgotten_tags: string[]
  }
): number {
  // 1. Days since added (0.4 weight)
  const created = new Date(item.created_at).getTime()
  const now = Date.now()
  const days_since_added = (now - created) / (1000 * 60 * 60 * 24)
  const age_score = normalize(days_since_added, config.max_days) * 0.4

  // 2. Tag priority (0.3 weight) — boost if ANY tag is focus
  let tag_priority_score = 0
  for (const tag of item.tags) {
    if (tag_focus_map[tag]) {
      tag_priority_score = 1 * 0.3
      break
    }
  }

  // 3. Estimated minutes fit (0.15 weight)
  const estimated_minutes = item.estimated_minutes ?? 0
  const fits_budget = estimated_minutes === 0 || estimated_minutes <= config.daily_budget
  const duration_score = (fits_budget ? 1 : Math.max(0, 1 - (estimated_minutes - config.daily_budget) / config.daily_budget)) * 0.15

  // 4. Skip penalty (0.2 weight)
  const skip_score = -normalize(item.skip_count, config.max_skip_count) * 0.2

  // 5. Serendipity factor (0.1 weight)
  let serendipity = 0
  for (const tag of item.tags) {
    // De-boost recently completed tags
    const recent_count = config.recently_completed_tags[tag] ?? 0
    serendipity -= recent_count * 0.5

    // Boost forgotten tags
    if (config.forgotten_tags.includes(tag)) {
      serendipity += 1.0
    }

    // One-time bonus for skipped items
    if (item.skip_count > 0 && item.skip_count <= 3) {
      serendipity += 0.3
    }
  }
  const serendipity_score = serendipity * 0.1

  return age_score + tag_priority_score + duration_score + skip_score + serendipity_score
}
