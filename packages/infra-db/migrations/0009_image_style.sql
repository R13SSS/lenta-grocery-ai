-- Dish photos: style version (model/prompt generation). Photos of an older style are regenerated once.
ALTER TABLE recipe_images ADD COLUMN style_version INTEGER NOT NULL DEFAULT 1 CHECK (style_version >= 1);
UPDATE app_meta SET value = '9' WHERE key = 'schema_version';
