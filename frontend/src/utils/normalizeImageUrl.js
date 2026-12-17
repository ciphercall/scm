/**
 * Normalize an image URL so react-pdf can fetch it without mixed-content
 * or relative-URL issues:
 *  - upgrades http:// to https:// when the page is served over HTTPS
 *  - resolves relative URLs against the page origin
 *  - leaves data: and absolute https: URLs untouched
 */
export function normalizeImageUrl(url) {
  if (url == null) return url;
  let u = String(url).trim();
  if (!u) return u;

  if (u.startsWith("data:") || u.startsWith("blob:")) return u;

  if (u.startsWith("//")) {
    if (typeof window !== "undefined") {
      u = window.location.protocol + u;
    } else {
      u = "https:" + u;
    }
  }

  if (/^https?:\/\//i.test(u)) {
    if (
      typeof window !== "undefined" &&
      window.location.protocol === "https:" &&
      /^http:\/\//i.test(u)
    ) {
      u = u.replace(/^http:\/\//i, "https://");
    }
    return u;
  }

  // Relative URL -> absolute against page origin (or API origin if provided).
  if (typeof window !== "undefined") {
    try {
      return new URL(u, window.location.origin).href;
    } catch {
      return u;
    }
  }
  return u;
}


export function resolveSignatureUrl(value, apiBaseUrl) {
  if (!value) return null;

  const raw = String(value).trim();

  if (!raw) return null;

  if (raw.startsWith("data:image/")) {
    return raw;
  }

  if (!apiBaseUrl) return null;

  try {
    const base = new URL(apiBaseUrl, globalThis.location.origin);

    const url = new URL(raw, base.origin);

    const allowedPath =
      url.pathname.startsWith("/api/v2/signature-image/") ||
      url.pathname.startsWith("/images/signature/");

    if (!allowedPath) return null;

    return new URL(url.pathname + url.search, base.origin).href;
  } catch (error) {
    console.error("Signature URL error:", error);
    return null;
  }
}

/**
 * Deep-normalize image URL fields on a printable row (and nested company).
 */
export function normalizeRowImages(row) {
  if (!row || typeof row !== "object" || Array.isArray(row)) return row;
  const next = { ...row };
  if (next.image != null) next.image = normalizeImageUrl(next.image);
  if (next.company && typeof next.company === "object") {
    next.company = { ...next.company };
    if (next.company.image != null) next.company.image = normalizeImageUrl(next.company.image);
  }
  if (next.logoSrc != null) next.logoSrc = normalizeImageUrl(next.logoSrc);
  if (Array.isArray(next.rows)) {
    next.rows = next.rows.map(normalizeRowImages);
  }
  return next;
}