import { useCallback, useEffect, useRef, useState } from "react";
import BrandService from "@/services/BrandService";

export default function useBrandNameDuplicateCheck({
  categoryId,
  name,
  ignoreId = null,
  enabled = true,
  debounceMs = 400,
}) {
  const [checking, setChecking] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const debounceRef = useRef(null);
  const serviceRef = useRef(null);

  if (!serviceRef.current) {
    serviceRef.current = new BrandService();
  }

  const clearWarning = useCallback(() => {
    setDuplicateWarning(null);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setDuplicateWarning(null);
      setChecking(false);
      return undefined;
    }

    const trimmedName = String(name || "").trim();

    if (!trimmedName || !categoryId) {
      setDuplicateWarning(null);
      setChecking(false);
      return undefined;
    }

    clearTimeout(debounceRef.current);

    debounceRef.current = setTimeout(async () => {
      setChecking(true);

      try {
        const result = await serviceRef.current.checkDuplicate({
          categoryId,
          name: trimmedName,
          ignoreId,
        });

        setDuplicateWarning(
          result?.duplicate
            ? { suggestedName: result.suggestedName ?? null }
            : null,
        );
      } catch {
        setDuplicateWarning(null);
      } finally {
        setChecking(false);
      }
    }, debounceMs);

    return () => clearTimeout(debounceRef.current);
  }, [categoryId, name, ignoreId, enabled, debounceMs]);

  return {
    checking,
    duplicateWarning,
    setDuplicateWarning,
    clearWarning,
    hasDuplicate: Boolean(duplicateWarning),
  };
}
