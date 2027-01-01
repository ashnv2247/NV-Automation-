import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CampaignForm } from "@/components/division-b/campaign-form";

export default function NewCampaignPage() {
  return (
    <div className="mx-auto max-w-[1280px] space-y-6">
      <div>
        <Link
          href="/social-media/campaigns"
          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#42604C] hover:text-[#173F2D]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to campaigns
        </Link>
        <h1 className="hive-serif mt-2 text-[clamp(1.9rem,2.6vw,2.35rem)] font-bold tracking-[-0.02em] text-[#212A24]">
          Create a campaign
        </h1>
        <p className="mt-1 text-[14px] text-[#667069]">
          Define what your AI team should create for each campaign run.
        </p>
      </div>
      <CampaignForm mode="create" />
    </div>
  );
}
