import React, { useEffect, useMemo } from "react";
import ScmSearchableSelect from "./ScmSearchableSelect";
import useProductSelectorSearch, {
  PRODUCT_HIERARCHY_FILTER_LIMIT,
  PRODUCT_HIERARCHY_FILTER_MIN_CHARS,
  PRODUCT_SELECTOR_LIMIT,
  PRODUCT_SELECTOR_MIN_CHARS,
} from "@/hooks/useProductSelectorSearch";
import {
  filterProductSelectOption,
  productOptionLabelRenderer,
} from "@/utils/scmProduct";

function emptyHint({ loading, inputValue, hasSearched, minChars }) {
  if (loading) {
    return "Searching...";
  }

  const typed = String(inputValue || "").trim();
  if (minChars > 0 && typed.length < minChars) {
    return `Type at least ${minChars} characters to search`;
  }

  if (hasSearched) {
    return "No matches found";
  }

  if (minChars <= 0) {
    return "No products found";
  }

  return `Type at least ${minChars} characters to search`;
}

export default function ScmAsyncProductSelect({
  value = "",
  onChange,
  extraParams,
  status = "approved",
  minChars: minCharsProp,
  limit: limitProp,
  includeAllOption = false,
  allOptionLabel = "All products",
  searchController,
  formatOptionLabel = productOptionLabelRenderer,
  placeholder,
  hydrateValue = true,
  excludeValues = [],
  ...selectProps
}) {
  const localSearch = useProductSelectorSearch({
    status,
    extraParams,
    minChars: minCharsProp ?? PRODUCT_SELECTOR_MIN_CHARS,
    limit: limitProp ?? PRODUCT_SELECTOR_LIMIT,
  });
  const search = searchController || localSearch;
  const minChars = search.minChars ?? minCharsProp ?? PRODUCT_SELECTOR_MIN_CHARS;

  useEffect(() => {
    if (searchController) {
      return undefined;
    }

    if (minChars <= 0) {
      search.ensureBrowseOptions();
    }

    return undefined;
  }, [extraParams, minChars, search.ensureBrowseOptions, searchController]);

  useEffect(() => {
    if (!hydrateValue) {
      return undefined;
    }

    const ids = Array.isArray(value) ? value : [value];
    search.hydrateIds(ids);
    return undefined;
  }, [hydrateValue, search.hydrateIds, value]);

  const options = useMemo(() => {
    const excluded = new Set(
      (Array.isArray(excludeValues) ? excludeValues : [])
        .map((entry) => String(entry ?? "").trim())
        .filter(Boolean),
    );
    const selected = new Set(
      (Array.isArray(value) ? value : [value])
        .map((entry) => String(entry ?? "").trim())
        .filter(Boolean),
    );

    const next = (search.options || []).filter((option) => {
      const optionValue = String(option.value ?? "");
      if (selected.has(optionValue)) {
        return true;
      }
      return !excluded.has(optionValue);
    });

    if (!includeAllOption) {
      return next;
    }

    return [{ value: "", label: allOptionLabel }, ...next];
  }, [allOptionLabel, excludeValues, includeAllOption, search.options, value]);

  const resolvedPlaceholder = placeholder
    || (includeAllOption
      ? allOptionLabel
      : (minChars <= 0 ? "Search or select product" : "Type at least 2 characters to search"));

  const handleMenuOpen = (...args) => {
    if (typeof search.ensureBrowseOptions === "function") {
      Promise.resolve(search.ensureBrowseOptions()).catch(() => {});
    } else if (minChars <= 0 && !(search.options || []).length) {
      Promise.resolve(search.searchNow?.("")).catch(() => {});
    }
    selectProps.onMenuOpen?.(...args);
  };

  return (
    <ScmSearchableSelect
      options={options}
      value={value}
      onChange={(nextValue, option) => {
        if (option?.raw) {
          search.mergeRecords([option.raw]);
        }
        onChange?.(nextValue, option);
      }}
      onInputChange={search.handleInputChange}
      isLoading={search.loading}
      placeholder={resolvedPlaceholder}
      formatOptionLabel={formatOptionLabel}
      filterOption={(option, input) => {
        if (includeAllOption && String(option?.value ?? option?.data?.value ?? "") === "") {
          return !String(input || "").trim();
        }
        return filterProductSelectOption(option, input);
      }}
      noOptionsMessage={() => emptyHint({
        loading: search.loading,
        inputValue: search.inputValue,
        hasSearched: search.hasSearched,
        minChars,
      })}
      {...selectProps}
      onMenuOpen={handleMenuOpen}
    />
  );
}
