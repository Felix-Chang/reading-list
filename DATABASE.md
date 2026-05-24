# Database — Reading List

Hosted on [Supabase](https://supabase.com) (PostgreSQL). See [supabase/schema.sql](./supabase/schema.sql) for the executable migration.

**Auth:** Clerk (not Supabase Auth). User IDs are Clerk strings (e.g. `user_2abc...`), not UUIDs. There is no FK to `auth.users`.

---

## Tables

### `profiles`
One row per Clerk user. Auto-upserted on first login via `app/page.tsx` using the service role client — no DB trigger needed.

| Column | Type | Notes |
|---|---|---|
| `id` | `text` | Clerk user ID (e.g. `user_2abc...`), primary key |
| `display_name` | `text` | Pulled from Clerk on first login (`user.fullName ?? user.firstName`) |
| `avatar_url` | `text` | Clerk avatar URL (`user.imageUrl` — always present) |
| `daily_time_budget_minutes` | `int` | Default `30`. Used by queue algorithm to size daily suggestions |
| `created_at` | `timestamptz` | Auto-set |
| `updated_at` | `timestamptz` | Auto-updated via trigger |

---

### `tags`
Lightweight organizational labels. Flat — no nesting in v1.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key |
| `user_id` | `text` | Clerk user ID |
| `name` | `text` | e.g. `"React"`, `"Career"` |
| `color` | `text` | Hex color string, default `#6366f1` (indigo) |
| `icon` | `text` | Emoji or lucide icon name (optional) |
| `is_focus` | `bool` | If `true`, items with this tag score higher in the queue algorithm |
| `created_at` | `timestamptz` | Auto-set |
| `updated_at` | `timestamptz` | Auto-updated via trigger |

**Constraints:** `(user_id, name)` unique — no duplicate tag names per user.

---

### `items`
The core table. One row per saved item regardless of content type.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key |
| `user_id` | `text` | Clerk user ID |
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
CREATE INDEX items_user_status_idx ON items (user_id, status);

-- Queue algorithm sorts by created_at, skip_count
CREATE INDEX items_queue_idx ON items (user_id, status, skip_count, created_at DESC);

-- Tag filtering
CREATE INDEX items_tags_gin_idx ON items USING GIN (tags);

-- Recency sorting
CREATE INDEX items_created_at_idx ON items (created_at DESC);

-- Tag lookup by user
CREATE INDEX tags_user_id_idx ON tags (user_id);

-- item_tags reverse lookup
CREATE INDEX item_tags_tag_id_idx ON item_tags (tag_id);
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

**Query pattern:** JOIN items + item_tags + tags WHERE `items.status IN ('unread', 'in_progress')` AND `items.user_id = <clerk_user_id>`.

**Key index:** `items_queue_idx ON items(user_id, status, skip_count, created_at DESC)` — designed specifically for the queue query. Do not remove it.

---

## Row-Level Security (RLS)

All tables have RLS enabled. Policies use `current_setting('app.current_user_id', true)` (injected per-request by the app layer) rather than `auth.uid()` (which only works with Supabase Auth JWTs).

```sql
-- profiles
POLICY "Users can read own profile"   SELECT  current_setting('app.current_user_id', true)::text = id
POLICY "Users can update own profile" UPDATE  current_setting('app.current_user_id', true)::text = id

-- tags
POLICY "Users manage own tags"        ALL     current_setting('app.current_user_id', true)::text = user_id

-- items
POLICY "Users manage own items"       ALL     current_setting('app.current_user_id', true)::text = user_id

-- item_tags (access via items join — checked transitively)
POLICY "Users manage own item_tags"   ALL     current_setting('app.current_user_id', true)::text = (SELECT user_id FROM items WHERE id = item_id)
```

**Server-side writes** (profile creation, API routes) use `createServiceClient()` from `lib/supabase/server.ts`, which uses the `SUPABASE_SERVICE_ROLE_KEY` and bypasses RLS entirely. Never expose the service role key to the client.

---

## Triggers

```sql
-- Auto-update updated_at on row modification (items, tags, profiles)
CREATE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER items_updated_at    BEFORE UPDATE ON items    FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER tags_updated_at     BEFORE UPDATE ON tags     FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at();
```

**Profile creation** is handled in `app/page.tsx` — on every authenticated page load, it upserts a row into `profiles` using the Clerk user data (`id`, `display_name`, `avatar_url`). The upsert is idempotent (no-op if the row already exists).

---

## Real-time

`items`, `tags`, and `item_tags` are all added to Supabase's realtime publication so changes sync instantly across tabs and devices:

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE items, tags, item_tags;
```

The frontend subscribes to `INSERT` and `UPDATE` events filtered by `user_id`.

---

## Notes & Open Questions

- **`items.tags` denormalization**: The text array on `items` is synced via app logic (not a trigger) for now. If sync bugs appear, add a DB trigger to keep it in sync with `item_tags`.
- **Full RLS with Clerk JWT**: Currently server-side writes use the service role key. A future improvement is to set up a Clerk JWT template that Supabase trusts, so `auth.uid()` works natively and the `current_setting` workaround can be removed.
- **Full-text search**: Not implemented in v1. If needed, add a `tsvector` generated column on `items(title, description)` and a GIN index.
- **Tag nesting**: Currently flat. If users want parent categories (e.g. "Tech > React"), consider a `parent_id` self-reference on `tags`.
- **Soft delete**: No `deleted_at` column yet. Items are hard-deleted. Add soft delete if undo/trash functionality is desired.
