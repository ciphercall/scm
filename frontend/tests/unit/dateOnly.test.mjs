import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat.js";
import dateOnlyParse from "../../src/utils/dateOnlyPlugin.js";
import {
  asDateString,
  compareDateOnly,
  isDateOnly,
  toDateInputValue,
  toDateOnly,
  toLocalDate,
} from "../../src/utils/dateOnly.js";

dayjs.extend(customParseFormat);
dayjs.extend(dateOnlyParse);

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected "${expected}", got "${actual}"`);
  }
}

console.log("Testing dateOnly utilities...");

assertEqual(isDateOnly("2026-09-30"), true, "isDateOnly Y-m-d");
assertEqual(isDateOnly("2026-09-30T00:00:00Z"), false, "isDateOnly ISO");
assertEqual(isDateOnly(null), false, "isDateOnly null");

assertEqual(toDateOnly("2026-09-30"), "30 Sep 2026", "toDateOnly default pattern");
assertEqual(toDateOnly("2026-09-30", "YYYY-MM-DD"), "2026-09-30", "toDateOnly Y-m-d pattern");

// Must not shift to 29 Sep even in a negative-offset host time zone.
const negativeOffset = toLocalDate("2026-09-30");
assertEqual(negativeOffset.getFullYear(), 2026, "localDate year");
assertEqual(negativeOffset.getMonth() + 1, 9, "localDate month");
assertEqual(negativeOffset.getDate(), 30, "localDate day");

assertEqual(toDateInputValue("2026-09-30"), "2026-09-30", "toDateInputValue");
assertEqual(toDateInputValue("2026-09-30T00:00:00+06:00"), "2026-09-30", "toDateInputValue from ISO");

assertEqual(asDateString("2026-09-30"), "2026-09-30", "asDateString");
assertEqual(asDateString("2026-09-30T18:00:00+06:00"), "2026-09-30", "asDateString from ISO");

assertEqual(compareDateOnly("2026-09-30", "2026-09-30"), 0, "compareDateOnly equal");
assertEqual(compareDateOnly("2026-09-29", "2026-09-30"), -1, "compareDateOnly less");
assertEqual(compareDateOnly("2026-10-01", "2026-09-30"), 1, "compareDateOnly greater");

// dayjs bare parse with the plugin must be local, not UTC.
const parsed = dayjs("2026-09-30");
assertEqual(parsed.format("YYYY-MM-DD"), "2026-09-30", "dayjs plugin preserves Y-m-d");

console.log("All dateOnly tests passed.");
