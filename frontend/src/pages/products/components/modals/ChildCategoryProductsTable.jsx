import { useEffect, useMemo, useState } from "react";
import Textinput from "@/components/ui/Textinput";
import ProductService from "@/services/ProductService";
import { formatProductDisplayName } from "@/utils/scmProduct";

const statusTone = {
  approved: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400",
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400",
  rejected: "bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400",
  inactive: "bg-slate-100 text-slate-600 dark:bg-slate-700/40 dark:text-slate-300",
};

function StatusBadge({ status }) {
  const tone = statusTone[String(status || "").toLowerCase()] || statusTone.inactive;
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${tone}`}>
      {status || "unknown"}
    </span>
  );
}


function ProductLabel({ product, fallbackCategoryName, fallbackSubCategoryName }) {
  const enriched = {
    ...product,
    categoryName:
      product?.category?.name || product?.categoryName || fallbackCategoryName || "",
    subCategoryName:
      product?.subCategory?.subCategoryName ||
      product?.subCategoryName ||
      fallbackSubCategoryName ||
      "",
  };
  const label = formatProductDisplayName(enriched);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="font-semibold text-slate-700 dark:text-slate-100">
        {label}
      </span>
      <span className="text-slate-400 dark:text-slate-500">-</span>
      <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
        {product?.productId || "—"}
      </span>
      <StatusBadge status={product?.status} />
    </div>
  );
}

function ProductMiniTable({ title, products, fallbackCategoryName, fallbackSubCategoryName }) {
  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700">
      <div className="border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
        {title}
      </div>
      <table className="w-full text-left text-xs">
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {products.length === 0 ? (
            <tr>
              <td className="px-3 py-3 text-center text-slate-400">
                No products.
              </td>
            </tr>
          ) : (
            products.map((product) => (
              <tr key={product.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <td className="px-3 py-1.5">
                  <ProductLabel
                    product={product}
                    fallbackCategoryName={fallbackCategoryName}
                    fallbackSubCategoryName={fallbackSubCategoryName}
                  />
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}


export default function ChildCategoryProductsTable({
  categoryId,
  subCategoryId,
  childCategoryId,
  categoryName,
  subCategoryName,
  childCategoryName,
}) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!categoryId && !subCategoryId && !childCategoryId) {
      setProducts([]);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        const data = await new ProductService().getBySelection({
          categoryId,
          subCategoryId,
          childCategoryId,
          sort: "productName",
        });
        if (!cancelled) setProducts(data || []);
      } catch (error) {
        console.error("Failed to load products for selection:", error);
        if (!cancelled) setProducts([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [categoryId, subCategoryId, childCategoryId]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return products;
    return products.filter((product) =>
      [
        product?.productName,
        product?.productId,
        product?.shortName,
        product?.category?.name || product?.categoryName || categoryName,
        product?.subCategory?.subCategoryName || product?.subCategoryName || subCategoryName,
        childCategoryName,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(term)),
    );
  }, [products, search, categoryName, subCategoryName, childCategoryName]);

  // Split into two roughly-even halves for the two side-by-side tables.
  const [leftProducts, rightProducts] = useMemo(() => {
    const mid = Math.ceil(filteredProducts.length / 2);
    return [filteredProducts.slice(0, mid), filteredProducts.slice(mid)];
  }, [filteredProducts]);

  if (!categoryId && !subCategoryId && !childCategoryId) {
    return null;
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-[#0F172A]">
      <div className="flex flex-col gap-2 border-b border-slate-200 p-2.5 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-100">
            Products of Selected Child Category
          </h3>
          <p className="text-[11px] text-slate-400">
            {loading ? "Loading..." : `${filteredProducts.length} product(s)`}
          </p>
        </div>
        <div className="w-full sm:w-56">
          <Textinput
            placeholder="Search by name, code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="text-xs"
          />
        </div>
      </div>

      <div className="max-h-72 overflow-y-auto p-2.5">
        {loading ? (
          <p className="px-3 py-4 text-center text-xs text-slate-400">
            Loading products...
          </p>
        ) : filteredProducts.length === 0 ? (
          <p className="px-3 py-4 text-center text-xs text-slate-400">
            No products found for this selection.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            <ProductMiniTable
              title="Products List"
              products={leftProducts}
              fallbackCategoryName={categoryName}
              fallbackSubCategoryName={subCategoryName}
            />
            <ProductMiniTable
              title="Products List"
              products={rightProducts}
              fallbackCategoryName={categoryName}
              fallbackSubCategoryName={subCategoryName}
            />
          </div>
        )}
      </div>
    </div>
  );
}
