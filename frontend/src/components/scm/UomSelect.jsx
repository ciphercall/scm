import React, { useEffect, useRef, useState } from "react";
import ScmSearchableSelect from "@/components/scm/ScmSearchableSelect";
import UnitService from "@/services/UnitService";
import ProductService from "@/services/ProductService";

function toSelectOptions(rows = []) {
  return rows
    .map((row) => {
      const value = row?.id ?? row?.unitId ?? row?.value;
      const label =
        row?.name ??
        row?.label ??
        row?.unit?.name ??
        (value ? `Unit #${value}` : "");

      if (!value) {
        return null;
      }

      return {
        value: String(value),
        label,
        conversionFactor: row?.conversionFactor ?? null,
        isDefault: !!row?.isDefault,
      };
    })
    .filter(Boolean);
}

// Below this width (px), hide the clear (x) and dropdown-arrow indicators
// so they don't crowd out the label in a tight column/cell.
const COMPACT_WIDTH_THRESHOLD = 90;

export default function UomSelect({
  value = "",
  onChange,
  productId = "",
  usage = "purchase",
  vendorId = "",
  disabled = false,
  placeholder = "Select UOM",
  className = "",
  name,
  hideIndicatorsWhenSmall = true,
}) {
  const unitServiceRef = useRef(null);
  const productServiceRef = useRef(null);
  const wrapperRef = useRef(null);
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [isCompact, setIsCompact] = useState(false);

  if (!unitServiceRef.current) {
    unitServiceRef.current = new UnitService();
  }
  if (!productServiceRef.current) {
    productServiceRef.current = new ProductService();
  }

  useEffect(() => {
    let cancelled = false;

    async function loadOptions() {
      setLoading(true);
      try {
        let rows = [];

        if (productId) {
          rows = await productServiceRef.current.getUnitOptions(productId, {
            usage,
            vendorId: vendorId || undefined,
          });
        } else {
          rows = await unitServiceRef.current.getAll();
        }

        if (!cancelled) {
          setOptions(toSelectOptions(rows));
        }
      } catch (error) {
        console.error("Failed to load UOM options:", error);
        if (!cancelled) {
          setOptions([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadOptions();

    return () => {
      cancelled = true;
    };
  }, [productId, usage, vendorId]);

  useEffect(() => {
    if (!options.length || !productId) {
      return;
    }

    const valueInOptions = options.some(
      (entry) => String(entry.value) === String(value),
    );

    if (value && valueInOptions) {
      return;
    }

    const defaultOption =
      options.find((entry) => entry.isDefault) || options[0];

    if (defaultOption && String(defaultOption.value) !== String(value)) {
      onChange?.(defaultOption.value, defaultOption);
    }
  }, [options, productId, value, onChange]);

  // Watch the wrapper's rendered width and flip into "compact" mode
  // (no clear/arrow indicators) once it gets too small to show them cleanly.
  useEffect(() => {
    if (!hideIndicatorsWhenSmall || !wrapperRef.current) {
      return;
    }

    const el = wrapperRef.current;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width ?? el.offsetWidth;
      setIsCompact(width > 0 && width < COMPACT_WIDTH_THRESHOLD);
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, [hideIndicatorsWhenSmall]);

  const handleChange = (nextValue) => {
    const normalized = nextValue ?? "";
    const option =
      options.find((entry) => String(entry.value) === String(normalized)) || null;
    onChange?.(normalized, option);
  };

  const compactComponents = isCompact
    ? { ClearIndicator: () => null, DropdownIndicator: () => null, IndicatorSeparator: () => null }
    : undefined;

  return (
    <div ref={wrapperRef} className={isCompact ? "min-w-0" : undefined}>
      <ScmSearchableSelect
        name={name}
        className={className}
        placeholder={loading ? "Loading..." : placeholder}
        isDisabled={disabled || loading}
        options={options}
        value={value}
        onChange={handleChange}
        isClearable={!isCompact}
        components={compactComponents}
      />
    </div>
  );
}