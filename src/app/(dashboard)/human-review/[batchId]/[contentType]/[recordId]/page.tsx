import { FullScreenReview } from "@/components/human-review/full-screen-review";

export default async function HumanReviewRecordPage({
  params
}: {
  params: Promise<{ batchId: string; contentType: string; recordId: string }>;
}) {
  const { batchId, contentType, recordId } = await params;
  return <FullScreenReview batchId={batchId} contentType={contentType} recordId={recordId} />;
}
