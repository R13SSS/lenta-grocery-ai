-- Keep an independent basket for each selected Lenta store.
-- Existing rows are assigned to the user's current store before the old key is replaced.
CREATE TABLE basket_items_new (
  user_id         INTEGER NOT NULL REFERENCES users(id),
  product_id      TEXT    NOT NULL REFERENCES products(product_id),
  quantity_milli  INTEGER NOT NULL CHECK (quantity_milli > 0 AND quantity_milli <= 1000000),
  added_at        TEXT    NOT NULL,
  updated_at      TEXT    NOT NULL,
  store_id        INTEGER NOT NULL CHECK (store_id > 0),
  PRIMARY KEY (user_id, product_id, store_id)
) STRICT;

INSERT INTO basket_items_new (user_id, product_id, quantity_milli, added_at, updated_at, store_id)
SELECT b.user_id, b.product_id, b.quantity_milli, b.added_at, b.updated_at,
       COALESCE(u.lenta_store_id, 10)
FROM basket_items b JOIN users u ON u.id = b.user_id;

DROP TABLE basket_items;
ALTER TABLE basket_items_new RENAME TO basket_items;

CREATE INDEX basket_items_user_store ON basket_items(user_id, store_id);
CREATE INDEX price_observations_store_product_latest ON price_observations(product_id, store_id, observed_at DESC, id DESC);
CREATE INDEX recipe_products_store_resolution ON recipe_products(recipe_id, resolved_store_id, ingredient_idx);
UPDATE app_meta SET value = '13' WHERE key = 'schema_version';
