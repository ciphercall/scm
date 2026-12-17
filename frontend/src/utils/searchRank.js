import { createFilter } from "react-select";

export const toSearchString = (v) =>
  typeof v === "string" || typeof v === "number"
    ? String(v).trim().toLowerCase()
    : "";

/**
 * Relevance order while typing (lower = first):
 * 0 name equals the term · 1 name starts with it · 2 product no. contains it
 * 3 name contains it · 4 everything else
 * Ties: shorter name first, then natural A-Z (3, 18, 36, 100).
 */
export function rankOptionsBySearch(options, term) {
  const needle = toSearchString(term);
  if (!needle || options.length < 2) return options;
  if (options.some((o) => Array.isArray(o?.options))) return options; // grouped
  if (options.some((o) => o?.raw)) return options;

  return options
    .map((option, index) => {
      const name = toSearchString(option?.productName ?? option?.label);
      const code = toSearchString(
        option?.productIdLabel ?? option?.raw?.productId ?? option?.code,
      );

      let rank = 4;
      if (name === needle) rank = 0;
      else if (name.startsWith(needle)) rank = 1;
      else if (code && code.includes(needle)) rank = 2;
      else if (name.includes(needle)) rank = 3;

      return { option, index, name, rank };
    })
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.name.length - b.name.length ||
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: "base",
        }) ||
        a.index - b.index,
    )
    .map((e) => e.option);
}

const defaultFilter = createFilter({});

/**
 * Product options (they carry productName / productIdLabel) are matched on
 * name + product no. only, never on the internal DB id in `value`.
 * Every other option keeps react-select's default behaviour.
 */
export function productAwareFilterOption(option, rawInput) {
  const needle = toSearchString(rawInput);
  if (!needle) return true;

  const d = option?.data || {};
  if (d.productName !== undefined || d.productIdLabel !== undefined) {
    const text =
      `${d.productName ?? ""} ${d.productIdLabel ?? ""} ${d.label ?? ""}`.toLowerCase();
    return text.includes(needle);
  }

  return defaultFilter(option, rawInput);
}
