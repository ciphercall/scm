/**
 * Shared style tokens for SCM filter sections.
 *
 * These constants centralize the canonical filter input height (30px) and
 * label typography so every list page that lives inside an `<ScmFilterBar>`
 * renders consistent, accessible filter controls.
 *
 * Any new filter input rendered as a slot child of `<ScmFilterBar>` should
 * either use `<ScmFilterField>` or apply these classes directly so input
 * heights line up with `<ScmSearchableSelect>` (h-30) and
 * `<ScmDateRangeFields>` (h-30).
 */

export const SCM_FILTER_LABEL_CLASSNAME =
  "block pb-1 text-xs font-medium text-gray-700 dark:text-gray-100";

export const SCM_FILTER_CONTROL_CLASSNAME =
  "h-[30px] w-full rounded border border-gray-300 bg-white px-2 py-0 text-xs leading-[28px] outline-none transition-all duration-300 hover:border-green-500 focus:border-green-500 focus:ring-1 focus:ring-green-400 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-50 dark:hover:border-green-500";

/**
 * Style overrides for the legacy `react-select` based filter dropdowns that
 * still live on a few non-redesigned SCM/admin index pages (Products, Users,
 * Dealers, Zone, Employees, Log Activity, User Activity, etc.).
 *
 * Pages that already migrated to `<ScmSearchableSelect>` should keep using
 * that component. This factory exists so the remaining `<ReactSelect>` usages
 * can be locked to the canonical 30px filter height + dark-mode-friendly
 * palette without rewriting the surrounding state shape (those pages still
 * pass full option objects through their filter callbacks).
 */
export function buildScmFilterReactSelectStyles({
  isDarkMode = false,
  menuPortalZIndex = 110000,
} = {}) {
  const palette = isDarkMode
    ? {
        background: "#1f2937",
        border: "#374151",
        borderHover: "#22c55e",
        text: "#f9fafb",
        textMuted: "#9ca3af",
        menuBackground: "#1f2937",
        menuBorder: "#374151",
        optionHover: "rgba(148, 163, 184, 0.16)",
        optionSelected: "rgba(34, 197, 94, 0.22)",
      }
    : {
        background: "#ffffff",
        border: "#d1d5db",
        borderHover: "#22c55e",
        text: "#111827",
        textMuted: "#6b7280",
        menuBackground: "#ffffff",
        menuBorder: "#e5e7eb",
        optionHover: "rgba(15, 23, 42, 0.06)",
        optionSelected: "rgba(34, 197, 94, 0.14)",
      };

  return {
    container: (base) => ({ ...base, width: "100%" }),
    control: (base, state) => ({
      ...base,
      minHeight: 30,
      height: 30,
      borderRadius: 4,
      borderColor: state.isFocused ? palette.borderHover : palette.border,
      backgroundColor: palette.background,
      boxShadow: state.isFocused
        ? "0 0 0 1px rgba(34, 197, 94, 0.45)"
        : "none",
      ":hover": { borderColor: palette.borderHover },
    }),
    valueContainer: (base) => ({
      ...base,
      minHeight: 28,
      height: 28,
      padding: "0 6px",
    }),
    indicatorsContainer: (base) => ({
      ...base,
      minHeight: 28,
      height: 28,
    }),
    indicatorSeparator: () => ({ display: "none" }),
    dropdownIndicator: (base) => ({
      ...base,
      color: palette.textMuted,
      padding: 4,
    }),
    clearIndicator: (base) => ({
      ...base,
      color: palette.textMuted,
      padding: 4,
    }),
    input: (base) => ({ ...base, color: palette.text, margin: 0, padding: 0 }),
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
      marginTop: 4,
      borderRadius: 8,
      border: `1px solid ${palette.menuBorder}`,
      backgroundColor: palette.menuBackground,
      overflow: "hidden",
    }),
    option: (base, state) => ({
      ...base,
      backgroundColor: state.isSelected
        ? palette.optionSelected
        : state.isFocused
          ? palette.optionHover
          : "transparent",
      color: palette.text,
      fontSize: 12,
      padding: "6px 10px",
      cursor: "pointer",
    }),
    menuPortal: (base) => ({ ...base, zIndex: menuPortalZIndex }),
  };
}

/**
 * Convenience constant for the common case where a filter dropdown does not
 * need to react to dark-mode toggling at runtime. Pages that observe
 * dark-mode via a hook should call `buildScmFilterReactSelectStyles({ isDarkMode })`
 * instead so their menus repaint when the user switches themes.
 */
export const SCM_FILTER_REACT_SELECT_STYLES = buildScmFilterReactSelectStyles();
