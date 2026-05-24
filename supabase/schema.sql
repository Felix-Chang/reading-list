-- Reading List Database Schema
-- Supabase PostgreSQL
-- Run this migration to set up the full schema

-- ============================================================================
-- ENABLE EXTENSIONS
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgtrgm"; -- for fuzzy string matching if needed later

-- ============================================================================
-- PROFILES TABLE (extends auth.users)
-- ============================================================================

CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  display_name TEXT,
  avatar_url TEXT,
  daily_time_budget_minutes INT DEFAULT 30,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

COMMENT ON TABLE profiles IS 'User profile extensions of auth.users';
COMMENT ON COLUMN profiles.daily_time_budget_minutes IS 'Minutes per day the user wants to consume (used by queue algorithm)';

-- ============================================================================
-- TAGS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#6366f1',
  icon TEXT,
  is_focus BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  CONSTRAINT unique_tag_per_user UNIQUE(user_id, name)
);

CREATE INDEX tags_user_id_idx ON tags(user_id);
COMMENT ON TABLE tags IS 'Lightweight organizational tags (flat hierarchy)';
COMMENT ON COLUMN tags.is_focus IS 'If true, items with this tag score higher in daily queue';
COMMENT ON COLUMN tags.color IS 'Hex color for UI (default indigo)';

-- ============================================================================
-- ITEMS TABLE (core reading list)
-- ============================================================================

CREATE TABLE IF NOT EXISTS items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users ON DELETE CASCADE NOT NULL,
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
CREATE INDEX items_user_status_idx ON items(user_id, status);
CREATE INDEX items_queue_idx ON items(user_id, status, skip_count, created_at DESC);
CREATE INDEX items_tags_gin_idx ON items USING GIN(tags);
CREATE INDEX items_created_at_idx ON items(created_at DESC);

COMMENT ON TABLE items IS 'Core reading list items (links, videos, docs, notes)';
COMMENT ON COLUMN items.enrichment_status IS 'pending=metadata fetch in progress; done=complete; failed=error during fetch';
COMMENT ON COLUMN items.tags IS 'Denormalized array of tag names for fast filtering';

-- ============================================================================
-- ITEM_TAGS JOIN TABLE (normalized tag assignment)
-- ============================================================================

CREATE TABLE IF NOT EXISTS item_tags (
  item_id UUID REFERENCES items ON DELETE CASCADE NOT NULL,
  tag_id UUID REFERENCES tags ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY(item_id, tag_id)
);

CREATE INDEX item_tags_tag_id_idx ON item_tags(tag_id);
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
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Tags
CREATE POLICY "Users can manage own tags" ON tags
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Items
CREATE POLICY "Users can manage own items" ON items
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Item_tags (access via items, transitive check)
CREATE POLICY "Users can manage own item_tags" ON item_tags
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM items
      WHERE items.id = item_tags.item_id
      AND items.user_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM items
      WHERE items.id = item_tags.item_id
      AND items.user_id = auth.uid()
    )
  );

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Auto-create profile on new user signup (Google OAuth)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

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

-- Enable realtime on items and tags so browser extension changes sync instantly
BEGIN;
  DROP PUBLICATION IF EXISTS supabase_realtime CASCADE;
  CREATE PUBLICATION supabase_realtime FOR TABLE items, tags, item_tags;
COMMIT;

-- ============================================================================
-- INITIAL SEED (OPTIONAL)
-- ============================================================================

-- Uncomment to add default tags for a test user (replace UUID):
-- INSERT INTO tags (user_id, name, color, icon)
-- VALUES
--   ('11111111-1111-1111-1111-111111111111', 'Career', '#ec4899', '🚀'),
--   ('11111111-1111-1111-1111-111111111111', 'Tech', '#3b82f6', '💻'),
--   ('11111111-1111-1111-1111-111111111111', 'Personal', '#8b5cf6', '📚');

-- ============================================================================
-- GRANTS (if using service role)
-- ============================================================================

-- These are typically auto-managed by Supabase, but included for reference:
-- GRANT ALL ON profiles TO authenticated;
-- GRANT ALL ON tags TO authenticated;
-- GRANT ALL ON items TO authenticated;
-- GRANT ALL ON item_tags TO authenticated;
-- GRANT USAGE, SELECT ON SEQUENCE tags_id_seq TO authenticated;
-- GRANT USAGE, SELECT ON SEQUENCE items_id_seq TO authenticated;
-- GRANT USAGE, SELECT ON SEQUENCE item_tags_id_seq TO authenticated;
