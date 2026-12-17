import React, { useEffect, useMemo, useState } from "react";
import Select from "react-select";
import LocationService from "@/services/LocationService";
import bdDistrictsFallback from "@/data/bd-districts.json";
import {
  buildLocationPickerStyles,
  readDarkMode,
  useDarkModeObserver,
} from "./locationPickerStyles";

function mapDistrictOptions(list) {
  return (list || [])
    .map((dis) => {
      const id = dis?.id ?? dis?.value;
      const name = dis?.name ?? dis?.label;
      if (id == null || !name) {
        return null;
      }
      const bnName = dis?.bn_name || dis?.bnName || "";
      return {
        value: id,
        label: name,
        bn_name: bnName,
      };
    })
    .filter(Boolean);
}

function fallbackDistrictOptions() {
  return mapDistrictOptions(bdDistrictsFallback?.districts || []);
}

function normalizeIncludeIds(includeIds) {
  if (!Array.isArray(includeIds) || includeIds.length === 0) {
    return null;
  }
  return new Set(includeIds.map((id) => String(id)));
}

/**
 * Bangladesh district picker.
 * Prefers GET /api/v2/get-districts (DB IDs);
 * falls back to static bd-districts.json when the API fails.
 *
 * @param {number[]|string[]|null} includeIds optional allow-list of district IDs (e.g. from a zone)
 */
export default function DistrictPicker({
  value = null,
  onChange,
  isMulti = true,
  includeIds = null,
  placeholder = "Select district(s)...",
  disabled = false,
  className = "",
  menuPortalZIndex = 110000,
}) {
  const [allOptions, setAllOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(readDarkMode);

  useEffect(() => {
    let cancelled = false;

    async function loadDistricts() {
      setLoading(true);
      try {
        const disData = await new LocationService().getDistricts();
        const mapped = mapDistrictOptions(disData);
        if (!cancelled) {
          setAllOptions(mapped.length ? mapped : fallbackDistrictOptions());
        }
      } catch {
        if (!cancelled) {
          setAllOptions(fallbackDistrictOptions());
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadDistricts();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => useDarkModeObserver(setIsDarkMode), []);

  const allowedIds = useMemo(
    () => normalizeIncludeIds(includeIds),
    [includeIds],
  );

  const options = useMemo(() => {
    if (!allowedIds) {
      return allOptions;
    }
    return allOptions.filter((opt) => allowedIds.has(String(opt.value)));
  }, [allOptions, allowedIds]);

  const selectStyles = useMemo(
    () => buildLocationPickerStyles(isDarkMode, isMulti, menuPortalZIndex),
    [isDarkMode, isMulti, menuPortalZIndex],
  );

  const filterOption = (option, rawInput) => {
    const q = String(rawInput || "").trim().toLowerCase();
    if (!q) {
      return true;
    }
    const label = String(option?.label || "").toLowerCase();
    const bn = String(option?.data?.bn_name || "").toLowerCase();
    return label.includes(q) || bn.includes(q);
  };

  const resolvedValue = useMemo(() => {
    if (value == null || value === "") {
      return isMulti ? [] : null;
    }
    if (isMulti) {
      if (!Array.isArray(value)) {
        return [];
      }
      return value.map((item) => {
        if (item && typeof item === "object") {
          return item;
        }
        return (
          options.find((opt) => String(opt.value) === String(item))
          || { value: item, label: String(item) }
        );
      });
    }
    if (typeof value === "object") {
      return value;
    }
    return (
      options.find(
        (opt) =>
          String(opt.value) === String(value)
          || String(opt.label).toLowerCase() === String(value).toLowerCase(),
      )
      || allOptions.find(
        (opt) =>
          String(opt.value) === String(value)
          || String(opt.label).toLowerCase() === String(value).toLowerCase(),
      )
      || null
    );
  }, [value, options, allOptions, isMulti]);

  return (
    <Select
      className={`react-select district-picker ${className}`.trim()}
      classNamePrefix="scm-select"
      options={options}
      value={resolvedValue}
      onChange={onChange}
      isMulti={isMulti}
      isSearchable
      isClearable
      isDisabled={disabled}
      isLoading={loading}
      placeholder={placeholder}
      filterOption={filterOption}
      noOptionsMessage={() =>
        allowedIds
          ? "No districts in this zone"
          : "No districts found"
      }
      menuPortalTarget={
        typeof document !== "undefined" ? document.body : undefined
      }
      menuPosition="fixed"
      styles={selectStyles}
    />
  );
}
