import React, { useEffect, useMemo, useState } from "react";
import Select from "react-select";
import LocationService from "@/services/LocationService";
import bdUpazilasFallback from "@/data/bd-upazilas.json";
import {
  buildLocationPickerStyles,
  readDarkMode,
  useDarkModeObserver,
} from "./locationPickerStyles";

function mapUpazilaOptions(list) {
  return (list || [])
    .map((item) => {
      const id = item?.id ?? item?.value;
      const name = item?.name ?? item?.label;
      if (id == null || !name) {
        return null;
      }
      return {
        value: id,
        label: name,
        bn_name: item?.bn_name || item?.bnName || "",
        district_id: item?.district_id ?? item?.districtId ?? null,
      };
    })
    .filter(Boolean);
}

function fallbackUpazilaOptions(districtId) {
  const all = mapUpazilaOptions(bdUpazilasFallback?.upazilas || []);
  if (!districtId) {
    return all;
  }
  return all.filter(
    (opt) => String(opt.district_id) === String(districtId),
  );
}

/**
 * City picker backed by Bangladesh upazilas.
 * Prefers GET /api/v2/get-upazilas/{districtId} (or all upazilas);
 * falls back to static bd-upazilas.json.
 */
export default function CityPicker({
  value = null,
  onChange,
  districtId = null,
  placeholder = "Select city...",
  disabled = false,
  className = "",
  menuPortalZIndex = 110000,
}) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(readDarkMode);

  useEffect(() => {
    let cancelled = false;

    async function loadCities() {
      setLoading(true);
      try {
        const svc = new LocationService();
        const data = districtId
          ? await svc.getAllUpazilas(districtId)
          : await svc.getUpazilas();
        const mapped = mapUpazilaOptions(data);
        if (!cancelled) {
          setOptions(
            mapped.length ? mapped : fallbackUpazilaOptions(districtId),
          );
        }
      } catch {
        if (!cancelled) {
          setOptions(fallbackUpazilaOptions(districtId));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadCities();
    return () => {
      cancelled = true;
    };
  }, [districtId]);

  useEffect(() => useDarkModeObserver(setIsDarkMode), []);

  const selectStyles = useMemo(
    () => buildLocationPickerStyles(isDarkMode, false, menuPortalZIndex),
    [isDarkMode, menuPortalZIndex],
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

  const resolvedValue =
    value && typeof value === "object"
      ? value
      : options.find(
          (opt) =>
            String(opt.value) === String(value)
            || String(opt.label).toLowerCase() === String(value || "").toLowerCase(),
        ) || null;

  return (
    <Select
      className={`react-select city-picker ${className}`.trim()}
      classNamePrefix="scm-select"
      options={options}
      value={resolvedValue}
      onChange={(option) => onChange?.(option || null)}
      isMulti={false}
      isSearchable
      isClearable
      isDisabled={disabled}
      isLoading={loading}
      placeholder={placeholder}
      filterOption={filterOption}
      noOptionsMessage={() =>
        districtId ? "No cities found for this district" : "No cities found"
      }
      menuPortalTarget={
        typeof document !== "undefined" ? document.body : undefined
      }
      menuPosition="fixed"
      styles={selectStyles}
    />
  );
}
