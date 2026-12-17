const DEFAULT_RESPONSE_CACHE_TTL_MS = 30 * 1000;
const PERSISTENT_RESPONSE_CACHE_TTL_MS = 30 * 60 * 1000;
const STORAGE_PREFIX = "scm.responseCache.v2.";
const PERSISTENT_CACHE_MAX_BYTES = 512 * 1024;
const PERSISTENT_CACHE_BUDGET_BYTES = 4 * 1024 * 1024;
const BROADCAST_CHANNEL_NAME = "scm-response-cache";

const PERSISTABLE_PATH_PATTERNS = [
  /\/api\/v2\/scm\/foundation-pack(\?|$)/i,
  /\/api\/v2\/companies(\/selector)?(\?|$)/i,
  /\/api\/v2\/sectors(\/selector)?(\?|$)/i,
  /\/api\/v2\/departments(\/selector)?(\?|$)/i,
  /\/api\/v2\/vendors(\/selector)?(\?|$)/i,
  /\/api\/v2\/products(\/selector)?(\?|$)/i,
  /\/api\/v2\/projects(\/selector)?(\?|$)/i,
  /\/api\/v2\/units(\/selector)?(\?|$)/i,
  /\/api\/v2\/categories(\/selector)?(\?|$)/i,
  /\/api\/v2\/sub-?categories(\/selector)?(\?|$)/i,
  /\/api\/v2\/product-requests\/context\/request-brief(\?|$)/i,
  /\/api\/v2\/qc-departments\/summary(\?|$)/i,
  /\/api\/v2\/qc-failed-items\/summary(\?|$)/i,
];

const responseCache = new Map();
const inFlightResponses = new Map();
const responseCacheMetrics = {
  hits: 0,
  misses: 0,
  expired: 0,
  inFlightReuses: 0,
  loads: 0,
  stores: 0,
  clears: 0,
  clearedEntries: 0,
  persistentHits: 0,
  persistentMisses: 0,
  persistentStores: 0,
  persistentSkipped: 0,
  broadcastUpdates: 0,
};

let broadcastChannel = null;

function incrementCacheMetric(key, amount = 1) {
  responseCacheMetrics[key] = (responseCacheMetrics[key] || 0) + amount;
}

