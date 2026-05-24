import { describe, it, expect } from 'vitest'
import { generateQueue, scoreItemWithTagPriority } from './queue'
import type { QueueItem, QueueInput } from './queue'

function makeItem(overrides: Partial<QueueItem> & { id: string }): QueueItem {
  return {
    title: `Item ${overrides.id}`,
    url: `https://example.com/${overrides.id}`,
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 10,
    tags: [],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days ago
    consumed_at: null,
    ...overrides,
  }
}

const baseConfig = {
  max_days: 60,
  max_skip_count: 5,
  daily_budget: 30,
  recently_completed_tags: {},
  forgotten_tags: [],
}

describe('generateQueue', () => {
  it('returns empty queue for empty input', () => {
    const result = generateQueue({ items: [], daily_budget_minutes: 30, recently_completed_tags: {}, forgotten_tags: [] })
    expect(result.queue).toHaveLength(0)
    expect(result.total_estimated_minutes).toBe(0)
  })

  it('only includes unread and in_progress items', () => {
    const items = [
      makeItem({ id: '1', status: 'unread' }),
      makeItem({ id: '2', status: 'in_progress' }),
      makeItem({ id: '3', status: 'done' }),
    ]
    const result = generateQueue({ items, daily_budget_minutes: 60, recently_completed_tags: {}, forgotten_tags: [] })
    const ids = result.queue.map((i) => i.id)
    expect(ids).toContain('1')
    expect(ids).toContain('2')
    expect(ids).not.toContain('3')
  })

  it('respects daily time budget', () => {
    const items = [
      makeItem({ id: '1', estimated_minutes: 15 }),
      makeItem({ id: '2', estimated_minutes: 15 }),
      makeItem({ id: '3', estimated_minutes: 15 }),
    ]
    const result = generateQueue({ items, daily_budget_minutes: 30, recently_completed_tags: {}, forgotten_tags: [] })
    expect(result.total_estimated_minutes).toBeLessThanOrEqual(30)
    expect(result.queue.length).toBeLessThanOrEqual ? result.queue.length : true
  })

  it('returns at most 5 items', () => {
    const items = Array.from({ length: 10 }, (_, i) =>
      makeItem({ id: String(i), estimated_minutes: 5 })
    )
    const result = generateQueue({ items, daily_budget_minutes: 999, recently_completed_tags: {}, forgotten_tags: [] })
    expect(result.queue.length).toBeLessThanOrEqual(5)
  })

  it('surfaces older items over newer ones (age weighting)', () => {
    const oldItem = makeItem({
      id: 'old',
      estimated_minutes: 10,
      created_at: new Date(Date.now() - 50 * 24 * 60 * 60 * 1000).toISOString(), // 50 days old
    })
    const newItem = makeItem({
      id: 'new',
      estimated_minutes: 10,
      created_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(), // 1 day old
    })
    const result = generateQueue({
      items: [newItem, oldItem],
      daily_budget_minutes: 30,
      recently_completed_tags: {},
      forgotten_tags: [],
    })
    // Old item should appear before new item
    const oldIdx = result.queue.findIndex((i) => i.id === 'old')
    const newIdx = result.queue.findIndex((i) => i.id === 'new')
    expect(oldIdx).toBeLessThan(newIdx)
  })

  it('de-boosts high skip count items', () => {
    const skippedItem = makeItem({ id: 'skipped', skip_count: 5, estimated_minutes: 10 })
    const freshItem = makeItem({ id: 'fresh', skip_count: 0, estimated_minutes: 10 })
    const result = generateQueue({
      items: [skippedItem, freshItem],
      daily_budget_minutes: 30,
      recently_completed_tags: {},
      forgotten_tags: [],
    })
    const skippedIdx = result.queue.findIndex((i) => i.id === 'skipped')
    const freshIdx = result.queue.findIndex((i) => i.id === 'fresh')
    // Fresh item should appear before highly skipped item
    expect(freshIdx).toBeLessThan(skippedIdx)
  })

  it('boosts forgotten tags via serendipity', () => {
    const forgottenTagItem = makeItem({ id: 'forgotten', tags: ['Design'], estimated_minutes: 10 })
    const normalItem = makeItem({ id: 'normal', tags: ['React'], estimated_minutes: 10 })
    const result = generateQueue({
      items: [normalItem, forgottenTagItem],
      daily_budget_minutes: 30,
      recently_completed_tags: {},
      forgotten_tags: ['Design'],
    })
    const forgottenIdx = result.queue.findIndex((i) => i.id === 'forgotten')
    const normalIdx = result.queue.findIndex((i) => i.id === 'normal')
    expect(forgottenIdx).toBeLessThan(normalIdx)
  })

  it('includes at least one item even if it exceeds budget', () => {
    const bigItem = makeItem({ id: 'big', estimated_minutes: 90 })
    const result = generateQueue({
      items: [bigItem],
      daily_budget_minutes: 30,
      recently_completed_tags: {},
      forgotten_tags: [],
    })
    expect(result.queue).toHaveLength(1)
    expect(result.queue[0].id).toBe('big')
  })

  it('returns scores for all queued items', () => {
    const items = [makeItem({ id: 'a' }), makeItem({ id: 'b' })]
    const result = generateQueue({ items, daily_budget_minutes: 60, recently_completed_tags: {}, forgotten_tags: [] })
    for (const item of result.queue) {
      expect(result.scores[item.id]).toBeDefined()
      expect(typeof result.scores[item.id]).toBe('number')
    }
  })
})

describe('scoreItemWithTagPriority', () => {
  it('gives higher score to focus tag items', () => {
    const focusItem = makeItem({ id: 'focus', tags: ['React'] })
    const normalItem = makeItem({ id: 'normal', tags: ['Design'] })
    const focusMap = { React: true, Design: false }

    const focusScore = scoreItemWithTagPriority(focusItem, focusMap, baseConfig)
    const normalScore = scoreItemWithTagPriority(normalItem, focusMap, baseConfig)

    expect(focusScore).toBeGreaterThan(normalScore)
  })

  it('returns a numeric score', () => {
    const item = makeItem({ id: 'test' })
    const score = scoreItemWithTagPriority(item, {}, baseConfig)
    expect(typeof score).toBe('number')
    expect(Number.isFinite(score)).toBe(true)
  })
})
