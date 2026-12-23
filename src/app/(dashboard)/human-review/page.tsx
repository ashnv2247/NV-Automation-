import { Suspense } from "react";
import { HumanReviewOverview } from "@/components/human-review/batches-overview";

export default function HumanReviewPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading Human Review...</div>}>
      <HumanReviewOverview />
    </Suspense>
  );
}
