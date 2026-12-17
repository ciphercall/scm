function SkeletonBlock({ className = "" }) {
  return (
    <div
      className={`animate-pulse rounded-xl bg-slate-200/80 dark:bg-slate-800/80 ${className}`}
      aria-hidden="true"
    />
  );
}

function FormSkeleton() {
  return (
    <section className="rounded-[28px] border border-slate-200/80 bg-slate-50/95 p-4 shadow-sm dark:border-slate-700/80 dark:bg-slate-900/90">
      <SkeletonBlock className="h-5 w-36" />
      <SkeletonBlock className="mt-4 h-8 w-64" />
      <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <SkeletonBlock key={index} className="h-10 w-full" />
        ))}
      </div>
      <div className="mt-6 space-y-3">
        {Array.from({ length: 3 }).map((_, index) => (
          <SkeletonBlock key={index} className="h-24 w-full" />
        ))}
      </div>
    </section>
  );
}

function HubSkeleton({ cardCount = 6 }) {
  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      {Array.from({ length: cardCount }).map((_, index) => (
        <div
          key={index}
          className="rounded-3xl border border-slate-200 bg-white px-4 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
        >
          <SkeletonBlock className="h-3 w-24" />
          <SkeletonBlock className="mt-3 h-8 w-16" />
          <SkeletonBlock className="mt-2 h-3 w-full" />
        </div>
      ))}
    </section>
  );
}

function TableSkeleton({ cardCount = 5 }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        {Array.from({ length: cardCount }).map((_, index) => (
          <div
            key={index}
            className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-950/70"
          >
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="mt-3 h-8 w-12" />
          </div>
        ))}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-950/70">
        <SkeletonBlock className="h-10 w-full" />
        <div className="mt-3 space-y-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <SkeletonBlock key={index} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </>
  );
}

export default function ScmPageSkeleton({ variant = "form", cardCount }) {
  if (variant === "hub") {
    return <HubSkeleton cardCount={cardCount} />;
  }

  if (variant === "table") {
    return <TableSkeleton cardCount={cardCount} />;
  }

  return <FormSkeleton />;
}
