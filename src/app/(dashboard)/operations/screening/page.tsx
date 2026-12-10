import { OperationStageScreen } from "@/components/canonical/operation-stage-screen";

export default function ScreeningOperationPage() {
  return (
    <OperationStageScreen
      stage="screening"
      heading="Stage 1: Screening"
      subheading="Review incoming submissions, approve valid records, or reject duplicates and off-scope items."
    />
  );
}
