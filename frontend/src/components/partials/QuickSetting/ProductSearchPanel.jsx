import React, { useEffect, useRef, useState, forwardRef } from "react";
import { useNavigate } from "react-router-dom";
import ProductService from "@/services/ProductService";

function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

const ProductSearchPanel = forwardRef(function ProductSearchPanel(_, inputRef) {
  const [query, setQuery]     = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const navigate               = useNavigate();
  const svc                    = useRef(new ProductService());
  const debouncedQuery         = useDebounce(query.trim(), 350);

  useEffect(() => {
    if (!debouncedQuery) {
      setResults([]);
      setSearched(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await svc.current.getAll("", debouncedQuery, "", "", "", "", 1, 20);
        if (!cancelled) {
          setResults(res.data || []);
          setSearched(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [debouncedQuery]);

  return (
    <div className="flex flex-col h-full rounded-2xl bg-slate-900/40 border border-slate-700 p-3 gap-3">
      {/* Search input */}
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search products by name, ID, category…"
          className="w-full rounded-lg border border-slate-600 bg-slate-800 text-slate-100
                     text-sm px-3 py-2 pr-8 placeholder:text-slate-500
                     focus:outline-none focus:ring-2 focus:ring-fuchsia-400 transition"
        />
        {loading && (
          <span className="absolute right-2 top-1/2 -translate-y-1/2">
            <svg className="w-4 h-4 text-fuchsia-400 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
            </svg>
          </span>
        )}
        {!loading && query && (
          <button
            onClick={() => { setQuery(""); setResults([]); setSearched(false); }}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        )}
      </div>

      {/* Results list (fills remaining space, scrollable) */}
      <div className="flex-1 overflow-y-auto rounded-lg">
        {!searched && (
          <p className="text-xs text-slate-500 text-center mt-6">
            Start typing to search the full product catalog.
          </p>
        )}

        {searched && results.length === 0 && !loading && (
          <p className="text-xs text-slate-500 text-center mt-6">
            No products found for "{debouncedQuery}".
          </p>
        )}

        {results.map((product) => (
          <button
            key={product.id}
            onClick={() => navigate(`/products/${product.id}`)}
            className="w-full flex items-center gap-3 px-3 py-2.5
                       hover:bg-slate-800 transition text-left
                       border-b border-slate-800 last:border-0 group"
          >
            {product.image ? (
              <img
                src={product.image}
                alt={product.productName || product.name}
                className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-700"
              />
            ) : (
              <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-rose-900/40 to-violet-900/40
                               flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 text-fuchsia-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round"
                    d="M20 7H4a1 1 0 00-1 1v10a1 1 0 001 1h16a1 1 0 001-1V8a1 1 0 00-1-1z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 3H8l-1 4h10l-1-4z" />
                </svg>
              </span>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-100 truncate group-hover:text-fuchsia-400 transition">
                {product.productName || product.name || "—"}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                ID: {product.productId || product.id}
                {product.category?.name ? ` · ${product.category.name}` : ""}
                {product.status ? ` · ${product.status}` : ""}
              </p>
            </div>
            <svg className="w-3.5 h-3.5 text-slate-600 group-hover:text-fuchsia-400 shrink-0 transition"
              fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
});

export default ProductSearchPanel;