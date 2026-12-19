// Shared API client for the production app.
// Server data is ALWAYS the source of truth. localStorage is only a
// temporary offline cache/fallback, so data is shared across phones,
// computers and browsers when the Vercel API + DATABASE_URL are available.

const STORAGE_KEY = "abu_al_khair_shop_data_v3";
const originalFetch = window.fetch.bind(window);
window.__abuAlKhairOriginalFetch = originalFetch;

const emptyState = {
  customers: [],
  devices: [],
  controllers: [],
  invoices: [],
  products: [],
  movements: [],
};

function readState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...emptyState };
    const parsed = JSON.parse(raw);
    return { ...emptyState, ...parsed };
  } catch {
    return { ...emptyState };
  }
}

function writeState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn("Local cache save failed", error);
  }
}

function responseJson(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function resourceFromUrl(url) {
  const parsed = new URL(url, window.location.origin);
  const match = parsed.pathname.match(/^\/api\/([^/]+)/);
  return match ? match[1] : null;
}

function idFromUrl(url) {
  const parsed = new URL(url, window.location.origin);
  const parts = parsed.pathname.split("/").filter(Boolean);
  const last = parts[parts.length - 1];
  return /^\d+$/.test(last) ? Number(last) : null;
}

function cacheServerData(resource, data) {
  if (!Object.prototype.hasOwnProperty.call(emptyState, resource)) return;
  const state = readState();
  if (Array.isArray(data)) {
    state[resource] = data;
  } else if (data && typeof data === "object" && data.id != null) {
    const list = Array.isArray(state[resource]) ? [...state[resource]] : [];
    const index = list.findIndex((x) => Number(x.id) === Number(data.id));
    if (index >= 0) list[index] = data;
    else list.unshift(data);
    state[resource] = list;
  }
  writeState(state);
}

async function tryLegacyDataMigration() {
  const onceKey = "abu_al_khair_server_migration_attempted_v2";
  if (localStorage.getItem(onceKey) === "1") return;

  const legacy = readState();
  const hasLocalData = Object.values(legacy).some((value) => Array.isArray(value) && value.length > 0);
  if (!hasLocalData) return;

  try {
    const checks = await Promise.all([
      originalFetch("/api/customers", { cache: "no-store" }).then((r) => r.json()),
      originalFetch("/api/devices", { cache: "no-store" }).then((r) => r.json()),
      originalFetch("/api/controllers", { cache: "no-store" }).then((r) => r.json()),
    ]);
    const serverHasData = checks.some((value) => Array.isArray(value) && value.length > 0);
    if (serverHasData) return;

    const response = await originalFetch("/api/migrate-local", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customers: legacy.customers || [],
        devices: legacy.devices || [],
        controllers: legacy.controllers || [],
        movements: legacy.movements || [],
      }),
    });
    if (!response.ok) return;
    localStorage.setItem(onceKey, "1");
  } catch {
    // Keep local cache as an offline fallback.
  }
}

async function smartFetch(input, init = {}) {
  const url = typeof input === "string" ? input : input.url;
  const resource = resourceFromUrl(url);

  // Non-data endpoints (authentication/settings) must always use the server.
  if (!resource || resource === "settings" || resource === "auth" || resource === "migrate-local") {
    return originalFetch(input, init);
  }

  try {
    // NEVER use localStorage as the first choice. This is what makes data
    // shared across devices.
    const response = await originalFetch(input, init);

    const clone = response.clone();
    clone.text().then((text) => {
      try {
        const data = text ? JSON.parse(text) : {};
        if (response.ok) cacheServerData(resource, data);
      } catch {
        // The UI will surface a useful server error when the response is not JSON.
      }
    }).catch(() => {});

    const method = (init?.method || "GET").toUpperCase();
    if (response.ok && method === "DELETE" && resource && Object.prototype.hasOwnProperty.call(emptyState, resource)) {
      const deletedId = idFromUrl(url);
      if (deletedId != null) {
        const state = readState();
        state[resource] = (state[resource] || []).filter((item) => Number(item?.id) !== Number(deletedId));
        writeState(state);
      }
    }

    if (response.ok && (init?.method === undefined || method === "GET")) {
      tryLegacyDataMigration().catch(() => {});
    }

    // The server is authoritative. Never silently save/delete into a browser-only
    // copy when Vercel/Neon fails, because that creates different data per device.
    return response;
  } catch {
    return responseJson({ message: "تعذر الاتصال بالخادم المشترك. تأكد من إعداد DATABASE_URL في Vercel." }, 503);
  }
}

window.fetch = smartFetch;
