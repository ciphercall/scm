import React, { useEffect, useMemo, useRef, useState } from "react";
import Select from "react-select";
import {
  rankOptionsBySearch,
  productAwareFilterOption,
} from "@/utils/searchRank";

function readDarkMode() {
  if (typeof document === "undefined") {
    return false;
  }

  return (
    document.documentElement.classList.contains("dark") ||
    document.body.classList.contains("dark") ||
    window.localStorage.getItem("darkMode") === "true"
  );
}

function buildSelectPalette(isDarkMode) {
  if (isDarkMode) {
    return {
      background: "#0f172a",
      backgroundDisabled: "#111827",
      border: "#334155",
      borderHover: "#10b981",
      borderFocus: "#10b981",
      focusRing: "rgba(16, 185, 129, 0.22)",
      text: "#e2e8f0",
      textMuted: "#94a3b8",
      textFaint: "#64748b",
      menuBackground: "#0f172a",
      menuBorder: "#334155",
      optionHover: "rgba(148, 163, 184, 0.16)",
      optionSelected: "rgba(16, 185, 129, 0.2)",
      optionTextSelected: "#d1fae5",
      shadow: "0 18px 38px -22px rgba(2, 6, 23, 0.82)",
    };
  }

  return {
    background: "#ffffff",
    backgroundDisabled: "#f8fafc",
    border: "#d1d5db",
    borderHover: "#22c55e",
    borderFocus: "#22c55e",
    focusRing: "rgba(34, 197, 94, 0.18)",
    text: "#0f172a",
    textMuted: "#64748b",
    textFaint: "#94a3b8",
    menuBackground: "#ffffff",
    menuBorder: "#e2e8f0",
    optionHover: "rgba(15, 23, 42, 0.06)",
    optionSelected: "rgba(16, 185, 129, 0.14)",
    optionTextSelected: "#065f46",
    shadow: "0 18px 38px -22px rgba(15, 23, 42, 0.25)",
  };
}

function buildSearchableSelectStyles(
  isDarkMode,
  menuPortalZIndex,
  isMulti = false,
) {
  const palette = buildSelectPalette(isDarkMode);

  return {
    container: (base) => ({
      ...base,
      width: "100%",
    }),
    control: (base, state) => ({
      ...base,
      minHeight: 30,
      height: isMulti ? "auto" : 30,
      borderRadius: 6,
      borderColor: state.isFocused ? palette.borderFocus : palette.border,
      backgroundColor: state.isDisabled
        ? palette.backgroundDisabled
        : palette.background,
      boxShadow: state.isFocused ? `0 0 0 3px ${palette.focusRing}` : "none",
      transition:
        "border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease",
      cursor: state.isDisabled ? "not-allowed" : "text",
      ":hover": {
        borderColor: state.isFocused
          ? palette.borderFocus
          : palette.borderHover,
      },
    }),
    valueContainer: (base) => ({
      ...base,
      minHeight: 28,
      height: isMulti ? "auto" : 28,
      padding: isMulti ? "2px 8px" : "0 8px",
      flexWrap: isMulti ? "wrap" : base.flexWrap,
    }),
    indicatorsContainer: (base) => ({
      ...base,
      minHeight: 28,
      height: isMulti ? "auto" : 28,
    }),
    indicatorSeparator: () => ({
      display: "none",
    }),
    dropdownIndicator: (base, state) => ({
      ...base,
      color: state.isDisabled ? palette.textFaint : palette.textMuted,
      padding: 6,
      ":hover": {
        color: palette.text,
      },
    }),
    clearIndicator: (base) => ({
      ...base,
      color: palette.textMuted,
      padding: 6,
      ":hover": {
        color: palette.text,
      },
    }),
    input: (base) => ({
      ...base,
      color: palette.text,
      margin: 0,
      padding: 0,
      minWidth: 0,
      maxWidth: "100%",
      flex: "1 1 0%",
    }),
    placeholder: (base) => ({
      ...base,
      color: palette.textMuted,
      fontSize: 12,
      margin: 0,
    }),
    singleValue: (base) => ({
      ...base,
      color: palette.text,
      fontSize: 12,
      margin: 0,
    }),
    menu: (base) => ({
      ...base,
      marginTop: 6,
      overflow: "hidden",
      borderRadius: 12,
      border: `1px solid ${palette.menuBorder}`,
      backgroundColor: palette.menuBackground,
      boxShadow: palette.shadow,
    }),
    menuList: (base) => ({
      ...base,
      padding: 6,
    }),
    option: (base, state) => ({
      ...base,
      borderRadius: 8,
      backgroundColor: state.isSelected
        ? palette.optionSelected
        : state.isFocused
          ? palette.optionHover
          : "transparent",
      color: state.isSelected ? palette.optionTextSelected : palette.text,
      cursor: "pointer",
      fontSize: 12,
      fontWeight: 500,
      marginBottom: 2,
      padding: "8px 10px",
      ":active": {
        backgroundColor: palette.optionSelected,
      },
    }),
    noOptionsMessage: (base) => ({
      ...base,
      color: palette.textMuted,
      fontSize: 12,
      padding: "8px 10px",
    }),
    loadingMessage: (base) => ({
      ...base,
      color: palette.textMuted,
      fontSize: 12,
      padding: "8px 10px",
    }),
    multiValue: (base) => ({
      ...base,
      backgroundColor: palette.optionSelected,
      borderRadius: 4,
      margin: "2px 4px 2px 0",
    }),
    multiValueLabel: (base) => ({
      ...base,
      color: palette.optionTextSelected,
      fontSize: 11,
      padding: "1px 4px",
    }),
    multiValueRemove: (base) => ({
      ...base,
      color: palette.textMuted,
      ":hover": {
        backgroundColor: "transparent",
        color: palette.text,
      },
    }),
    menuPortal: (base) => ({
      ...base,
      zIndex: menuPortalZIndex,
    }),
  };
}

