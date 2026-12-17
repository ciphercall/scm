import React from "react";
import { SCM_FILTER_LABEL_CLASSNAME } from "./scmFilterStyles";

/**
 * Wrap a filter control with a consistent label and spacing block so every
 * slot inside `<ScmFilterBar>` renders an accessible, aligned label/control
 * pair. Pages can keep using `<ScmSearchableSelect>` or bare inputs styled
 * with `SCM_FILTER_CONTROL_CLASSNAME` as the wrapped child.
 */
export default function ScmFilterField({
  label,
  htmlFor,
  children,
  className = "",
  hideLabel = false,
}) {
  return (
    <div className={`min-w-0 ${className}`.trim()}>
      {label && (
        <label
          htmlFor={htmlFor}
          className={
            hideLabel
              ? "sr-only"
              : SCM_FILTER_LABEL_CLASSNAME
          }
        >
          {label}
        </label>
      )}
      {children}
    </div>
  );
}
