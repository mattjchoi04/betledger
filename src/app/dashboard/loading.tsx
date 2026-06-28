function S({ className }: { className?: string }) {
  return <div className={`shimmer rounded-sm ${className ?? ""}`} />;
}

export default function DashboardLoading() {
  return (
    <div className="px-6 py-5 flex flex-col gap-5 min-h-screen">
      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <S key={i} className="h-[76px]" />
        ))}
      </div>

      {/* Main two-column */}
      <div className="flex flex-col lg:flex-row gap-4 flex-1">
        {/* Left — recent bets skeleton */}
        <div className="flex-[65] flex flex-col gap-2">
          <S className="h-5 w-28" />
          <div className="border border-border-subtle rounded-sm overflow-hidden">
            <S className="h-9 w-full rounded-none" />
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <S key={i} className="h-12 w-full rounded-none border-t border-border-subtle" />
            ))}
          </div>
        </div>

        {/* Right — charts skeleton */}
        <div className="flex-[35] flex flex-col gap-4">
          <S className="h-[160px]" />
          <S className="h-[120px]" />
          <S className="h-[140px]" />
          <S className="h-[120px]" />
        </div>
      </div>
    </div>
  );
}