function isPlainString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function defaultGetOptionLabel(option) {
  if (isPlainString(option?.searchLabel)) {
    return option.searchLabel;
  }

  if (isPlainString(option?.name)) {
    return option.name;
  }

  if (isPlainString(option?.label)) {
    return option.label;
  }

  return String(option?.value ?? "");
}

function defaultGetOptionValue(option) {
  return String(option?.value ?? "");
}

function defaultFormatOptionLabel(option) {
  return option?.label;
}

export default function ScmSearchableSelect({
  inputId,
  options = [],
  value = "",
  onChange,
  placeholder = "Select...",
  isClearable = true,
  isDisabled = false,
  isMulti = false,
  className = "",
  noOptionsMessage,
  menuPortalTarget,
  menuPosition = "fixed",
  menuPortalZIndex = 110000,
  formatOptionLabel,
  filterOption,
  rankSearch = true, // rankSearch={false} to opt a dropdown out
  inputValue: externalInputValue,
  onInputChange: externalOnInputChange,
  ...props
}) {
  const [isDarkMode, setIsDarkMode] = useState(readDarkMode);

  useEffect(() => {
    if (typeof document === "undefined") {
      return undefined;
    }

    const root = document.documentElement;
    const body = document.body;
    const syncMode = () =>
      setIsDarkMode(
        root.classList.contains("dark") ||
          body.classList.contains("dark") ||
          window.localStorage.getItem("darkMode") === "true",
      );
    syncMode();

    const observer = new MutationObserver(syncMode);
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    observer.observe(body, { attributes: true, attributeFilter: ["class"] });

    return () => observer.disconnect();
  }, []);

  const selectStyles = useMemo(
    () => buildSearchableSelectStyles(isDarkMode, menuPortalZIndex, isMulti),
    [isDarkMode, menuPortalZIndex, isMulti],
  );

  const resolvedValue = useMemo(() => {
    const matchOption = (raw) => {
      const normalizedValue =
        raw === undefined || raw === null ? "" : String(raw);
      if (!normalizedValue) {
        return null;
      }

      const match = options.find(
        (option) =>
          String(option.value) === normalizedValue ||
          String(option.value).toLowerCase() === normalizedValue.toLowerCase(),
      );

      if (match) {
        return match;
      }

      const fallbackText = `Product #${normalizedValue}`;

      return {
        value: normalizedValue,
        label: fallbackText,
        searchLabel: fallbackText,
      };
    };

    if (isMulti) {
      const selected = Array.isArray(value) ? value : value ? [value] : [];
      return selected.map((entry) => matchOption(entry)).filter(Boolean);
    }

    if (value && typeof value === "object") {
      return value;
    }

    return matchOption(value);
  }, [value, options, isMulti]);

    const selectRef = useRef(null);
    const [internalInput, setInternalInput] = useState("");
    const searchTerm =
      externalInputValue !== undefined ? externalInputValue : internalInput;

    const displayOptions = useMemo(
      () => (rankSearch ? rankOptionsBySearch(options, searchTerm) : options),
      [options, searchTerm, rankSearch],
    );

    const handleInputChange = (nextValue, meta) => {
      if (meta?.action === "input-change") {
        setInternalInput(nextValue);
      } else if (
        ["menu-close", "input-blur", "set-value"].includes(meta?.action)
      ) {
        setInternalInput("");
      }
      return externalOnInputChange
        ? externalOnInputChange(nextValue, meta)
        : nextValue;
    };

    // keep the menu at the top / best match focused after re-ranking
    useEffect(() => {
      if (!rankSearch || !String(searchTerm || "").trim()) return;
      selectRef.current?.focusOption?.("first");
    }, [searchTerm, displayOptions, rankSearch]);

  return (
    <Select
      ref={selectRef}
      inputId={inputId}
      className={`react-select ${className}`.trim()}
      classNamePrefix="scm-select"
      options={displayOptions} // was: options
      inputValue={externalInputValue}
      onInputChange={handleInputChange}
      value={resolvedValue}
      onChange={(option) => {
        if (isMulti) {
          onChange?.(
            (option || []).map((entry) => String(entry.value ?? "")),
            option || [],
          );
          return;
        }

        onChange?.(option ? String(option.value ?? "") : "", option || null);
      }}
      isSearchable
      isMulti={isMulti}
      closeMenuOnSelect={!isMulti}
      hideSelectedOptions={false}
      isClearable={isClearable}
      isDisabled={isDisabled}
      placeholder={placeholder}
      noOptionsMessage={noOptionsMessage || (() => "No matches found")}
      menuPortalTarget={
        menuPortalTarget === undefined
          ? typeof document !== "undefined"
            ? document.body
            : undefined
          : menuPortalTarget
      }
      menuPosition={menuPosition}
      styles={selectStyles}
      getOptionLabel={defaultGetOptionLabel}
      getOptionValue={defaultGetOptionValue}
      formatOptionLabel={formatOptionLabel || defaultFormatOptionLabel}
      filterOption={
        typeof filterOption === "function"
          ? filterOption
          : productAwareFilterOption
      }
      {...props}
    />
  );
}
