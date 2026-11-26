// lga-phase02-probe — Phase 02 Cloudflare→Lenta reachability probe.
// Public / unauthenticated endpoints only. No secrets, no cookies, no storage.
// Sequential requests, 4 per run, only when the guarded path is called.
// Returns a sanitized summary (status, content type, timing, size, edge signals) — never bodies.

const PROBE_VERSION = "0.1.1";
const RUN_PATH = "/run-3af99201ed163a4b";

const TARGETS = [
  {
    name: "integration_item",
    category: "public_catalog_api",
    url: "https://integration.api.lenta.com/catalog/v1/items/689468?stores=46&channel=lo&retailBrand=lo",
    json: true,
  },
  {
    name: "integration_search",
    category: "public_catalog_api",
    url: "https://integration.api.lenta.com/catalog/v1/items?stores=46&channel=lo&retailBrand=lo&query=%D0%BC%D0%BE%D0%BB%D0%BE%D0%BA%D0%BE&limit=2&offset=0",
    json: true,
  },
  {
    name: "web_home",
    category: "public_web",
    url: "https://lenta.com/",
    json: false,
  },
  {
    name: "account_purchases_unauthenticated",
    category: "account_api_no_credentials",
    url: "https://lenta.com/api-gateway/v1/purchases?startDate=2026-11-01&endDate=2026-11-25&operationType=all&limit=1&offset=0",
    json: false,
  },
];

const HEADERS = {
  "User-Agent": "lga-phase02-probe/0.1 (personal non-commercial project; low-rate test)",
  "Accept": "application/json, text/html;q=0.9, */*;q=0.5",
  "Accept-Language": "ru-RU,ru;q=0.9",
};

async function probe(t) {
  const started = Date.now();
  try {
    const res = await fetch(t.url, { method: "GET", headers: HEADERS, redirect: "manual" });
    const body = await res.text();
    const ms = Date.now() - started;
    const lower = body.slice(0, 20000).toLowerCase();
    const headerNames = [...res.headers.keys()];
    const out = {
      name: t.name,
      category: t.category,
      status: res.status,
      content_type: res.headers.get("content-type"),
      ms,
      bytes: body.length,
      server: res.headers.get("server"),
      location: res.status >= 300 && res.status < 400 ? res.headers.get("location") : null,
      qrator_signal:
        headerNames.some((h) => h.toLowerCase().includes("qrator")) ||
        (res.headers.get("set-cookie") || "").toLowerCase().includes("qrator") ||
        lower.includes("qrator"),
      captcha_signal: lower.includes("captcha"),
      header_names: headerNames.filter((h) => !/^(set-cookie)$/i.test(h)),
      set_cookie_names: (res.headers.get("set-cookie") || "")
        .split(/,(?=\s*[A-Za-z0-9_\-]+=)/)
        .map((c) => c.split("=")[0].trim())
        .filter(Boolean),
    };
    // Small non-JSON responses (block/challenge pages) are public and contain no personal data:
    // keep a short sample as evidence. JSON and large bodies are never echoed.
    if (!t.json && body.length <= 2000) out.body_sample = body.slice(0, 400);
    if (t.json && (out.content_type || "").includes("json")) {
      try {
        const j = JSON.parse(body);
        out.json_top_keys = Object.keys(j).slice(0, 20);
        if (Array.isArray(j.items)) out.items_count = j.items.length;
        if (typeof j.total === "number") out.total = j.total;
        if (j.prices && typeof j.prices === "object") out.price_fields = Object.keys(j.prices);
      } catch (e) {
        out.json_parse_error = String(e).slice(0, 120);
      }
    }
    return out;
  } catch (e) {
    return { name: t.name, category: t.category, error: String(e).slice(0, 200), ms: Date.now() - started };
  }
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== "GET" || url.pathname !== RUN_PATH) {
      return new Response("Not found", { status: 404 });
    }
    const results = [];
    for (const t of TARGETS) results.push(await probe(t));
    const summary = {
      probe: "lga-phase02-probe",
      version: PROBE_VERSION,
      finished_at_utc: new Date().toISOString(),
      worker_colo: request.cf && request.cf.colo,
      results,
    };
    return new Response(JSON.stringify(summary, null, 2), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  },
};
