# Database — Reading List

Hosted on [Supabase](https://supabase.com) (PostgreSQL). See [supabase/schema.sql](./supabase/schema.sql) for the executable migration.

---

## Tables

### `profiles`
Extends Supabase's built-in `auth.users`. Created automatically on first login via a trigger.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | FK → `auth.users.id`, primary key |
| `display_name` | `text` | Pulled from Google OAuth on first login |
| `avatar_url` | `text` | Google profile photo URL |
| `daily_time_budget_minutes` | `int` | Default `30`. Used by queue algorithm to size daily suggestions |
| `created_at` | `timestamptz` | Auto-set |

---

### `tags`
Lightweight organizational labels. Flat — no nesting in v1.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | FK → `auth.users.id` |
| `name` | `text` | e.g. `"React"`, `"Career"` |
| `color` | `text` | Hex color string, default `#6366f1` (indigo) |
| `icon` | `text` | Emoji or lucide icon name (optional) |
| `is_focus` | `bool` | If `true`, items with this tag score higher in the queue algorithm |
| `created_at` | `timestamptz` | Auto-set |

**Constraints:** `(user_id, name)` unique — no duplicate tag names per user.

---

### `items`
The core table. One row per saved item regardless of content type.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | FK → `auth.users.id` |
| `url` | `text` | Nullable — plain notes have no URL |
| `title` | `text` | Required. Auto-populated from metadata enrichment |
| `description` | `text` | OG description or repo description |
| `thumbnail_url` | `text` | OG image, YouTube thumbnail, etc. |
| `favicon_url` | `text` | Used on cards when no thumbnail |
| `content_type` | `text` | `link` \| `video` \| `document` \| `note` |
| `source` | `text` | `youtube` \| `github` \| `instagram` \| `web` \| `manual` |
| `status` | `text` | `unread` \| `in_progress` \| `done`. Default `unread` |
| `estimated_minutes` | `int` | Nullable. YouTube = duration; articles = word count ÷ 200 |
| `tags` | `text[]` | Array of tag names (denormalized for query speed). Synced from `item_tags` |
| `notes` | `text` | User's personal notes on the item |
| `skip_count` | `int` | Incremented each time user skips this in the daily queue |
| `last_skipped_at` | `timestamptz` | Used with `skip_count` to decay penalty over time |
| `enrichment_status` | `text` | `pending` \| `done` \| `failed`. Tracks background metadata fetch |
| `created_at` | `timestamptz` | Auto-set |
| `updated_at` | `timestamptz` | Auto-updated via trigger |
| `consumed_at` | `timestamptz` | Set when status → `done` |

**Constraints:**
- `content_type` must be one of the four values above
- `status` must be one of the three values above
- `source` is free-text with recommended values enforced at the app layer

---

### `item_tags` *(join table)*
Normalized relationship between items and tags. The `items.tags` text array is a denormalized copy for fast reads; this table is the source of truth for tag assignment.

| Column | Type | Notes |
|---|---|---|
| `item_id` | `uuid` | FK → `items.id` ON DELETE CASCADE |
| `tag_id` | `uuid` | FK → `tags.id` ON DELETE CASCADE |
| `created_at` | `timestamptz` | When the tag was assigned |

**Primary key:** `(item_id, tag_id)`

---

## Indexes

```sql
-- Fast lookup of all items for a user (main dashboard query)
CREATE INDEX items_user_id_status_idx ON items (user_id, status);

-- Queue algorithm sorts by created_at, skip_count
CREATE INDEX items_queue_idx ON items (user_id, status, skip_count, created_at);

-- Tag filtering
CREATE INDEX items_tags_gin_idx ON items USING GIN (tags);
```

---

## Queue Algorithm Data Access (see @DESIGN.md)

The queue scoring function in `lib/queue.ts` reads from three tables per user session. Here's what columns it needs:

```
items.created_at              → days_since_added weight (0.4)
tags.is_focus                 → tag_priority weight (0.3) — joined via item_tags
items.estimated_minutes       → duration fit for daily budget (0.15)
items.skip_count              → decay penalty (-0.2)
items.tags[]                  → serendipity factor (0.1) — cross-check recently completed
items.consumed_at             → identifies recently done items for serendipity calc
profiles.daily_time_budget_minutes → caps total queue time (default 30 min)
```

**Query pattern:** JOIN items + item_tags + tags WHERE `items.status IN ('unread', 'in_progress')` AND `items.user_id = auth.uid()`.

**Key index:** `items_queue_idx ON items(user_id, status, skip_count, created_at DESC)` — this is designed specifically for the queue query. Do not remove it.

---

## Row-Level Security (RLS)

All tables have RLS enabled. Users can only read and write their own rows.

```sql
-- profiles
POLICY "Users can read own profile"   SELECT  auth.uid() = id
POLICY "Users can update own profile" UPDATE  auth.uid() = id

-- tags
POLICY "Users manage own tags"        ALL     auth.uid() = user_id

-- items
POLICY "Users manage own items"       ALL     auth.uid() = user_id

-- item_tags (access via items join — checked transitively)
POLICY "Users manage own item_tags"   ALL     auth.uid() = (SELECT user_id FROM items WHERE id = item_id)
```

---

## Triggers

```sql
-- Auto-create profile on first Google login
CREATE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Auto-update items.updated_at
CREATE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER items_updated_at
  BEFORE UPDATE ON items
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

---

## Real-time

Enable Supabase Realtime on the `items` table so new items added via the browser extension appear on the dashboard without a page refresh:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE items;
```

The frontend subscribes to `INSERT` and `UPDATE` events filtered by `user_id`.

---

## Notes & Open Questions

- **`items.tags` denormalization**: The text array on `items` is synced via app logic (not a trigger) for now. If sync bugs appear, add a DB trigger to keep it in sync with `item_tags`.
- **Full-text search**: Not implemented in v1. If needed, add a `tsvector` generated column on `items(title, description)` and a GIN index.
- **Tag nesting**: Currently flat. If users want parent categories (e.g. "Tech > React"), consider a `parent_id` self-reference on `tags` — but this adds complexity to the ring/filter UI.
- **Soft delete**: No `deleted_at` column yet. Items are hard-deleted. Add soft delete if undo/trash functionality is desired.