function stableSerialize(value) {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableSerialize(entry)).join(",")}]`;
  }

  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`)
      .join(",")}}`;
  }

  return JSON.stringify(value);
}

function getTokenFingerprint(config = {}) {
  const headerAuth = config?.headers?.Authorization || config?.headers?.authorization;

  if (headerAuth) {
    return String(headerAuth);
  }

  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage.getItem("token") || "anonymous";
  }

  return "anonymous";
}

function isExpired(entry) {
  return !entry || entry.expiresAt <= Date.now();
}

function canUseLocalStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function extractUrlFromCacheKey(key = "") {
  const marker = "::";
  const markerIndex = String(key).indexOf(marker);

  if (markerIndex === -1) {
    return String(key);
  }

  const remainder = String(key).slice(markerIndex + marker.length);
  const suffixIndex = remainder.search(/::(?:params|data|auth)=/);

  return suffixIndex === -1 ? remainder : remainder.slice(0, suffixIndex);
}

export function isSessionPersistableCacheKey(key = "") {
  const url = extractUrlFromCacheKey(key);
  return PERSISTABLE_PATH_PATTERNS.some((pattern) => pattern.test(url));
}

function getPersistentStorageKey(cacheKey) {
  return `${STORAGE_PREFIX}${cacheKey}`;
}

function listPersistentCacheEntries() {
  if (!canUseLocalStorage()) {
    return [];
  }

  const entries = [];

  for (let index = 0; index < window.localStorage.length; index += 1) {
    const storageKey = window.localStorage.key(index);

    if (!storageKey || !storageKey.startsWith(STORAGE_PREFIX)) {
      continue;
    }

    try {
      const raw = window.localStorage.getItem(storageKey);
      const parsed = raw ? JSON.parse(raw) : null;

      entries.push({
        storageKey,
        cacheKey: storageKey.slice(STORAGE_PREFIX.length),
        storedAt: Number(parsed?.storedAt) || 0,
        size: raw?.length || 0,
      });
    } catch {
      entries.push({
        storageKey,
        cacheKey: storageKey.slice(STORAGE_PREFIX.length),
        storedAt: 0,
        size: 0,
      });
    }
  }

  return entries;
}

function prunePersistentCacheBudget() {
  const entries = listPersistentCacheEntries();
  let totalSize = entries.reduce((sum, entry) => sum + entry.size, 0);

  if (totalSize <= PERSISTENT_CACHE_BUDGET_BYTES) {
    return;
  }

  entries
    .sort((left, right) => left.storedAt - right.storedAt)
    .forEach((entry) => {
      if (totalSize <= PERSISTENT_CACHE_BUDGET_BYTES) {
        return;
      }

      window.localStorage.removeItem(entry.storageKey);
      totalSize -= entry.size;
      incrementCacheMetric("clearedEntries");
    });
}

function readPersistentCacheEntry(cacheKey) {
  if (!canUseLocalStorage()) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(getPersistentStorageKey(cacheKey));

    if (!raw) {
      incrementCacheMetric("persistentMisses");
      return null;
    }

    const entry = JSON.parse(raw);

    if (isExpired(entry)) {
      window.localStorage.removeItem(getPersistentStorageKey(cacheKey));
      incrementCacheMetric("persistentMisses");
      return null;
    }

    incrementCacheMetric("persistentHits");
    return entry.value;
  } catch {
    incrementCacheMetric("persistentMisses");
    return null;
  }
}

function publishPersistentCacheUpdate(cacheKey, value, ttlMs) {
  if (!broadcastChannel) {
    return;
  }

  try {
    broadcastChannel.postMessage({
      type: "store",
      cacheKey,
      value,
      expiresAt: Date.now() + ttlMs,
    });
  } catch {
    // Ignore cross-tab publish failures.
  }
}

function writePersistentCacheEntry(cacheKey, value, ttlMs) {
  if (!canUseLocalStorage() || !isSessionPersistableCacheKey(cacheKey)) {
    return;
  }

  try {
    const now = Date.now();
    const payload = JSON.stringify({
      value,
      expiresAt: now + ttlMs,
      storedAt: now,
    });

    if (payload.length > PERSISTENT_CACHE_MAX_BYTES) {
      incrementCacheMetric("persistentSkipped");
      return;
    }

    window.localStorage.setItem(getPersistentStorageKey(cacheKey), payload);
    prunePersistentCacheBudget();
    incrementCacheMetric("persistentStores");
    publishPersistentCacheUpdate(cacheKey, value, ttlMs);
  } catch {
    incrementCacheMetric("persistentSkipped");
  }
}

function clearLegacySessionCacheEntries() {
  if (typeof window === "undefined" || !window.sessionStorage) {
    return;
  }

  const keysToRemove = [];

  for (let index = 0; index < window.sessionStorage.length; index += 1) {
    const storageKey = window.sessionStorage.key(index);

    if (storageKey?.startsWith("scm.responseCache.")) {
      keysToRemove.push(storageKey);
    }
  }

  keysToRemove.forEach((storageKey) => window.sessionStorage.removeItem(storageKey));
}

function clearPersistentCacheEntries(predicate) {
  if (!canUseLocalStorage()) {
    return;
  }

  const keysToRemove = [];

  for (let index = 0; index < window.localStorage.length; index += 1) {
    const storageKey = window.localStorage.key(index);

    if (!storageKey || !storageKey.startsWith(STORAGE_PREFIX)) {
      continue;
    }

    const cacheKey = storageKey.slice(STORAGE_PREFIX.length);

    if (typeof predicate !== "function" || predicate(cacheKey)) {
      keysToRemove.push(storageKey);
    }
  }

  keysToRemove.forEach((storageKey) => {
    window.localStorage.removeItem(storageKey);
    incrementCacheMetric("clearedEntries");
  });

  clearLegacySessionCacheEntries();
}

function hydrateMemoryFromPersistent(cacheKey, value, ttlMs) {
  responseCache.set(cacheKey, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

function ensureBroadcastChannel() {
  if (broadcastChannel || typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
    return broadcastChannel;
  }

  broadcastChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  broadcastChannel.onmessage = (event) => {
    const payload = event?.data;

    if (payload?.type !== "store" || !payload?.cacheKey) {
      return;
    }

    if (isExpired({ expiresAt: payload.expiresAt })) {
      return;
    }

    hydrateMemoryFromPersistent(payload.cacheKey, payload.value, PERSISTENT_RESPONSE_CACHE_TTL_MS);
    incrementCacheMetric("broadcastUpdates");
  };

  return broadcastChannel;
}

if (typeof window !== "undefined") {
  ensureBroadcastChannel();
}

export function buildResponseCacheKey({ method = "get", url, config = {} }) {
  const paramsSignature = config?.params ? `::params=${stableSerialize(config.params)}` : "";
  const dataSignature = config?.data ? `::data=${stableSerialize(config.data)}` : "";
  const authSignature = `::auth=${getTokenFingerprint(config)}`;

  return `${String(method).toUpperCase()}::${url}${paramsSignature}${dataSignature}${authSignature}`;
}

export function getCachedResponse(key) {
  const entry = responseCache.get(key);

  if (!entry || isExpired(entry)) {
    if (entry) {
      responseCache.delete(key);
      incrementCacheMetric("expired");
    }

    const persistentValue = readPersistentCacheEntry(key);

    if (persistentValue !== null) {
      hydrateMemoryFromPersistent(key, persistentValue, PERSISTENT_RESPONSE_CACHE_TTL_MS);
      incrementCacheMetric("hits");
      return persistentValue;
    }

    if (!entry) {
      incrementCacheMetric("misses");
    } else {
      incrementCacheMetric("misses");
    }

    return null;
  }

  incrementCacheMetric("hits");
  return entry.value;
}

export function getInFlightResponse(key) {
  return inFlightResponses.get(key) || null;
}

export function resolveResponseCacheTtlMs(key, options = {}) {
  const explicitTtl = Number(options?.ttlMs);

  if (Number.isFinite(explicitTtl) && explicitTtl > 0) {
    return explicitTtl;
  }

  if (isSessionPersistableCacheKey(key)) {
    return PERSISTENT_RESPONSE_CACHE_TTL_MS;
  }

  return DEFAULT_RESPONSE_CACHE_TTL_MS;
}

export function loadCachedResponse(key, loader, options = {}) {
  const ttlMs = resolveResponseCacheTtlMs(key, options);
  const cachedValue = getCachedResponse(key);

  if (cachedValue) {
    return Promise.resolve(cachedValue);
  }

  const inFlightValue = getInFlightResponse(key);

  if (inFlightValue) {
    incrementCacheMetric("inFlightReuses");
    return inFlightValue;
  }

  incrementCacheMetric("loads");
  const promise = Promise.resolve()
    .then(loader)
    .then((value) => {
      responseCache.set(key, {
        value,
        expiresAt: Date.now() + ttlMs,
      });
      incrementCacheMetric("stores");
      writePersistentCacheEntry(key, value, ttlMs);

      return value;
    })
    .finally(() => {
      inFlightResponses.delete(key);
    });

  inFlightResponses.set(key, promise);
  return promise;
}

export function clearResponseCache(predicate) {
  incrementCacheMetric("clears");

  if (typeof predicate !== "function") {
    incrementCacheMetric("clearedEntries", responseCache.size + inFlightResponses.size);
    responseCache.clear();
    inFlightResponses.clear();
    clearPersistentCacheEntries();
    return;
  }

  [...responseCache.keys()].forEach((key) => {
    if (predicate(key)) {
      responseCache.delete(key);
      incrementCacheMetric("clearedEntries");
    }
  });

  [...inFlightResponses.keys()].forEach((key) => {
    if (predicate(key)) {
      inFlightResponses.delete(key);
      incrementCacheMetric("clearedEntries");
    }
  });

  clearPersistentCacheEntries(predicate);
}

export function getResponseCacheStats() {
  return {
    entries: responseCache.size,
    inFlight: inFlightResponses.size,
    ...responseCacheMetrics,
  };
}

export {
  DEFAULT_RESPONSE_CACHE_TTL_MS,
  PERSISTENT_RESPONSE_CACHE_TTL_MS as SESSION_RESPONSE_CACHE_TTL_MS,
};
