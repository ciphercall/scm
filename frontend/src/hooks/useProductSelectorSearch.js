import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ProductService from "@/services/ProductService";
import {
  buildProductSelectOption,
  mergeProductRecords,
  sortProductOptionsBySearch,
} from "@/utils/scmProduct";

export const PRODUCT_SELECTOR_MIN_CHARS = 2;
export const PRODUCT_SELECTOR_LIMIT = 50;
export const PRODUCT_HIERARCHY_FILTER_MIN_CHARS = 0;
export const PRODUCT_HIERARCHY_FILTER_LIMIT = 1000;
export const PRODUCT_SELECTOR_DEBOUNCE_MS = 300;

function normalizeIdList(ids = []) {
  return [...new Set(
    (Array.isArray(ids) ? ids : [ids])
      .map((id) => String(id ?? "").trim())
      .filter(Boolean),
  )];
}

export default function useProductSelectorSearch({
  status = "approved",
  limit = PRODUCT_SELECTOR_LIMIT,
  minChars = PRODUCT_SELECTOR_MIN_CHARS,
  debounceMs = PRODUCT_SELECTOR_DEBOUNCE_MS,
  extraParams = {},
} = {}) {
  const productServiceRef = useRef(null);
  const extraParamsRef = useRef(extraParams);
  const recordsRef = useRef([]);
  const hydratingRef = useRef(new Set());
  const debounceTimerRef = useRef(null);
  const requestIdRef = useRef(0);

  extraParamsRef.current = extraParams;

  if (!productServiceRef.current) {
    productServiceRef.current = new ProductService();
  }

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [hasSearched, setHasSearched] = useState(false);

  recordsRef.current = records;

  const mergeRecords = useCallback((incoming = []) => {
    setRecords((current) => mergeProductRecords(current, incoming));
  }, []);

 const searchNow = useCallback(async (term = "", { replace = false } = {}) => {
    const trimmed = String(term || "").trim();

    // minChars === 0 allows browse-with-empty-search (full first page of catalog).
    if (trimmed.length < minChars) {
      return [];
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);

    try {
      const response = await productServiceRef.current.getSelector(
        {
          status,
          ...(trimmed ? { search: trimmed } : {}),
          limit,
          page: 1,
          ...extraParamsRef.current,
        },
        { prefetchCacheBypass: true },
      );

      if (requestId !== requestIdRef.current) {
        return [];
      }

       const incoming = Array.isArray(response?.data) ? response.data : [];
        setRecords((current) => {
          if (replace) {
            return mergeProductRecords([], incoming);
          }
          const incomingIds = new Set(incoming.map((r) => String(r.id)));
          const rest = current.filter((r) => !incomingIds.has(String(r.id)));
          return mergeProductRecords([], [...incoming, ...rest]);
        });
      setHasSearched(true);
      return incoming;
    } catch (searchError) {
      if (requestId === requestIdRef.current) {
        console.error("Failed to search products:", searchError);
      }
      return [];
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [limit, minChars, status]);

  const handleInputChange = useCallback((nextInput, meta) => {
    if (meta?.action && meta.action !== "input-change") {
      return;
    }

    const value = String(nextInput || "");
    setInputValue(value);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    const trimmed = value.trim();
    if (trimmed.length < minChars) {
      return;
    }

    debounceTimerRef.current = setTimeout(() => {
      searchNow(trimmed);
    }, debounceMs);
  }, [debounceMs, minChars, searchNow]);

  const ensureBrowseOptions = useCallback(async () => {
    if (minChars > 0) {
      return [];
    }

    if (recordsRef.current.length > 0 || loading) {
      return recordsRef.current;
    }

    return searchNow("");
  }, [loading, minChars, searchNow]);

  const hydrateIds = useCallback(async (ids = []) => {
    const missing = normalizeIdList(ids).filter((id) => {
      const alreadyLoaded = recordsRef.current.some(
        (record) => String(record?.id) === id,
      );
      return !alreadyLoaded && !hydratingRef.current.has(id);
    });

    if (!missing.length) {
      return [];
    }

    missing.forEach((id) => hydratingRef.current.add(id));

    try {
      const loaded = await Promise.all(
        missing.map(async (id) => {
          try {
            return await productServiceRef.current.getOne(id);
          } catch {
            return null;
          }
        }),
      );

      const incoming = loaded.filter((record) => record?.id);
      if (incoming.length) {
        setRecords((current) => mergeProductRecords(current, incoming));
      }
      return incoming;
    } finally {
      missing.forEach((id) => hydratingRef.current.delete(id));
    }
  }, []);

  const getProduct = useCallback((id) => {
    const needle = String(id ?? "").trim();
    if (!needle) {
      return null;
    }

    return recordsRef.current.find((record) => String(record?.id) === needle) || null;
  }, []);

const options = useMemo(
  () =>
    sortProductOptionsBySearch(
      records.map((product) => buildProductSelectOption(product)),
      inputValue,
    ),
  [records, inputValue],
);

  useEffect(() => () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    requestIdRef.current += 1;
  }, []);

  return {
    records,
    options,
    loading,
    inputValue,
    hasSearched,
    minChars,
    handleInputChange,
    searchNow,
    ensureBrowseOptions,
    mergeRecords,
    hydrateIds,
    getProduct,
  };
}
