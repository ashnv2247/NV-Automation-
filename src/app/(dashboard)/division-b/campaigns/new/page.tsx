import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CampaignForm } from "@/components/division-b/campaign-form";

export default function NewCampaignPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <Link href="/division-b/campaigns" className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to campaigns
        </Link>
        <h1 className="font-editorial mt-2 text-3xl font-medium">New Campaign</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Define requirements once. Each run saves an immutable snapshot for Harper or Olivia.
        </p>
      </div>
      <CampaignForm mode="create" />
    </div>
  );
}
