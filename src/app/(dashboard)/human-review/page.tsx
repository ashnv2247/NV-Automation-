import { Suspense } from "react";
import { UnifiedHumanReview } from "@/components/division-b/unified-human-review";

export default function HumanReviewPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading Human Review...</div>}>
      <UnifiedHumanReview />
    </Suspense>
  );
}
