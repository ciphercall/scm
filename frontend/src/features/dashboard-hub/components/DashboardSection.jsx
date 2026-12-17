import React from "react";
import Renderer from "@/components/ui/authorization/Renderer";

export default function DashboardSection({ permission, loading, error, empty, children, className = "" }) {
  return (
    <Renderer permissions={[permission]}>
      <section className={`space-y-2 ${className}`}>
        {loading ? <p className="text-sm text-slate-400">Loading…</p> : null}
        {error ? <p className="text-sm text-rose-300">{error}</p> : null}
        {!loading && !error && empty ? <p className="text-sm text-slate-500">{empty}</p> : null}
        {!loading && !error && !empty ? children : null}
      </section>
    </Renderer>
  );
}
