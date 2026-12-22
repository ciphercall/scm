import axios from "axios";
import {
  buildResponseCacheKey,
  clearResponseCache,
  DEFAULT_RESPONSE_CACHE_TTL_MS,
  getCachedResponse,
  getResponseCacheStats,
  loadCachedResponse,
} from "@/prefetch/responseCache";
import { notifyObservedGetRequest } from "@/prefetch/routeRequestTracker";

// const local = "https://scm.ciphercall.dev";
const local = "http://127.0.0.1:8000";
const remote = "https://scm.ciphercall.dev";
// const remote = "https://sales.ciphercall.dev"

const transportRemote = "https://transport.ciphercall.dev";
const salesRemote = "https://sales.ciphercall.dev";

const MUTATION_LIKE_GET_PATH_SEGMENTS =
  /(^|\/)(clear|sync|export|download|print)(\/|$)/i;
export function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL;
  if (
    configured !== undefined &&
    configured !== null &&
    String(configured).trim() !== ""
  ) {
    return String(configured).trim().replace(/\/$/, "");
  }
  if (import.meta.env.PROD) {
    return "";
  }
  return local;
}
class ServiceBase {
  constructor() {
    this.baseURL = resolveApiBaseUrl();
    this.remoteURL = remote;
    this.transportURL = transportRemote;
    this.salesURL = salesRemote;

    this.transportAxios = axios.create();
    this.salesAxios = axios.create();
    this.axios = axios.create({
      headers: {
        Accept: "application/json",
        "X-Requested-With": "XMLHttpRequest",
      },
    });

    this.axios.interceptors.request.use((config) => {
      const nextConfig = { ...config };
      const token = localStorage.getItem("token");
      nextConfig.headers = nextConfig.headers || {};

      if (!nextConfig.headers.Accept) {
        nextConfig.headers.Accept = "application/json";
      }
      if (!nextConfig.headers["X-Requested-With"]) {
        nextConfig.headers["X-Requested-With"] = "XMLHttpRequest";
      }

      if (token) {
        nextConfig.headers.Authorization = `Bearer ${token}`;
      } else {
        delete nextConfig.headers.Authorization;
      }

      return nextConfig;
    });

    this.rawGet = this.axios.get.bind(this.axios);
    this.rawPost = this.axios.post.bind(this.axios);
    this.rawPut = this.axios.put.bind(this.axios);
    this.rawPatch = this.axios.patch.bind(this.axios);
    this.rawDelete = this.axios.delete.bind(this.axios);

    this.axios.get = (url, config = {}) => this.cachedGet(url, config);
    this.axios.post = (...args) => this.runMutation(this.rawPost, args);
    this.axios.put = (...args) => this.runMutation(this.rawPut, args);
    this.axios.patch = (...args) => this.runMutation(this.rawPatch, args);
    this.axios.delete = (...args) => this.runMutation(this.rawDelete, args);
  }

  shouldBypassGetCache(url, config = {}) {
    if (config?.prefetchCacheBypass) {
      return true;
    }

    if (config?.responseType && config.responseType !== "json") {
      return true;
    }

    return MUTATION_LIKE_GET_PATH_SEGMENTS.test(String(url || ""));
  }

  getCacheTtlMs(config = {}) {
    const ttlMs = Number(config?.prefetchCacheTtlMs);

    if (Number.isFinite(ttlMs) && ttlMs > 0) {
      return ttlMs;
    }

    return DEFAULT_RESPONSE_CACHE_TTL_MS;
  }

  cachedGet(url, config = {}) {
    if (this.shouldBypassGetCache(url, config)) {
      return this.rawGet(url, config);
    }

    const cacheKey = buildResponseCacheKey({
      method: "get",
      url,
      config,
    });

    return loadCachedResponse(
      cacheKey,
      () =>
        this.rawGet(url, config).then((response) => {
          notifyObservedGetRequest({
            url,
            config,
            response,
            cacheKey,
          });

          return response;
        }),
      {
        ttlMs: this.getCacheTtlMs(config),
      },
    );
  }

  peekCachedGet(url, config = {}) {
    const cacheKey = buildResponseCacheKey({
      method: "get",
      url,
      config,
    });

    return getCachedResponse(cacheKey);
  }

  async runMutation(request, args) {
    const response = await request(...args);
    clearResponseCache();
    return response;
  }

  clearSharedCache(predicate) {
    clearResponseCache(predicate);
  }

  static clearSharedCache(predicate) {
    clearResponseCache(predicate);
  }

  static buildSharedCacheKey(input) {
    return buildResponseCacheKey(input);
  }

