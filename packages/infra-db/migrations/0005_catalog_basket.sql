-- Catalog cache, dated price observations and the owner's basket (owner request 2026-11-26).
-- Catalog prices are online estimates (Integration API, store 46, channel lo) — never receipt prices.

CREATE TABLE products (
  product_id     TEXT    PRIMARY KEY,
  name           TEXT    NOT NULL,
  image_url      TEXT,
  is_weight      INTEGER NOT NULL CHECK (is_weight IN (0, 1)),
  package_label  TEXT,
  gross_grams    INTEGER CHECK (gross_grams IS NULL OR gross_grams > 0),
  category_id    INTEGER,
  updated_at     TEXT    NOT NULL
) STRICT;

CREATE TABLE price_observations (
  id                    INTEGER PRIMARY KEY,
  product_id            TEXT    NOT NULL REFERENCES products(product_id),
  store_id              INTEGER NOT NULL,
  channel               TEXT    NOT NULL,
  observed_at           TEXT    NOT NULL,
  unit_price_kop        INTEGER NOT NULL CHECK (unit_price_kop BETWEEN 0 AND 100000000000),
  unit_regular_kop      INTEGER NOT NULL CHECK (unit_regular_kop BETWEEN 0 AND 100000000000),
  pack_price_kop        INTEGER NOT NULL CHECK (pack_price_kop BETWEEN 0 AND 100000000000),
  is_promo              INTEGER NOT NULL CHECK (is_promo IN (0, 1)),
  is_loyalty_price      INTEGER NOT NULL CHECK (is_loyalty_price IN (0, 1)),
  in_stock              INTEGER NOT NULL CHECK (in_stock IN (0, 1))
) STRICT;

CREATE INDEX price_observations_product ON price_observations(product_id, observed_at);

CREATE TABLE basket_items (
  user_id         INTEGER NOT NULL REFERENCES users(id),
  product_id      TEXT    NOT NULL REFERENCES products(product_id),
  quantity_milli  INTEGER NOT NULL CHECK (quantity_milli > 0 AND quantity_milli <= 1000000),
  added_at        TEXT    NOT NULL,
  updated_at      TEXT    NOT NULL,
  PRIMARY KEY (user_id, product_id)
) STRICT;

UPDATE app_meta SET value = '5' WHERE key = 'schema_version';
