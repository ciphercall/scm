import React, { useEffect, useMemo, useState } from "react";
import Select from "react-select";
import LocationService from "@/services/LocationService";
import countryFallback from "@/data/country.json";
import {
  buildLocationPickerStyles,
  readDarkMode,
  useDarkModeObserver,
} from "./locationPickerStyles";

function mapCountryOptions(list) {
  return (list || [])
    .map((country) => {
      const code = country?.code ?? country?.value;
      const name = country?.name ?? country?.label;
      if (!code || !name) {
        return null;
      }
      return {
        value: String(code).toUpperCase(),
        label: name,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.value === "BD") return -1;
      if (b.value === "BD") return 1;
      return a.label.localeCompare(b.label);
    });
}

function fallbackCountryOptions() {
  return mapCountryOptions(countryFallback?.countries || []);
}

/**
 * Country picker (ISO code as value).
 * Prefers GET /api/v2/get-countries; falls back to static country.json.
 */
export default function CountryPicker({
  value = null,
  onChange,
  placeholder = "Select country...",
  disabled = false,
  className = "",
  isClearable = false,
  menuPortalZIndex = 110000,
}) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(readDarkMode);

  useEffect(() => {
    let cancelled = false;

    async function loadCountries() {
      setLoading(true);
      try {
        const data = await new LocationService().getAllCountries();
        const mapped = mapCountryOptions(data);
        if (!cancelled) {
          setOptions(mapped.length ? mapped : fallbackCountryOptions());
        }
      } catch {
        if (!cancelled) {
          setOptions(fallbackCountryOptions());
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadCountries();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => useDarkModeObserver(setIsDarkMode), []);

  const selectStyles = useMemo(
    () => buildLocationPickerStyles(isDarkMode, false, menuPortalZIndex),
    [isDarkMode, menuPortalZIndex],
  );

  const resolvedValue =
    value && typeof value === "object"
      ? value
      : options.find(
          (opt) => String(opt.value).toUpperCase() === String(value || "").toUpperCase(),
        ) || null;

  return (
    <Select
      className={`react-select country-picker ${className}`.trim()}
      classNamePrefix="scm-select"
      options={options}
      value={resolvedValue}
      onChange={(option) => onChange?.(option || null)}
      isMulti={false}
      isSearchable
      isClearable={isClearable}
      isDisabled={disabled}
      isLoading={loading}
      placeholder={placeholder}
      noOptionsMessage={() => "No countries found"}
      menuPortalTarget={
        typeof document !== "undefined" ? document.body : undefined
      }
      menuPosition="fixed"
      styles={selectStyles}
    />
  );
}
