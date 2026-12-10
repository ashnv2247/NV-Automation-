"use client";

import { useState } from "react";
import { CanonicalGridPage } from "@/components/canonical/canonical-grid-page";
import { CanonicalContentType, WorkflowStage } from "@/modules/canonical/workflow";

export function OperationStageScreen({
  stage,
  heading,
  subheading
}: {
  stage: WorkflowStage;
  heading: string;
  subheading: string;
}) {
  const [type, setType] = useState<CanonicalContentType>("event");

  return (
    <CanonicalGridPage
      type={type}
      fixedStage={stage}
      heading={heading}
      subheading={subheading}
      onTypeChange={setType}
    />
  );
}
