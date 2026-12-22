/**
 * Pure PCNS helpers — no React, no axios, no `@/` aliases, so they can be
 * unit-tested directly with `node --test`.
 */

export const PCNS_BASE_PATH = "/api/v2/pcns";

/** Record ids travel in URLs and hub links: digits/word chars only, ≤64 chars. */
export function validRecordId(value) {
  const id = String(value ?? "");
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? id : null;
}

export const validNotificationId = validRecordId;

/**
 * Hub inbox rows carry bilingual `{en, bn}` title/body objects; older/plain
 * rows fall back to the same text in both locales. Route + record ids are
 * validated here so a malformed row can never build a bad deep link.
 */
export function normalizeInboxItem(row = {}) {
  const localized = (value) => {
    if (value && typeof value === "object") {
      return { en: String(value.en ?? ""), bn: String(value.bn ?? value.en ?? "") };
    }
    const text = String(value ?? "");
    return { en: text, bn: text };
  };

  return {
    id: String(row.id ?? ""),
    event: row.event_key ?? row.event ?? null,
    title: localized(row.title),
    body: localized(row.body ?? row.message),
    priority: row.priority ?? "normal",
    unread: row.unread ?? !row.read_at,
    createdAt: row.created_at ?? null,
    readAt: row.read_at ?? null,
    routeKey: typeof row.route_key === "string" ? row.route_key : null,
    recordId: validRecordId(row.record_id),
  };
}

/** Pick the current UI language from a `{en, bn}` value, English as fallback. */
export function localizedText(value, language = "en") {
  if (!value) return "";
  if (typeof value === "string") return value;
  const lang = String(language || "en").startsWith("bn") ? "bn" : "en";
  return String(value[lang] ?? value.en ?? "");
}

/** Only same-origin absolute paths are navigable deep links. */
export function safeDeepLink(path) {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//")
    ? path
    : null;
}

/**
 * Strip the instance app prefix (`scm.`, `scm_demo.`) from an event key so the
 * icon map can be keyed on the app-independent suffix.
 */
export function eventSuffix(eventKey) {
  const key = String(eventKey ?? "");
  const index = key.indexOf(".");
  return index === -1 ? key : key.slice(index + 1);
}

export const inboxItem = normalizeInboxItem;
