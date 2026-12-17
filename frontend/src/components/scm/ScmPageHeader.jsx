import React from "react";
import { Link } from "react-router-dom";
import Icon from "@/components/ui/Icon";

/**
 * Slimmed down SCM Page Header
 */
export default function ScmPageHeader({
  title,
  subtitle,
  backLink,
  children, 
}) {
  return (
    // Reduced mb-8 to mb-6, rounded-[32px] to rounded-2xl, and py-6 to py-4
    <div className="relative mb-4 overflow-hidden rounded-2xl border border-slate-200/80 bg-[radial-gradient(circle_at_top_left,_rgba(6,182,212,0.18),_transparent_36%),linear-gradient(135deg,_rgba(255,255,255,0.98),_rgba(248,250,252,0.94))] px-4 py-3 shadow-[0_10px_30px_-12px_rgba(15,23,42,0.2)] dark:border-slate-700/80 dark:bg-[radial-gradient(circle_at_top_left,_rgba(6,182,212,0.18),_transparent_28%),linear-gradient(135deg,_rgba(15,23,42,0.96),_rgba(30,41,59,0.92))] sm:px-5">
      
      {/* Reduced size of decorative blobs to fit the smaller height */}
      <div className="absolute -right-12 top-0 h-16 w-16 rounded-full bg-amber-300/15 blur-2xl dark:bg-amber-400/10" />
      <div className="absolute bottom-0 left-0 h-12 w-16 rounded-full bg-emerald-300/20 blur-2xl dark:bg-emerald-400/10" />
      
      <div className="relative flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
        {backLink && (
          <Link
            to={backLink}
            // Reduced button size from 10 to 8
            className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/60 bg-white/80 text-slate-700 shadow-sm backdrop-blur transition-colors hover:bg-white dark:border-slate-600/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Icon icon="heroicons:arrow-left" className="text-base" />
          </Link>
        )}
        <div>
          <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-700 dark:text-cyan-300">
            SCM Workspace
          </p>
          {/* Reduced from text-2xl/3xl font-black to text-xl/2xl font-bold */}
          <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white sm:text-lg">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 max-w-2xl text-xs leading-5 text-slate-600 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {children && (
        <div className="flex flex-wrap items-center gap-2">{children}</div>
      )}
      </div>
    </div>
  );
}