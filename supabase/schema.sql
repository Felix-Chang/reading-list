-- Reading List Database Schema
-- Supabase PostgreSQL
-- Run this migration to set up the full schema

-- ============================================================================
-- CLEAN UP EXISTING SCHEMA (safe for fresh start)
-- ============================================================================

DROP TABLE IF EXISTS item_tags CASCADE;
DROP TABLE IF EXISTS items CASCADE;
DROP TABLE IF EXISTS tags CASCADE;
DROP TABLE IF EXISTS profiles CASCADE;

-- ============================================================================
-- NOTE: No extensions needed. gen_random_uuid() is built into PostgreSQL 13+
-- ============================================================================

-- ============================================================================
-- PROFILES TABLE (extends auth.users)
-- ============================================================================

CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  display_name TEXT,
  avatar_url TEXT,
  daily_time_budget_minutes INT DEFAULT 30,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

COMMENT ON TABLE profiles IS 'User profile extensions (Clerk user IDs)';
COMMENT ON COLUMN profiles.daily_time_budget_minutes IS 'Minutes per day the user wants to consume (used by queue algorithm)';

-- ============================================================================
-- TAGS TABLE
-- ============================================================================

CREATE TABLE tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#6366f1',
  icon TEXT,
  is_focus BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT unique_tag_per_user UNIQUE(user_id, name)
);

CREATE INDEX IF NOT EXISTS tags_user_id_idx ON tags(user_id);
COMMENT ON TABLE tags IS 'Lightweight organizational tags (flat hierarchy)';
COMMENT ON COLUMN tags.is_focus IS 'If true, items with this tag score higher in daily queue';
COMMENT ON COLUMN tags.color IS 'Hex color for UI (default indigo)';

-- ============================================================================
-- ITEMS TABLE (core reading list)
-- ============================================================================

CREATE TABLE items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  url TEXT,
  title TEXT NOT NULL,
  description TEXT,
  thumbnail_url TEXT,
  favicon_url TEXT,
  content_type TEXT NOT NULL DEFAULT 'link'
    CHECK (content_type IN ('link', 'video', 'document', 'note')),
  source TEXT DEFAULT 'manual',
  status TEXT NOT NULL DEFAULT 'unread'
    CHECK (status IN ('unread', 'in_progress', 'done')),
  estimated_minutes INT,
  tags TEXT[] DEFAULT '{}',
  notes TEXT,
  skip_count INT DEFAULT 0,
  last_skipped_at TIMESTAMPTZ,
  enrichment_status TEXT DEFAULT 'done'
    CHECK (enrichment_status IN ('pending', 'done', 'failed')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  consumed_at TIMESTAMPTZ
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS items_user_status_idx ON items(user_id, status);
CREATE INDEX IF NOT EXISTS items_queue_idx ON items(user_id, status, skip_count, created_at DESC);
CREATE INDEX IF NOT EXISTS items_tags_gin_idx ON items USING GIN(tags);
CREATE INDEX IF NOT EXISTS items_created_at_idx ON items(created_at DESC);

COMMENT ON TABLE items IS 'Core reading list items (links, videos, docs, notes)';
COMMENT ON COLUMN items.enrichment_status IS 'pending=metadata fetch in progress; done=complete; failed=error during fetch';
COMMENT ON COLUMN items.tags IS 'Denormalized array of tag names for fast filtering';

-- ============================================================================
-- ITEM_TAGS JOIN TABLE (normalized tag assignment)
-- ============================================================================

CREATE TABLE item_tags (
  item_id UUID REFERENCES items ON DELETE CASCADE NOT NULL,
  tag_id UUID REFERENCES tags ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY(item_id, tag_id)
);

CREATE INDEX IF NOT EXISTS item_tags_tag_id_idx ON item_tags(tag_id);
COMMENT ON TABLE item_tags IS 'Normalized relationship between items and tags. items.tags array is denormalized copy.';

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE items ENABLE ROW LEVEL SECURITY;
ALTER TABLE item_tags ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Users can read own profile" ON profiles
  FOR SELECT USING (current_setting('app.current_user_id', true)::text = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (current_setting('app.current_user_id', true)::text = id)
  WITH CHECK (current_setting('app.current_user_id', true)::text = id);

-- Tags
CREATE POLICY "Users can manage own tags" ON tags
  FOR ALL USING (current_setting('app.current_user_id', true)::text = user_id)
  WITH CHECK (current_setting('app.current_user_id', true)::text = user_id);

-- Items
CREATE POLICY "Users can manage own items" ON items
  FOR ALL USING (current_setting('app.current_user_id', true)::text = user_id)
  WITH CHECK (current_setting('app.current_user_id', true)::text = user_id);

-- Item_tags (access via items, transitive check)
CREATE POLICY "Users can manage own item_tags" ON item_tags
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM items
      WHERE items.id = item_tags.item_id
      AND items.user_id = current_setting('app.current_user_id', true)::text
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM items
      WHERE items.id = item_tags.item_id
      AND items.user_id = current_setting('app.current_user_id', true)::text
    )
  );

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Auto-update items.updated_at on row modification
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS items_updated_at ON items;
CREATE TRIGGER items_updated_at
  BEFORE UPDATE ON items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Auto-update tags.updated_at on row modification
DROP TRIGGER IF EXISTS tags_updated_at ON tags;
CREATE TRIGGER tags_updated_at
  BEFORE UPDATE ON tags
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

DROP TRIGGER IF EXISTS profiles_updated_at ON profiles;
CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================================================
-- REALTIME SUBSCRIPTIONS
-- ============================================================================

-- Enable realtime on items, tags, and item_tags for instant sync across tabs/devices
ALTER PUBLICATION supabase_realtime ADD TABLE items, tags, item_tags;

-- ============================================================================
-- INITIAL SEED (OPTIONAL)
-- ============================================================================

-- Uncomment to add default tags for a test user (replace with your Clerk user ID):
-- INSERT INTO tags (user_id, name, color, icon)
-- VALUES
--   ('user_abc123...', 'Career', '#ec4899', '🚀'),
--   ('user_abc123...', 'Tech', '#3b82f6', '💻'),
--   ('user_abc123...', 'Personal', '#8b5cf6', '📚');

-- ============================================================================
-- PERMISSIONS
-- ============================================================================

-- Permissions are typically auto-managed by Supabase for authenticated users
-- via Row-Level Security policies defined above. No additional grants needed.
