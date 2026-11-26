-- Generated dish photos (Workers AI flux-1-schnell, free allocation). Stored as base64 JPEG text
-- (the model's native output; avoids D1 BLOB → number[] conversion cost). One row per recipe.
ALTER TABLE recipes ADD COLUMN photo_prompt TEXT CHECK (photo_prompt IS NULL OR length(photo_prompt) <= 400);

CREATE TABLE recipe_images (
  recipe_id    INTEGER PRIMARY KEY REFERENCES recipes(id) ON DELETE CASCADE,
  created_at   TEXT    NOT NULL,
  model        TEXT    NOT NULL,
  mime         TEXT    NOT NULL CHECK (mime IN ('image/jpeg', 'image/png', 'image/webp')),
  data_b64     TEXT    NOT NULL CHECK (length(data_b64) BETWEEN 100 AND 1800000)
) STRICT;

ALTER TABLE ai_usage ADD COLUMN images INTEGER NOT NULL DEFAULT 0 CHECK (images >= 0);

UPDATE app_meta SET value = '8' WHERE key = 'schema_version';
