"use client";

import Link from "next/link";
import { use } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";

export default function PublicationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, isLoading } = useQuery({
    queryKey: ["ops-publishing"],
    queryFn: async () => {
      const res = await fetch("/api/ops/publishing");
      const json = await res.json();
      return json.data as { jobs: Array<{ job: Record<string, unknown>; title: string; content_type: string; attempts: Array<Record<string, unknown>>; external_mapping: Record<string, unknown> | null }> };
    }
  });

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading job details...</div>;
  const entry = data?.jobs.find((j) => j.job.id === id);
  if (!entry) return <div className="p-6 text-sm text-rose-600">Publication job not found.</div>;

  return (
    <div className="space-y-6">
      <Link href="/publishing" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Website Publishing</span>
      </Link>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">{entry.title}</h1>
          <p className="text-xs text-muted-foreground capitalize">
            {entry.content_type} • Operation: {String(entry.job.operation_type)}
          </p>
        </div>
        <StatusBadge status={String(entry.job.status)} />
      </div>

      <div className="rounded-lg border bg-card p-4 space-y-2">
        <h2 className="text-sm font-semibold">Attempt History ({entry.attempts.length})</h2>
        {entry.attempts.length === 0 ? (
          <p className="text-xs text-muted-foreground">No publication attempts recorded yet.</p>
        ) : (
          entry.attempts.map((a) => (
            <div key={String(a.id)} className="rounded-md border p-3 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="font-medium">Attempt #{String(a.attempt_number)}</span>
                <StatusBadge status={String(a.status)} />
              </div>
              {Boolean(a.error_message) && <p className="text-rose-600">{String(a.error_message)}</p>}
              {Boolean(a.execution_notes) && <p className="text-muted-foreground">{String(a.execution_notes)}</p>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
