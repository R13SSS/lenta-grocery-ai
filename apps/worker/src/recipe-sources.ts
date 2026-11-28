/**
 * Owner-only intake for user-supplied Schema.org JSON-LD.
 * This endpoint never fetches source URLs: it parses pasted data and stores a review draft.
 */
import type { Hono } from 'hono';
import { nowIso } from './auth.js';
import { readJsonBody, isRecord, type AppEnv, type Middleware } from './app-env.js';
import { extractRecipeDraft } from './recipe-source-adapter.js';
import { normalizeRecipeIngredients } from './recipe-ingredient-normalizer.js';\nimport { findIngredientDuplicates } from './ingredient-canonicalizer.js';
import { assessRecipeDraft } from './recipe-draft-review.js';

const MAX_JSON_LD_CHARS = 200_000;
const MAX_DRAFTS_PER_USER = 100;

export function registerRecipeSourceRoutes(app: Hono<AppEnv>, requireSession: Middleware): void {
  app.get('/api/v1/recipe-sources/drafts', requireSession, async (c) => {
    const rows = await c.env.DB.prepare(
      `SELECT id, source_url, title, description, raw_ingredients_json, raw_instructions_json,
              time_minutes, servings, category, image_url, tags_json, content_permission,
              review_status, created_at, updated_at
       FROM recipe_source_drafts WHERE user_id = ?1 ORDER BY created_at DESC, id DESC LIMIT 100`,
    ).bind(c.get('session').userId).all<Record<string, unknown>>();
    return c.json({ drafts: rows.results.map((r) => {
      const ingredients = JSON.parse(String(r.raw_ingredients_json)) as string[];
      const candidates = normalizeRecipeIngredients(ingredients);
      const duplicateGroups = findIngredientDuplicates(candidates);
      return {
      id: r.id, sourceUrl: r.source_url, title: r.title, description: r.description,
      ingredients, ingredientCandidates: candidates, duplicateGroups,
      reviewCheck: assessRecipeDraft(
        candidates,
        JSON.parse(String(r.raw_instructions_json)) as string[], String(r.title ?? ''),
        typeof r.servings === 'number' ? r.servings : null,
        typeof r.time_minutes === 'number' ? r.time_minutes : null,
      ),
      instructions: JSON.parse(String(r.raw_instructions_json)) as string[],
      timeMinutes: r.time_minutes, servings: r.servings, category: r.category,
      imageUrl: r.image_url, tags: JSON.parse(String(r.tags_json)) as string[],
      contentPermission: r.content_permission, reviewStatus: r.review_status,
      createdAt: r.created_at, updatedAt: r.updated_at,
      };
    }) });
  });

  app.patch('/api/v1/recipe-sources/drafts/:id', requireSession, async (c) => {
    const idText = c.req.param('id') ?? '';
    if (!/^\d{1,12}$/.test(idText) || Number(idText) < 1) return c.json({ error: 'not_found' }, 404);
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    if (!isRecord(parsed.body)) return c.json({ error: 'invalid_request' }, 400);
    const status = parsed.body.reviewStatus;
    const permission = parsed.body.contentPermission;
    if (status === undefined && permission === undefined) return c.json({ error: 'empty_update' }, 400);
    // Approval is intentionally unavailable here: it requires normalized ingredients,
    // verified instructions and a separate content-rights decision.
    if (status !== undefined && status !== 'review_required' && status !== 'rejected') {
      return c.json({ error: 'approval_requires_full_review' }, 409);
    }
    const allowedPermissions = ['unknown', 'link_only', 'metadata_allowed', 'full_content_allowed'];
    if (permission !== undefined && (typeof permission !== 'string' || !allowedPermissions.includes(permission))) {
      return c.json({ error: 'invalid_content_permission' }, 400);
    }
    const userId = c.get('session').userId;
    const id = Number(idText);
    const updates: string[] = [];
    const values: (string | number)[] = [];
    if (status !== undefined) { updates.push('review_status = ?'); values.push(status); }
    if (permission !== undefined) { updates.push('content_permission = ?'); values.push(permission as string); }
    updates.push('updated_at = ?'); values.push(nowIso());
    values.push(id, userId);
    const result = await c.env.DB.prepare(
      `UPDATE recipe_source_drafts SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`,
    ).bind(...values).run();
    if ((result.meta.changes ?? 0) === 0) return c.json({ error: 'not_found' }, 404);
    const row = await c.env.DB.prepare(
      'SELECT id, review_status, content_permission, updated_at FROM recipe_source_drafts WHERE id = ?1 AND user_id = ?2',
    ).bind(id, userId).first<{ id: number; review_status: string; content_permission: string; updated_at: string }>();
    return c.json({ ok: true, draft: row && {
      id: row.id, reviewStatus: row.review_status, contentPermission: row.content_permission, updatedAt: row.updated_at,
    } });
  });

  app.post('/api/v1/recipe-sources/drafts', requireSession, async (c) => {
    const parsed = await readJsonBody(c);
    if (!parsed.ok) return parsed.res;
    if (!isRecord(parsed.body) || typeof parsed.body.sourceUrl !== 'string' ||
        !(typeof parsed.body.jsonLd === 'string' || isRecord(parsed.body.jsonLd) || Array.isArray(parsed.body.jsonLd))) {
      return c.json({ error: 'invalid_request' }, 400);
    }
    const raw = parsed.body.jsonLd;
    const rawText = typeof raw === 'string' ? raw : JSON.stringify(raw);
    if (rawText.length > MAX_JSON_LD_CHARS) return c.json({ error: 'payload_too_large' }, 413);
    let jsonLd: unknown = raw;
    if (typeof raw === 'string') {
      try { jsonLd = JSON.parse(raw) as unknown; } catch { return c.json({ error: 'invalid_json_ld' }, 400); }
    }
    const draft = extractRecipeDraft(jsonLd, parsed.body.sourceUrl);
    if (!draft) return c.json({ error: 'invalid_recipe_source' }, 422);
    if (draft.description && draft.description.length > 2000 ||
        draft.title.length > 200 || draft.rawIngredients.length > 80 ||
        draft.rawInstructions.length > 80 || draft.tags.length > 100 ||
        draft.rawIngredients.some((v) => v.length > 500) ||
        draft.rawInstructions.some((v) => v.length > 2000) ||
        draft.tags.some((v) => v.length > 120)) {
      return c.json({ error: 'draft_limits_exceeded' }, 422);
    }
    const userId = c.get('session').userId;
    const db = c.env.DB;
    // Check duplicates before the quota: re-submitting an existing source remains idempotent
    // even when the owner has reached the draft cap.
    const existing = await db.prepare(
      'SELECT id, review_status, content_permission, created_at FROM recipe_source_drafts WHERE user_id = ?1 AND source_url = ?2',
    ).bind(userId, draft.sourceUrl).first<{ id: number; review_status: string; content_permission: string; created_at: string }>();
    if (existing) return c.json({
      ok: true, created: false, draft: { id: existing.id, title: draft.title, sourceUrl: draft.sourceUrl,
        reviewStatus: existing.review_status, contentPermission: existing.content_permission, createdAt: existing.created_at },
    });
    const count = await db.prepare('SELECT COUNT(*) AS n FROM recipe_source_drafts WHERE user_id = ?1')
      .bind(userId).first<{ n: number }>();
    if ((count?.n ?? 0) >= MAX_DRAFTS_PER_USER) return c.json({ error: 'draft_limit_reached' }, 429);
    const now = nowIso();
    const result = await db.prepare(
      `INSERT INTO recipe_source_drafts
       (user_id, source_url, title, description, raw_ingredients_json, raw_instructions_json,
        time_minutes, servings, category, image_url, tags_json, content_permission,
        review_status, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 'unknown', 'review_required', ?12, ?12)
       ON CONFLICT(user_id, source_url) DO NOTHING`,
    ).bind(userId, draft.sourceUrl, draft.title, draft.description,
      JSON.stringify(draft.rawIngredients), JSON.stringify(draft.rawInstructions),
      draft.timeMinutes, draft.servings, draft.category, draft.imageUrl,
      JSON.stringify(draft.tags), now).run();
    const row = await db.prepare(
      'SELECT id, review_status, content_permission, created_at FROM recipe_source_drafts WHERE user_id = ?1 AND source_url = ?2',
    ).bind(userId, draft.sourceUrl).first<{ id: number; review_status: string; content_permission: string; created_at: string }>();
    return c.json({
      ok: true, created: (result.meta.changes ?? 0) > 0,
      draft: row && { id: row.id, title: draft.title, sourceUrl: draft.sourceUrl,
        reviewStatus: row.review_status, contentPermission: row.content_permission, createdAt: row.created_at },
    }, (result.meta.changes ?? 0) > 0 ? 201 : 200);
  });
}
