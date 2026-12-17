import React, { useEffect, useMemo, useState, forwardRef } from "react";
import { useGlobalData } from "@/context/GlobalDataContext"; // adjust path to your actual context file
import { SelectField } from "@/components/ui/FromField"; // adjust path to your actual FromField location

const ProductSearchPanel = forwardRef(function ProductSearchPanel(_, inputRef) {
  const { categoryData, subCategoryData, productData, fetchData } =
    useGlobalData();

  const [categoryId, setCategoryId] = useState("");
  const [subCategoryId, setSubCategoryId] = useState("");
  const [productId, setProductId] = useState("");

  // Load all three selector lists once (cached by GlobalDataContext, won't refetch if fresh)
  useEffect(() => {
    fetchData("categories");
    fetchData("subCategories");
    fetchData("products");
  }, [fetchData]);

  // Cascading filters
  const filteredSubCategories = useMemo(
    () =>
      categoryId
        ? subCategoryData.filter(
            (sc) => String(sc.categoryId) === String(categoryId),
          )
        : subCategoryData,
    [subCategoryData, categoryId],
  );

  const filteredProductOptions = useMemo(() => {
    return productData
      .filter((p) => !categoryId || String(p.categoryId) === String(categoryId))
      .filter(
        (p) =>
          !subCategoryId || String(p.subCategoryId) === String(subCategoryId),
      )
      .map((p) => {
        const raw = p.raw || {};
        const cat =
          raw.category?.name ||
          categoryData.find((c) => String(c.value) === String(p.categoryId))
            ?.label ||
          "—";
        const sub =
          raw.subCategory?.subCategoryName ||
          subCategoryData.find(
            (s) => String(s.value) === String(p.subCategoryId),
          )?.label ||
          "—";
        const code = raw.productId || raw.id || p.value;
        return {
          value: p.value,
          label: `${cat} - ${sub} - ${p.label} - ${code}`,
          raw,
        };
      });
  }, [productData, categoryId, subCategoryId, categoryData, subCategoryData]);

  // Auto-derive results: if a product is selected, show only that one;
  // otherwise show all products that pass the current category/subcategory filters.
  const results = useMemo(() => {
    if (productId) {
      return filteredProductOptions.filter(
        (p) => String(p.value) === String(productId),
      );
    }
    // Only show the full filtered list when at least one filter is active,
    // so the panel starts empty (not flooded with every product).
    if (categoryId || subCategoryId) {
      return filteredProductOptions;
    }
    return [];
  }, [filteredProductOptions, productId, categoryId, subCategoryId]);

  const hasFilters = categoryId || subCategoryId || productId;

  const handleCategoryChange = (e) => {
    setCategoryId(e.target.value);
    setSubCategoryId("");
    setProductId("");
  };

  const handleSubCategoryChange = (e) => {
    setSubCategoryId(e.target.value);
    setProductId("");
  };

  const handleProductChange = (e) => {
    setProductId(e.target.value);
  };

  const handleReset = () => {
    setCategoryId("");
    setSubCategoryId("");
    setProductId("");
  };

  const openProduct = (option) =>
    window.open(
      `/product-details/${option.value}`,
      "_blank",
      "noopener,noreferrer",
    );

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-slate-700 bg-slate-900/40 p-3"
      style={{ minHeight: "320px" }}
    >
      <label className="font-semibold text-sm">Product Search</label>

      {/* Filters */}
      <div className="grid grid-cols-2 gap-2">
        <SelectField
          options={categoryData}
          value={categoryId}
          onChange={handleCategoryChange}
          placeholder="All Categories"
        />
        <SelectField
          options={filteredSubCategories}
          value={subCategoryId}
          onChange={handleSubCategoryChange}
          placeholder="All Sub-Categories"
        />
      </div>

      <div className="flex gap-2">
        <div className="min-w-0 flex-1" ref={inputRef}>
          <SelectField
            options={filteredProductOptions}
            value={productId}
            onChange={handleProductChange}
            placeholder="Search product…"
          />
        </div>
        {hasFilters && (
          <button
            onClick={handleReset}
            className="shrink-0 rounded-lg border border-slate-600 bg-slate-800 px-1 py-1 text-xs font-semibold text-slate-300 transition hover:bg-slate-700 hover:text-white"
            title="Reset filters"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 16 16"
              fill="currentColor"
              className="size-4"
            >
              <path
                fillRule="evenodd"
                d="M13.836 2.477a.75.75 0 0 1 .75.75v3.182a.75.75 0 0 1-.75.75h-3.182a.75.75 0 0 1 0-1.5h1.37l-.84-.841a4.5 4.5 0 0 0-7.08.932.75.75 0 0 1-1.3-.75 6 6 0 0 1 9.44-1.242l.842.84V3.227a.75.75 0 0 1 .75-.75Zm-.911 7.5A.75.75 0 0 1 13.199 11a6 6 0 0 1-9.44 1.241l-.84-.84v1.371a.75.75 0 0 1-1.5 0V9.591a.75.75 0 0 1 .75-.75H5.35a.75.75 0 0 1 0 1.5H3.98l.841.841a4.5 4.5 0 0 0 7.08-.932.75.75 0 0 1 1.025-.273Z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        )}
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto rounded-lg md:min-h-[320px]">
        {!hasFilters && (
          <p className="mt-6 text-center text-xs text-slate-500">
            Choose a category or product to see results.
          </p>
        )}

        {hasFilters && results.length === 0 && (
          <p className="mt-6 text-center text-xs text-slate-500">
            No products found.
          </p>
        )}

        {results.map((option, index) => (
          <button
            key={option.value}
            onClick={() => openProduct(option)}
            className="group flex w-full items-center gap-3 border-b border-slate-800 px-3 py-2.5 text-left transition last:border-0 hover:bg-slate-800"
          >
            <p className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-100 transition group-hover:text-fuchsia-400">
              {index + 1}. {option.label}
            </p>
            <svg
              className="h-3.5 w-3.5 shrink-0 text-slate-600 transition group-hover:text-fuchsia-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 5l7 7-7 7"
              />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
});

export default ProductSearchPanel;