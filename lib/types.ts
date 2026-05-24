export type Item = {
  id: string
  url: string | null
  title: string
  description: string | null
  thumbnail_url: string | null
  favicon_url: string | null
  content_type: 'link' | 'video' | 'document' | 'note'
  source: string
  status: 'unread' | 'in_progress' | 'done'
  estimated_minutes: number | null
  tags: string[]
  notes: string | null
  skip_count: number
  last_skipped_at: string | null
  enrichment_status: 'pending' | 'done' | 'failed'
  consumed_at: string | null
  created_at: string
}
