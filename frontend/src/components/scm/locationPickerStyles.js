export function readDarkMode() {
  if (typeof document === "undefined") {
    return false;
  }

  return (
    document.documentElement.classList.contains("dark")
    || document.body.classList.contains("dark")
    || window.localStorage.getItem("darkMode") === "true"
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
      multiValueBg: "rgba(16, 185, 129, 0.22)",
      multiValueText: "#d1fae5",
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
    multiValueBg: "rgba(16, 185, 129, 0.14)",
    multiValueText: "#065f46",
    shadow: "0 18px 38px -22px rgba(15, 23, 42, 0.25)",
  };
}

export function buildLocationPickerStyles(isDarkMode, isMulti, menuPortalZIndex) {
  const palette = buildSelectPalette(isDarkMode);

  return {
    container: (base) => ({
      ...base,
      width: "100%",
    }),
    control: (base, state) => ({
      ...base,
      minHeight: isMulti ? 38 : 30,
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
        borderColor: state.isFocused ? palette.borderFocus : palette.borderHover,
      },
    }),
    valueContainer: (base) => ({
      ...base,
      padding: isMulti ? "4px 8px" : "0 8px",
    }),
    indicatorsContainer: (base) => ({
      ...base,
      minHeight: isMulti ? undefined : 28,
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
    multiValue: (base) => ({
      ...base,
      backgroundColor: palette.multiValueBg,
      borderRadius: 4,
    }),
    multiValueLabel: (base) => ({
      ...base,
      color: palette.multiValueText,
      fontSize: 11,
      fontWeight: 500,
    }),
    multiValueRemove: (base) => ({
      ...base,
      color: palette.multiValueText,
      ":hover": {
        backgroundColor: "transparent",
        color: palette.text,
      },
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
    menuPortal: (base) => ({
      ...base,
      zIndex: menuPortalZIndex,
    }),
  };
}

export function useDarkModeObserver(setIsDarkMode) {
  if (typeof document === "undefined") {
    return undefined;
  }

  const root = document.documentElement;
  const body = document.body;
  const syncMode = () =>
    setIsDarkMode(
      root.classList.contains("dark")
        || body.classList.contains("dark")
        || window.localStorage.getItem("darkMode") === "true",
    );
  syncMode();

  const observer = new MutationObserver(syncMode);
  observer.observe(root, { attributes: true, attributeFilter: ["class"] });
  observer.observe(body, { attributes: true, attributeFilter: ["class"] });

  return () => observer.disconnect();
}
