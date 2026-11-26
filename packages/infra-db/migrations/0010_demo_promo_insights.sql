-- Demo readiness: presentation mode, promo snapshot for recipe generation, event log for retailer metrics.

ALTER TABLE user_preferences ADD COLUMN presentation_mode INTEGER NOT NULL DEFAULT 0 CHECK (presentation_mode IN (0, 1));

-- Current strong promotions in ingredient categories (refreshed at most every 12 h per store).
CREATE TABLE promo_snapshots (
  store_id    INTEGER PRIMARY KEY CHECK (store_id > 0),
  fetched_at  TEXT    NOT NULL,
  items_json  TEXT    NOT NULL CHECK (length(items_json) <= 20000)
) STRICT;

-- What the owner did with recipes; the basis of the «Для Ленты» metrics. Money in integer kopecks.
CREATE TABLE events (
  id               INTEGER PRIMARY KEY,
  user_id          INTEGER NOT NULL REFERENCES users(id),
  at               TEXT    NOT NULL,
  type             TEXT    NOT NULL CHECK (type IN ('recipes_generated', 'recipe_liked', 'recipe_disliked', 'recipe_to_basket',
                                                    'plan_to_basket', 'ingredient_to_basket', 'substitution')),
  recipe_id        INTEGER,
  items            INTEGER NOT NULL DEFAULT 0 CHECK (items >= 0),
  amount_kop       INTEGER NOT NULL DEFAULT 0 CHECK (amount_kop BETWEEN 0 AND 100000000000),
  own_brand_items  INTEGER NOT NULL DEFAULT 0 CHECK (own_brand_items >= 0),
  promo_items      INTEGER NOT NULL DEFAULT 0 CHECK (promo_items >= 0),
  savings_kop      INTEGER NOT NULL DEFAULT 0 CHECK (savings_kop BETWEEN 0 AND 100000000000)
) STRICT;
CREATE INDEX events_user_type ON events (user_id, type, at);

-- Early test recipes below the current quality floor (< 5 ingredients) that were never decided on.
DELETE FROM recipes WHERE status = 'new' AND json_array_length(ingredients_json) < 5;

UPDATE app_meta SET value = '10' WHERE key = 'schema_version';
