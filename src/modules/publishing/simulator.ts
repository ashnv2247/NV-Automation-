import { getEnrichedPublicationJob } from "./publishing.service";

export interface SimulatorPublishResult {
  simulated: true;
  simulator_notice: string;
  external_record_id: string;
  published_url: string;
  published_at: string;
  execution_notes: string;
}

/**
 * DEVELOPMENT-ONLY DESTINATION SIMULATOR
 * Used to test W04B claims, dependency ordering, and outcome reporting
 * when live Neighbourhood Voice website credentials/API are not connected.
 * Never represents a real production publication.
 */
export function simulateNeighbourhoodVoicePublish(jobId: string): SimulatorPublishResult {
  const enriched = getEnrichedPublicationJob(jobId);
  const existingExternalId = enriched.external_mapping?.external_record_id;
  const externalId = existingExternalId ?? `nv-sim-${enriched.content_type}-${jobId.slice(0, 8)}`;
  const slug =
    (enriched.content && "slug" in enriched.content ? String(enriched.content.slug) : null) ??
    jobId.slice(0, 8);
  const pathPrefix =
    enriched.content_type === "business"
      ? "business"
      : enriched.content_type === "offer"
        ? "deals"
        : "events";

  return {
    simulated: true,
    simulator_notice: "DEVELOPMENT SIMULATOR ONLY — NOT A PRODUCTION PUBLICATION",
    external_record_id: externalId,
    published_url: `https://simulator.neighbourhoodvoice.example/${pathPrefix}/${slug}`,
    published_at: new Date().toISOString(),
    execution_notes: `[DEV SIMULATOR] Simulated ${enriched.job.operation_type} for ${enriched.content_type} "${enriched.title}".`
  };
}
