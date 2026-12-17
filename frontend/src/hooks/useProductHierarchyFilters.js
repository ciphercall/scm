import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CategoryService from "@/services/CategoryService";
import SubCategoryService from "@/services/SubCategoryService";
import ChildCategoryService from "@/services/ChildCategoryService";
import { productOptionLabelRenderer } from "@/utils/scmProduct";
import useProductSelectorSearch, {
  PRODUCT_HIERARCHY_FILTER_LIMIT,
  PRODUCT_HIERARCHY_FILTER_MIN_CHARS,
} from "@/hooks/useProductSelectorSearch";

function unwrapSelector(result) {
  if (Array.isArray(result)) {
    return result;
  }

  if (Array.isArray(result?.data)) {
    return result.data;
  }

  return [];
}

function mapNamedOptions(list) {
  return unwrapSelector(list).map((item) => ({
    value: String(item.id),
    label:
      item.name ||
      item.subCategoryName ||
      item.sub_category_name ||
      item.childCategoryName ||
      item.child_category_name ||
      item.title ||
      `Item ${item.id}`,
  }));
}

/**
 * Independent Category / Sub / Child / Product filters for index pages.
 *
 * Category/sub/child lists preload on mount. Product browse preloads the first
 * page of approved SKUs so index filters do not require typing before open.
 */
export default function useProductHierarchyFilters({ live = false } = {}) {
  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [childCategoryId, setChildCategoryId] = useState("");
  const [productId, setProductId] = useState("");
  const [applied, setApplied] = useState({
    categoryId: "",
    subCategoryId: "",
    childCategoryId: "",
    productId: "",
  });

  const [categoryOptions, setCategoryOptions] = useState([]);
  const [subCategoryOptions, setSubCategoryOptions] = useState([]);
  const [childCategoryOptions, setChildCategoryOptions] = useState([]);

  const categoryServiceRef = useRef(null);
  const subCategoryServiceRef = useRef(null);
  const childCategoryServiceRef = useRef(null);

  if (!categoryServiceRef.current) {
    categoryServiceRef.current = new CategoryService();
  }
  if (!subCategoryServiceRef.current) {
    subCategoryServiceRef.current = new SubCategoryService();
  }
  if (!childCategoryServiceRef.current) {
    childCategoryServiceRef.current = new ChildCategoryService();
  }

  const productExtraParams = useMemo(
    () => ({
      categoryId: categoryId || undefined,
      subCategoryId: subCategoryId || undefined,
      childCategoryId: childCategoryId || undefined,
    }),
    [categoryId, childCategoryId, subCategoryId],
  );

  const productSearch = useProductSelectorSearch({
    minChars: PRODUCT_HIERARCHY_FILTER_MIN_CHARS,
    limit: PRODUCT_HIERARCHY_FILTER_LIMIT,
    extraParams: productExtraParams,
  });

  useEffect(() => {
    productSearch.searchNow("", { replace: true });
  }, [categoryId, subCategoryId, childCategoryId, productSearch.searchNow]);

  // drop a selected product that no longer matches the hierarchy
  useEffect(() => {
    setProductId("");
  }, [categoryId, subCategoryId, childCategoryId]);

  // useEffect(() => {
  //   productSearch.ensureBrowseOptions();
  // }, [productExtraParams, productSearch.ensureBrowseOptions]);

  useEffect(() => {
    productSearch.hydrateIds([productId]);
  }, [productId, productSearch.hydrateIds]);

  useEffect(() => {
    let active = true;

    categoryServiceRef.current
      .getSelector()
      .then((list) => {
        if (active) {
          setCategoryOptions(mapNamedOptions(list));
        }
      })
      .catch((err) => {
        console.error("Failed to load category options:", err);
        if (active) {
          setCategoryOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const params = categoryId ? { categoryId } : {};

    subCategoryServiceRef.current
      .getSelector(params)
      .then((list) => {
        if (active) {
          setSubCategoryOptions(mapNamedOptions(list));
        }
      })
      .catch((err) => {
        console.error("Failed to load sub-category options:", err);
        if (active) {
          setSubCategoryOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [categoryId]);

  useEffect(() => {
    let active = true;
    const params = subCategoryId ? { subCategoryId } : {};

    childCategoryServiceRef.current
      .getSelector(params)
      .then((list) => {
        if (active) {
          setChildCategoryOptions(mapNamedOptions(list));
        }
      })
      .catch((err) => {
        console.error("Failed to load child-category options:", err);
        if (active) {
          setChildCategoryOptions([]);
        }
      });

    return () => {
      active = false;
    };
  }, [subCategoryId]);

  const apply = useCallback(() => {
    setApplied({
      categoryId,
      subCategoryId,
      childCategoryId,
      productId,
    });
  }, [categoryId, subCategoryId, childCategoryId, productId]);

  const reset = useCallback(() => {
    setCategoryId("");
    setSubCategoryId("");
    setChildCategoryId("");
    setProductId("");
    setApplied({
      categoryId: "",
      subCategoryId: "",
      childCategoryId: "",
      productId: "",
    });
  }, []);

  const source = live
    ? { categoryId, subCategoryId, childCategoryId, productId }
    : applied;

  const queryParams = useMemo(
    () => ({
      categoryId: source.categoryId || undefined,
      subCategoryId: source.subCategoryId || undefined,
      childCategoryId: source.childCategoryId || undefined,
      productId: source.productId || undefined,
    }),
    [source.categoryId, source.childCategoryId, source.productId, source.subCategoryId],
  );

  const appliedKey = `${source.categoryId}|${source.subCategoryId}|${source.childCategoryId}|${source.productId}`;

  return {
    categoryId,
    setCategoryId,
    subCategoryId,
    setSubCategoryId,
    childCategoryId,
    setChildCategoryId,
    productId,
    setProductId,
    categoryOptions,
    subCategoryOptions,
    childCategoryOptions,
    productOptions: productSearch.options,
    productOptionsLoading: productSearch.loading,
    productFormatOptionLabel: productOptionLabelRenderer,
    productSearch,
    apply,
    reset,
    queryParams,
    appliedKey,
    live,
  };
}
