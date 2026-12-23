import { Suspense } from "react";
import { BatchWorkspace } from "@/components/human-review/batch-workspace";

export default async function HumanReviewBatchPage({
  params
}: {
  params: Promise<{ batchId: string }>;
}) {
  const { batchId } = await params;
  return (
    <Suspense fallback={<div className="p-8 text-sm text-muted-foreground">Loading review batch...</div>}>
      <BatchWorkspace batchId={batchId} />
    </Suspense>
  );
}
