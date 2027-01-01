export default function DashboardLoading() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading page"
      className="min-h-full space-y-6 px-6 py-6 sm:px-8"
    >
      <div className="h-[116px] w-full animate-pulse rounded-[5px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-deep)]/65" />
      <div className="flex items-center justify-between gap-4 border-b border-[var(--hive-rule-soft)] pb-4">
        <div className="h-8 w-56 animate-pulse rounded bg-[var(--hive-paper-deep)]" />
        <div className="h-9 w-32 animate-pulse rounded-[5px] bg-[var(--hive-paper-deep)]" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-[5px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)]"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-[5px] border border-[var(--hive-rule-soft)] bg-[var(--hive-paper-light)]" />
    </div>
  );
}
