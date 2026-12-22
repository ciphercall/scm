import axios from "axios";
import { resolveApiBaseUrl } from "./ServiceBase";
import {
  PCNS_BASE_PATH,
  inboxItem,
  normalizeInboxItem,
  validNotificationId,
  validRecordId,
} from "@/pcns/normalize";

/**
 * PCNS client. Every call goes to this application's own backend
 * (`/api/v2/pcns/*`), which proxies to the isolated PCNS Hub with a
 * short-lived user token — the browser never sees the hub service secret.
 *
 * A dedicated axios instance is used (instead of the shared ServiceBase one)
 * so GET responses are never served from the shared response cache: the inbox
 * is polled and must always be fresh.
 */
function createClient() {
  const client = axios.create({
    headers: {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
  });

  client.interceptors.request.use((config) => {
    const next = { ...config, headers: { ...(config.headers || {}) } };
    const token = localStorage.getItem("token");
    if (token) {
      next.headers.Authorization = `Bearer ${token}`;
    } else {
      delete next.headers.Authorization;
    }
    return next;
  });

  return client;
}

export default class NotificationService {
  constructor() {
    this.baseURL = resolveApiBaseUrl();
    this.axios = createClient();
  }

  async request(path, method = "get", params = {}) {
    const url = `${this.baseURL}${PCNS_BASE_PATH}/${path}`;
    const response = await this.axios({
      url,
      method,
      [method === "get" ? "params" : "data"]: params,
      timeout: 12000,
    });
    return response.data;
  }

  getContext() {
    return this.request("context");
  }

  getInbox({ company, priority, unread, cursor, limit = 20 } = {}) {
    const params = {
      limit: Number.isInteger(Number(limit))
        ? Math.max(1, Math.min(Number(limit), 100))
        : 20,
    };
    if (company) params.company = company;
    if (priority) params.priority = priority;
    if (unread) params.unread = 1;
    if (cursor) params.cursor = cursor;
    return this.request("inbox", "get", params);
  }

  getUnreadCount() {
    return this.request("inbox/unread-count");
  }

  markAsRead(id) {
    const clean = validNotificationId(id);
    if (!clean) throw new TypeError("Invalid notification ID");
    return this.request(`inbox/${clean}/read`, "patch");
  }

  markAllAsRead({ company, priority, unread } = {}) {
    const params = {};
    if (company) params.company = company;
    if (priority) params.priority = priority;
    if (unread) params.unread = 1;
    return this.request("inbox/read-all", "post", params);
  }

  resolveLink(route_key, record_id) {
    const clean = validRecordId(record_id);
    if (!clean || !route_key) throw new TypeError("Invalid notification link");
    return this.request("inbox/resolve", "get", {
      route_key,
      record_id: clean,
    });
  }

  getSocketToken() {
    return this.request("socket-token");
  }

  authorizeSocket(socket_id, token) {
    return this.request("socket-authorize", "post", { socket_id, token });
  }

  getRules() {
    return this.request("rules");
  }

  saveRule(payload, id = null) {
    return this.request(id ? `rules/${id}` : "rules", id ? "patch" : "post", payload);
  }

  previewRule(id, record_id) {
    return this.request(`rules/${id}/preview`, "post", { record_id });
  }
}

export const pcns = new NotificationService();
export const live = import.meta.env.VITE_PCNS_ENABLED === "true";
export { inboxItem, normalizeInboxItem, validNotificationId, validRecordId };
