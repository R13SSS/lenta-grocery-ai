-- Recipe-to-product matches are resolved against a store-specific assortment.
-- NULL legacy values intentionally trigger a fresh resolution on the next recipe view.
ALTER TABLE recipe_products ADD COLUMN resolved_store_id INTEGER CHECK (resolved_store_id IS NULL OR resolved_store_id > 0);
UPDATE app_meta SET value = '12' WHERE key = 'schema_version';
