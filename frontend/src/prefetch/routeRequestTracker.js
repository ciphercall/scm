const listeners = new Set();
const TRACKER_BASE_URL = "http://prefetch.local";

function appendParam(params, key, value) {
  if (!Object.prototype.hasOwnProperty.call(params, key)) {
    params[key] = value;
    return;
  }

  if (Array.isArray(params[key])) {
    params[key] = [...params[key], value];
    return;
  }

  params[key] = [params[key], value];
}

function toPositiveNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function subscribeToObservedGetRequests(listener) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function notifyObservedGetRequest(payload) {
  listeners.forEach((listener) => {
    try {
      listener(payload);
    } catch (error) {
      console.error("Failed to process observed GET request", error);
    }
  });
}

export function extractObservedRequestDetails(payload = {}) {
  const response = payload?.response || null;
  const config = response?.config || payload?.config || {};
  const requestUrl = response?.config?.url || payload?.url || "";
  const parsedUrl = new URL(String(requestUrl || ""), TRACKER_BASE_URL);
  const params = {};

  parsedUrl.searchParams.forEach((value, key) => {
    appendParam(params, key, value);
  });

  if (config?.params && typeof config.params === "object") {
    Object.entries(config.params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        params[key] = value;
      }
    });
  }

  const meta = response?.data?.meta || {};

  return {
    pathname: parsedUrl.pathname,
    params,
    currentPage: toPositiveNumber(params.page ?? meta.currentPage ?? meta.current_page, 1),
    perPage: toPositiveNumber(
      params.limit ?? params.perPage ?? params.per_page ?? meta.perPage ?? meta.per_page,
      0,
    ),
    lastPage: toPositiveNumber(meta.lastPage ?? meta.last_page, 1),
    total: toPositiveNumber(meta.total, 0),
  };
}