-- 0002_user_store.sql — owner's Lenta store context (store id 46 = Гипер Лента, наб. Обводного канала 118 к7, Санкт-Петербург;
-- verified via the public Integration API in Phase 01). Used for catalog prices (Phase 06) and the header location.
ALTER TABLE users ADD COLUMN lenta_store_id INTEGER CHECK (lenta_store_id IS NULL OR lenta_store_id > 0);
ALTER TABLE users ADD COLUMN city TEXT;
UPDATE users SET lenta_store_id = 46, city = 'Санкт-Петербург' WHERE id = 1;
UPDATE app_meta SET value = '2' WHERE key = 'schema_version';
