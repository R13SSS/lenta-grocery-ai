-- Correct the owner's store (2026-11-26): Integration API store 46 is a delivery hub returned by
-- /v1/stores/nearest/hub; the hypermarket ТК10 (nab. Obvodnogo kanala 118 k7, 24 h) is store 10.
-- Verified: store 10 + channel lo matched lenta.com prices for 23/24 sampled products.
UPDATE users SET lenta_store_id = 10 WHERE id = 1 AND lenta_store_id = 46;
UPDATE app_meta SET value = '6' WHERE key = 'schema_version';
