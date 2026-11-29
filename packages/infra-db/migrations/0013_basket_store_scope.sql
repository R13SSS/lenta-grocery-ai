-- Basket contents belong to a selected Lenta store; switching stores must not mix assortments.
ALTER TABLE basket_items ADD COLUMN store_id INTEGER CHECK (store_id IS NULL OR store_id > 0);
UPDATE basket_items
SET store_id = COALESCE((SELECT lenta_store_id FROM users WHERE users.id = basket_items.user_id), 10)
WHERE store_id IS NULL;
CREATE INDEX basket_items_user_store ON basket_items(user_id, store_id);
CREATE INDEX price_observations_store_product_latest ON price_observations(product_id, store_id, observed_at DESC, id DESC);
CREATE INDEX recipe_products_store_resolution ON recipe_products(recipe_id, resolved_store_id, ingredient_idx);
UPDATE app_meta SET value = '13' WHERE key = 'schema_version';
