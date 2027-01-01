"use client";

import { use } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { CampaignForm } from "@/components/division-b/campaign-form";
import { DivBErrorBanner, divBFetch } from "@/components/division-b/shared";
import type { DivBCampaignRecord } from "@/types/division-b";

export default function EditCampaignPage({
  params
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = use(params);
  const { data, isLoading, error, refetch } = useQuery<{ campaign: DivBCampaignRecord }>({
    queryKey: ["divb-campaign", campaignId],
    queryFn: () => divBFetch(`/api/ops/division-b/campaigns/${campaignId}`)
  });

  if (isLoading) return <div className="h-64 animate-pulse rounded-2xl border bg-card" />;
  if (error || !data) {
    return <DivBErrorBanner message={error instanceof Error ? error.message : "Campaign not found."} onRetry={() => void refetch()} />;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href={`/division-b/campaigns/${campaignId}`} className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to campaign
        </Link>
        <h1 className="font-editorial mt-2 text-3xl font-medium">Edit Campaign</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Changes apply to future runs only. Existing runs keep their immutable snapshot.
        </p>
      </div>
      <CampaignForm mode="edit" initial={data.campaign} />
    </div>
  );
}