  static getSharedCacheStats() {
    return getResponseCacheStats();
  }

  get multipartConfig() {
    // Do not set Content-Type manually — the browser must add the multipart boundary.
    return {
      timeout: 120000,
    };
  }

  getErrorMessage(error, fallback = "Request failed") {
    const code = error?.code;
    const status = error?.response?.status;
    const noResponse = !error?.response;
    const responseData = error?.response?.data;
    const rawMessage = String(error?.message || "");
    const bodyPreview =
      typeof responseData === "string"
        ? responseData
        : typeof responseData?.message === "string"
          ? responseData.message
          : "";

    if (
      code === "ECONNABORTED" ||
      code === "ERR_NETWORK" ||
      code === "ERR_CONNECTION_TIMED_OUT" ||
      (noResponse && error?.message && /network|timeout/i.test(error.message))
    ) {
      return "Upload timed out or network failed. Try a smaller image or check connection.";
    }

    if (status === 413) {
      return "Image is too large for the server. Try a smaller image.";
    }

    if (
      /DOCTYPE/i.test(rawMessage) ||
      /Unexpected token\s*'<'/i.test(rawMessage) ||
      /<!DOCTYPE/i.test(bodyPreview) ||
      (typeof responseData === "string" && /^\s*</.test(responseData))
    ) {
      return "API returned HTML instead of JSON. Check VITE_API_BASE_URL / API tunnel (do not call relative /api on the Vercel SPA host).";
    }

    return (
      responseData?.message || responseData?.error || error?.message || fallback
    );
  }

  buildQuery(params = {}) {
    const query = new URLSearchParams();

    Object.entries(params)
      .filter(
        ([, value]) => value !== undefined && value !== null && value !== "",
      )
      .sort(([leftKey], [rightKey]) => leftKey.localeCompare(rightKey))
      .forEach(([key, value]) => {
        if (Array.isArray(value)) {
          value.forEach((entry) => {
            if (entry !== undefined && entry !== null && entry !== "") {
              query.append(key, entry);
            }
          });
          return;
        }

        query.append(key, value);
      });

    const queryString = query.toString();
    return queryString ? `?${queryString}` : "";
  }

  unwrapData(response) {
    const payload = response?.data;

    if (Array.isArray(payload)) {
      return payload;
    }

    if (payload && Object.prototype.hasOwnProperty.call(payload, "data")) {
      return payload.data;
    }

    return payload ?? null;
  }

  unwrapCollection(response) {
    return this.normalizeList(this.unwrapData(response));
  }

  normalizeList(payload) {
    if (Array.isArray(payload)) {
      return payload;
    }

    if (Array.isArray(payload?.data)) {
      return payload.data;
    }

    if (Array.isArray(payload?.items)) {
      return payload.items;
    }

    return [];
  }

  toOptions(list = [], config = {}) {
    const {
      valueKey = "id",
      labelKey = "name",
      fallbackLabelKeys = [],
    } = config;

    return this.normalizeList(list).map((item) => {
      const fallbackLabel = fallbackLabelKeys.find((key) => item?.[key]);

      return {
        value: item?.[valueKey],
        label:
          item?.[labelKey] ||
          (fallbackLabel ? item?.[fallbackLabel] : item?.[valueKey]),
        raw: item,
      };
    });
  }

  /**
   * Extract pagination meta from a paginated API response.
   * Returns { current_page, last_page, per_page, total } or null.
   */
  unwrapMeta(response) {
    return response?.data?.meta ?? null;
  }

  /**
   * Return both data array and pagination meta from a paginated response.
   */
  unwrapPaginated(response) {
    return {
      data: this.unwrapCollection(response),
      meta: this.unwrapMeta(response),
    };
  }

  normalizePaginationMeta(meta = {}, fallback = {}) {
    const source = meta || {};

    const toNumber = (value, defaultValue) => {
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : defaultValue;
    };

    const currentPage = toNumber(
      source.currentPage ??
        source.current_page ??
        fallback.currentPage ??
        fallback.current_page,
      1,
    );
    const lastPage = toNumber(
      source.lastPage ??
        source.last_page ??
        fallback.lastPage ??
        fallback.last_page,
      currentPage,
    );
    const perPage = toNumber(
      source.perPage ??
        source.per_page ??
        fallback.perPage ??
        fallback.per_page,
      0,
    );
    const total = toNumber(source.total ?? fallback.total, 0);

    return {
      currentPage,
      lastPage,
      perPage,
      total,
      current_page: currentPage,
      last_page: lastPage,
      per_page: perPage,
    };
  }
}

export default ServiceBase;
