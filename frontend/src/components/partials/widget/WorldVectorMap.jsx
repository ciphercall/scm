import React from "react";
import { VectorMap } from "@south-paw/react-vector-maps";
import world from "@/constant/world-map.json";

/**
 * Heavy world-map widget split into its own chunk.
 * Imported lazily by dashboard widgets so the ~1.2 MB world-map JS+JSON
 * is not pulled into the initial bundle.
 */
export default function WorldVectorMap({ className = "h-[280px] w-full dash-codevmap" }) {
  return <VectorMap {...world} className={className} />;
}
