import { OperationStageScreen } from "@/components/canonical/operation-stage-screen";

export default function PublishingOperationPage() {
  return (
    <OperationStageScreen
      stage="publishing"
      heading="Stage 3: Publishing"
      subheading="Publish ready records to Neighbourhood Voice and track live publication URLs."
    />
  );
}
