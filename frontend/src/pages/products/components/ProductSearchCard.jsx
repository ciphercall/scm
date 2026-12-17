import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import ProductService from "@/services/ProductService";

// Debounce helper
function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

export default function ProductSearchCard() {
  const [query, setQuery]       = useState("");
  const [results, setResults]   = useState([]);
  const [loading, setLoading]   = useState(false);
  const [open, setOpen]         = useState(false);
  const wrapperRef              = useRef(null);
  const inputRef                = useRef(null);
  const navigate                = useNavigate();
  const svc                     = useRef(new ProductService());
  const debouncedQuery          = useDebounce(query.trim(), 350);

  // Search when debounced query changes
  useEffect(() => {
    if (!debouncedQuery) {
      setResults([]);
      setOpen(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const res = await svc.current.getAll("", debouncedQuery, "", "", "", "", 1, 10);
        if (!cancelled) {
          setResults(res.data || []);
          setOpen(true);
        }
      } catch {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [debouncedQuery]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const handleSelect = useCallback((product) => {
    setQuery("");
    setResults([]);
    setOpen(false);
    navigate(`/products/${product.id}`);
  }, [navigate]);

  const handleKeyDown = (e) => {
    if (e.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  return (
    <div
      className="relative flex flex-col rounded-2xl overflow-visible
                 bg-gradient-to-r from-rose-400 via-fuchsia-500 to-violet-600
                 p-[2px] shadow-lg"
      style={{ minHeight: "112px" }}
      ref={wrapperRef}
    >
      {/* Card body */}
      <div className="flex flex-col h-full rounded-2xl bg-white dark:bg-slate-800 px-4 py-4 gap-3">
        {/* Header row */}
        <div className="flex items-center gap-2">
          {/* Search icon */}
          <span className="flex items-center justify-center w-9 h-9 rounded-xl
                           bg-gradient-to-br from-rose-400 via-fuchsia-500 to-violet-600 shrink-0">
            <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round"
                d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
            </svg>
          </span>
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 tracking-wide">
            Product Search
          </span>
        </div>

        {/* Input */}
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            onFocus={() => results.length > 0 && setOpen(true)}
            placeholder="Search products…"
            className="w-full rounded-lg border border-slate-200 dark:border-slate-600
                       bg-slate-50 dark:bg-slate-700 text-slate-800 dark:text-slate-100
                       text-xs px-3 py-2 pr-8
                       placeholder:text-slate-400 dark:placeholder:text-slate-500
                       focus:outline-none focus:ring-2 focus:ring-fuchsia-400
                       transition"
          />
          {loading && (
            <span className="absolute right-2 top-1/2 -translate-y-1/2">
              <svg className="w-3.5 h-3.5 text-fuchsia-400 animate-spin" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                <path className="opacity-75" fill="currentColor"
                  d="M4 12a8 8 0 018-8v8H4z"/>
              </svg>
            </span>
          )}
          {!loading && query && (
            <button
              onClick={() => { setQuery(""); setResults([]); setOpen(false); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </div>

      {/* Dropdown results — rendered outside card flow so it overlaps siblings */}
      {open && (
        <div
          className="absolute left-0 right-0 top-full mt-1 z-[9999]
                     bg-white dark:bg-slate-800 rounded-xl shadow-2xl
                     border border-slate-100 dark:border-slate-700
                     max-h-72 overflow-y-auto"
        >
          {results.length === 0 && !loading && (
            <p className="px-4 py-3 text-xs text-slate-400">No products found for "{debouncedQuery}".</p>
          )}
          {results.map((product) => (
            <button
              key={product.id}
              onClick={() => handleSelect(product)}
              className="w-full flex items-center gap-3 px-4 py-2.5
                         hover:bg-fuchsia-50 dark:hover:bg-slate-700
                         transition text-left border-b border-slate-50
                         dark:border-slate-700 last:border-0 group"
            >
              {/* Thumbnail */}
              {product.image ? (
                <img
                  src={product.image}
                  alt={product.productName || product.name}
                  className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-100"
                />
              ) : (
                <span className="w-8 h-8 rounded-lg bg-gradient-to-br from-rose-100 to-violet-100
                                 dark:from-rose-900/30 dark:to-violet-900/30
                                 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-fuchsia-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round"
                      d="M20 7H4a1 1 0 00-1 1v10a1 1 0 001 1h16a1 1 0 001-1V8a1 1 0 00-1-1z" />
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16 3H8l-1 4h10l-1-4z" />
                  </svg>
                </span>
              )}

              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate
                               group-hover:text-fuchsia-600 dark:group-hover:text-fuchsia-400 transition">
                  {product.productName || product.name || "—"}
                </p>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                  ID: {product.productId || product.id}
                  {product.category?.name ? ` · ${product.category.name}` : ""}
                  {product.status ? ` · ${product.status}` : ""}
                </p>
              </div>

              {/* Arrow */}
              <svg className="w-3.5 h-3.5 text-slate-300 group-hover:text-fuchsia-400 shrink-0 transition"
                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
          ))}

          {/* View all link */}
          {results.length > 0 && (
            <button
              onClick={() => {
                navigate(`/products?productName=${encodeURIComponent(debouncedQuery)}`);
                setOpen(false);
                setQuery("");
              }}
              className="w-full px-4 py-2 text-[10px] font-semibold text-fuchsia-500
                         hover:bg-fuchsia-50 dark:hover:bg-slate-700
                         text-center transition border-t border-slate-100 dark:border-slate-700"
            >
              View all results for "{debouncedQuery}" →
            </button>
          )}
        </div>
      )}
    </div>
  );
}
