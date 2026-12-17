import dayjs from "dayjs";

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Return true for calendar-only strings such as "2026-09-30".
 */
export function isDateOnly(value) {
  return typeof value === "string" && DATE_ONLY_REGEX.test(value.trim());
}

/**
 * Format a date-only value as a display string, preserving the calendar date
 * and never converting through the user's local time zone.
 *
 * @param {any} value
 * @param {string} pattern - dayjs format pattern, defaults to "DD MMM YYYY"
 * @returns {string}
 */
export function toDateOnly(value, pattern = "DD MMM YYYY") {
  if (value === null || value === undefined || value === "" || value === "-") {
    return "-";
  }

  if (isDateOnly(value)) {
    return dayjs(value, "YYYY-MM-DD").format(pattern);
  }

  // Fallback for timestamps / ISO strings that represent real instants.
  return dayjs(value).format(pattern);
}

/**
 * Format a date-only value for date picker / input use (YYYY-MM-DD).
 */
export function toDateInputValue(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  if (isDateOnly(value)) {
    return value;
  }

  if (typeof value === "string" && value.includes("T")) {
    // Backend may send an ISO timestamp for some date columns; take the
    // calendar date from the string literally.
    return value.slice(0, 10);
  }

  return String(value).slice(0, 10);
}

/**
 * Build a native Date object for date-only values using the local calendar
 * date (year, month, day) without time-zone conversion.
 *
 * @param {any} value
 * @returns {Date|null}
 */
export function toLocalDate(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const text = toDateInputValue(value);
  if (!text) return null;

  const [year, month, day] = text.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Safe string-to-string normaliser for date-only values.
 */
export function asDateString(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  if (typeof value === "string" && value.includes("T")) {
    return value.slice(0, 10);
  }

  return String(value).slice(0, 10);
}

/**
 * Compare two date-only values (-1 / 0 / 1).
 */
export function compareDateOnly(a, b) {
  const sa = asDateString(a);
  const sb = asDateString(b);

  if (sa === sb) return 0;
  return sa < sb ? -1 : 1;
}

/**
 * True when a is before b (both treated as calendar dates).
 */
export function isBeforeDateOnly(a, b) {
  return compareDateOnly(a, b) < 0;
}

/**
 * True when a is after b (both treated as calendar dates).
 */
export function isAfterDateOnly(a, b) {
  return compareDateOnly(a, b) > 0;
}

/**
 * Today's calendar date as "YYYY-MM-DD" in the browser's local time zone.
 */
export function todayDate() {
  return dayjs().format("YYYY-MM-DD");
}

/**
 * A date N days from today as "YYYY-MM-DD" in the browser's local time zone.
 */
export function todayAddDays(days) {
  return dayjs().add(days, "day").format("YYYY-MM-DD");
}

/**
 * Add N days to a date-only value and return "YYYY-MM-DD".
 */
export function addDaysToDateOnly(value, days) {
  const text = asDateString(value);
  if (!text) return "";
  const [year, month, day] = text.split("-").map(Number);
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + Number(days));
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Add N months to a date-only value and return "YYYY-MM-DD".
 */
export function addMonthsToDateOnly(value, months) {
  const text = asDateString(value);
  if (!text) return "";
  const [year, month, day] = text.split("-").map(Number);
  const d = new Date(year, month - 1, day);
  d.setMonth(d.getMonth() + Number(months));
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Whole calendar days between two date-only values (b - a).
 */
export function daysBetweenDateOnly(a, b) {
  const da = toLocalDate(a);
  const db = toLocalDate(b);
  if (!da || !db) return null;
  return Math.round((db - da) / (1000 * 60 * 60 * 24));
}

/**
 * Format a real timestamp with the user's locale.
 *
 * Kept separate from toDateOnly so date-only and datetime handling do not mix.
 */
export function toDateTime(value, pattern = "DD MMM YYYY hh:mm A") {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  return dayjs(value).format(pattern);
}
