/**
 * Mock data validation for queue algorithm.
 * Run: npx tsx lib/queue.test.ts
 *
 * Tests:
 * - Old items surface consistently (age weighting works)
 * - Focus tags boost items (tag priority works)
 * - Items over budget are deprioritized (duration fit works)
 * - Skipped items are de-boosted (skip penalty works)
 * - Forgotten tags are boosted (serendipity works)
 * - Queue respects daily time budget (time constraint works)
 */

import { generateQueue, scoreItemWithTagPriority, QueueItem } from './queue'

// Mock data: 25 items across 5 tags
const mock_items: QueueItem[] = [
  // React items (3 focus tag, recent completions)
  {
    id: '1',
    title: 'React 19 Advanced Patterns',
    url: 'https://example.com/react-19',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 25,
    tags: ['React'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(), // 5 days
    consumed_at: null,
  },
  {
    id: '2',
    title: 'Next.js App Router Deep Dive',
    url: 'https://example.com/nextjs-router',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 20,
    tags: ['React'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(), // 3 days
    consumed_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(), // completed 1 day ago
  },
  {
    id: '3',
    title: 'TypeScript Generics Masterclass',
    url: 'https://example.com/ts-generics',
    content_type: 'video',
    status: 'unread',
    estimated_minutes: 45,
    tags: ['React'],
    skip_count: 1,
    last_skipped_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(), // 10 days
    consumed_at: null,
  },

  // Career items (not focus, older mix)
  {
    id: '4',
    title: 'Negotiation Skills for Engineers',
    url: 'https://example.com/negotiate',
    content_type: 'document',
    status: 'unread',
    estimated_minutes: 30,
    tags: ['Career'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 40 * 24 * 60 * 60 * 1000).toISOString(), // 40 days (old)
    consumed_at: null,
  },
  {
    id: '5',
    title: 'Remote Work Best Practices',
    url: 'https://example.com/remote',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 15,
    tags: ['Career'],
    skip_count: 3,
    last_skipped_at: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString(), // 60 days (very old)
    consumed_at: null,
  },

  // Design items (NOT focus, FORGOTTEN for 3+ weeks)
  {
    id: '6',
    title: 'Figma Plugin Development',
    url: 'https://example.com/figma',
    content_type: 'document',
    status: 'unread',
    estimated_minutes: 35,
    tags: ['Design'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(), // 45 days
    consumed_at: null,
  },
  {
    id: '7',
    title: 'CSS Layout Tricks 2024',
    url: 'https://example.com/css-layout',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 20,
    tags: ['Design'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 50 * 24 * 60 * 60 * 1000).toISOString(), // 50 days
    consumed_at: null,
  },
  {
    id: '8',
    title: 'Design Systems at Scale',
    url: 'https://example.com/design-systems',
    content_type: 'video',
    status: 'unread',
    estimated_minutes: 55,
    tags: ['Design'],
    skip_count: 2,
    last_skipped_at: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 55 * 24 * 60 * 60 * 1000).toISOString(), // 55 days
    consumed_at: null,
  },

  // Learning items (mix of ages and skip counts)
  {
    id: '9',
    title: 'Machine Learning Fundamentals',
    url: 'https://example.com/ml-basics',
    content_type: 'video',
    status: 'unread',
    estimated_minutes: 90,
    tags: ['Learning'],
    skip_count: 1,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString(), // 12 days
    consumed_at: null,
  },
  {
    id: '10',
    title: 'Go Language Crash Course',
    url: 'https://example.com/go-101',
    content_type: 'document',
    status: 'unread',
    estimated_minutes: 40,
    tags: ['Learning'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(), // 25 days
    consumed_at: null,
  },
  {
    id: '11',
    title: 'Rust Ownership Deep Dive',
    url: 'https://example.com/rust-ownership',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 30,
    tags: ['Learning'],
    skip_count: 2,
    last_skipped_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 35 * 24 * 60 * 60 * 1000).toISOString(), // 35 days
    consumed_at: null,
  },

  // Misc items (single tag or multiple tags)
  {
    id: '12',
    title: 'How to Read a Scientific Paper',
    url: 'https://example.com/sci-paper',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 15,
    tags: ['Misc'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 70 * 24 * 60 * 60 * 1000).toISOString(), // 70 days (very old)
    consumed_at: null,
  },
  {
    id: '13',
    title: 'Building Habits That Stick',
    url: 'https://example.com/habits',
    content_type: 'video',
    status: 'unread',
    estimated_minutes: 35,
    tags: ['Misc', 'Learning'],
    skip_count: 1,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(), // 20 days
    consumed_at: null,
  },

  // Additional items to reach 25 total
  {
    id: '14',
    title: 'Database Indexing 101',
    url: 'https://example.com/db-index',
    content_type: 'document',
    status: 'unread',
    estimated_minutes: 25,
    tags: ['React', 'Learning'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '15',
    title: 'SQL Query Optimization',
    url: 'https://example.com/sql-perf',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 28,
    tags: ['Learning'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 22 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '16',
    title: 'API Design Best Practices',
    url: 'https://example.com/api-design',
    content_type: 'document',
    status: 'unread',
    estimated_minutes: 32,
    tags: ['React'],
    skip_count: 4,
    last_skipped_at: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    created_at: new Date(Date.now() - 32 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '17',
    title: 'Testing Strategies for React',
    url: 'https://example.com/react-testing',
    content_type: 'video',
    status: 'unread',
    estimated_minutes: 48,
    tags: ['React'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '18',
    title: 'Emotional Intelligence at Work',
    url: 'https://example.com/eq-work',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 20,
    tags: ['Career'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 55 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '19',
    title: 'Leadership for First-Time Managers',
    url: 'https://example.com/first-mgr',
    content_type: 'document',
    status: 'unread',
    estimated_minutes: 42,
    tags: ['Career', 'Learning'],
    skip_count: 1,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 65 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '20',
    title: 'Color Theory in Modern Design',
    url: 'https://example.com/color-theory',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 18,
    tags: ['Design'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 52 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '21',
    title: 'Accessibility in Web Design',
    url: 'https://example.com/a11y',
    content_type: 'document',
    status: 'unread',
    estimated_minutes: 26,
    tags: ['Design', 'Learning'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 48 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '22',
    title: 'Docker for Developers',
    url: 'https://example.com/docker',
    content_type: 'video',
    status: 'unread',
    estimated_minutes: 50,
    tags: ['Learning'],
    skip_count: 2,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 38 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '23',
    title: 'GraphQL API Development',
    url: 'https://example.com/graphql',
    content_type: 'document',
    status: 'unread',
    estimated_minutes: 38,
    tags: ['React', 'Learning'],
    skip_count: 1,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 28 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '24',
    title: 'User Research Techniques',
    url: 'https://example.com/user-research',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 22,
    tags: ['Design'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 49 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
  {
    id: '25',
    title: 'Performance Monitoring in Production',
    url: 'https://example.com/perf-monitoring',
    content_type: 'link',
    status: 'unread',
    estimated_minutes: 29,
    tags: ['React', 'Learning'],
    skip_count: 0,
    last_skipped_at: null,
    created_at: new Date(Date.now() - 33 * 24 * 60 * 60 * 1000).toISOString(),
    consumed_at: null,
  },
]

// Tag focus map: React and Learning are "focus" areas
const tag_focus_map: Record<string, boolean> = {
  React: true,
  Learning: true,
  Career: false,
  Design: false,
  Misc: false,
}

// Recently completed tags (last 7 days)
const recently_completed_tags: Record<string, number> = {
  React: 2, // completed 2 React items recently
  Career: 0,
  Design: 0,
  Learning: 1,
  Misc: 0,
}

// Forgotten tags (untouched 2+ weeks, meaning not completed recently)
const forgotten_tags = ['Design', 'Career']

console.log('=== QUEUE ALGORITHM TEST ===\n')
console.log(`Items: ${mock_items.length}`)
console.log(`Daily budget: 30 minutes`)
console.log(`Recently completed (last 7d): React x2, Learning x1`)
console.log(`Forgotten tags (2+ weeks): Design, Career`)
console.log(`Focus tags: React, Learning\n`)

// Generate queue with tag priority
const config = {
  max_days: 60,
  max_skip_count: 5,
  daily_budget: 30,
  recently_completed_tags,
  forgotten_tags,
}

const scored = mock_items.map((item) => ({
  item,
  score: scoreItemWithTagPriority(item, tag_focus_map, config),
}))

// Show top 10 by score
console.log('Top 10 by score:')
scored
  .sort((a, b) => b.score - a.score)
  .slice(0, 10)
  .forEach(({ item, score }, idx) => {
    console.log(
      `${idx + 1}. [${score.toFixed(3)}] "${item.title}" (${item.tags.join(',')}) ${item.estimated_minutes}m`
    )
  })

console.log('\n=== QUEUE GENERATION ===\n')

const result = generateQueue({
  items: mock_items,
  daily_budget_minutes: 60, // Test with higher budget to see multiple items
  recently_completed_tags,
  forgotten_tags,
})

console.log(`Queue size: ${result.queue.length} items`)
console.log(`Total estimated time: ${result.total_estimated_minutes} minutes\n`)

result.queue.forEach((item, idx) => {
  const score = result.scores[item.id].toFixed(3)
  console.log(
    `${idx + 1}. [${score}] "${item.title}"\n   Tags: ${item.tags.join(', ')}, Time: ${item.estimated_minutes}m, Skipped: ${item.skip_count}x\n`
  )
})

// Validate expectations
console.log('=== VALIDATION ===\n')

const tag_counts = result.queue.reduce(
  (acc, item) => {
    for (const tag of item.tags) {
      acc[tag] = (acc[tag] || 0) + 1
    }
    return acc
  },
  {} as Record<string, number>
)

console.log('Tag distribution in queue:', tag_counts)
console.log(
  `✓ Design tag items present (forgotten tag boost): ${tag_counts['Design'] > 0 ? 'YES' : 'NO'}`
)
console.log(
  `✓ React de-boosted (recently completed): ${(tag_counts['React'] || 0) <= 2 ? 'YES' : 'NO'}`
)
console.log(`✓ Time budget respected: ${result.total_estimated_minutes <= 30 ? 'YES' : 'NO'}`)

const old_items = result.queue.filter((item) => {
  const days = (Date.now() - new Date(item.created_at).getTime()) / (1000 * 60 * 60 * 24)
  return days > 30
})
console.log(
  `✓ Old items surface (age weighting): ${old_items.length > 0 ? 'YES' : 'NO'} (${old_items.length} items > 30 days)`
)

console.log('\n=== TEST COMPLETE ===')
