-- User-submitted Schema.org recipe drafts. No crawling and no automatic content approval.
CREATE TABLE recipe_source_drafts (
  id                    INTEGER PRIMARY KEY,
  user_id               INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_url            TEXT    NOT NULL CHECK (length(source_url) BETWEEN 1 AND 500),
  title                 TEXT    NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  description           TEXT    CHECK (description IS NULL OR length(description) <= 2000),
  raw_ingredients_json  TEXT    NOT NULL CHECK (length(raw_ingredients_json) <= 40000),
  raw_instructions_json TEXT    NOT NULL CHECK (length(raw_instructions_json) <= 40000),
  time_minutes          INTEGER CHECK (time_minutes IS NULL OR time_minutes BETWEEN 1 AND 1440),
  servings              INTEGER CHECK (servings IS NULL OR servings BETWEEN 1 AND 24),
  category              TEXT CHECK (category IS NULL OR length(category) <= 120),
  image_url             TEXT CHECK (image_url IS NULL OR length(image_url) <= 500),
  tags_json             TEXT    NOT NULL CHECK (length(tags_json) <= 10000),
  content_permission    TEXT    NOT NULL DEFAULT 'unknown'
                        CHECK (content_permission IN ('unknown', 'link_only', 'metadata_allowed', 'full_content_allowed')),
  review_status         TEXT    NOT NULL DEFAULT 'review_required'
                        CHECK (review_status IN ('review_required', 'approved', 'rejected')),
  created_at            TEXT    NOT NULL,
  updated_at            TEXT    NOT NULL,
  UNIQUE (user_id, source_url)
) STRICT;
CREATE INDEX recipe_source_drafts_user_status ON recipe_source_drafts(user_id, review_status, created_at DESC);
UPDATE app_meta SET value = '11' WHERE key = 'schema_version';
