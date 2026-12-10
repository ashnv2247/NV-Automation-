import { NextResponse } from "next/server";

export async function GET() {
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "Centralized AI Agent Operations Platform API",
      version: "1.0.0",
      description:
        "Versioned REST API for external Muse agents (W01 Research Agent & W04B Website Publishing Agent)."
    },
    servers: [{ url: "/api/v1" }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "Scoped machine API credential generated in Agents > Credentials."
        }
      }
    },
    security: [{ BearerAuth: [] }],
    paths: {
      "/health": { get: { summary: "Health check" } },
      "/agents/me": { get: { summary: "Get authenticated agent identity" } },
      "/agents/me/capabilities": { get: { summary: "Get assigned permissions" } },
      "/agents/me/instructions": { get: { summary: "Get workflow operational instructions" } },
      "/agents/me/activity": { get: { summary: "Get recent runs and audit activity" } },
      "/events": {
        get: { summary: "List events" },
        post: { summary: "Create an event submission" }
      },
      "/events/{id}": { get: { summary: "Get event details" } },
      "/events/{id}/revisions": { post: { summary: "Submit a new event revision" } },
      "/businesses": {
        get: { summary: "List business profiles" },
        post: { summary: "Create a business profile submission" }
      },
      "/businesses/{id}": { get: { summary: "Get business profile details" } },
      "/businesses/{id}/revisions": { post: { summary: "Submit a new business revision" } },
      "/offers": {
        get: { summary: "List business offers" },
        post: { summary: "Create an offer associated with a business" }
      },
      "/offers/{id}": { get: { summary: "Get offer details" } },
      "/offers/{id}/revisions": { post: { summary: "Submit a new offer revision" } },
      "/duplicates/check": { post: { summary: "Check for duplicate businesses, events, or offers" } },
      "/content/{id}/reviews": { get: { summary: "Retrieve human review feedback" } },
      "/content/{id}/submit": { post: { summary: "Submit a draft record for review" } },
      "/submissions/batch": { post: { summary: "Submit a batch of researched records" } },
      "/media/uploads": { post: { summary: "Initiate a signed media upload" } },
      "/media/uploads/{id}/complete": { post: { summary: "Complete a media upload" } },
      "/media/{id}": { get: { summary: "Get media metadata and signed download URL" } },
      "/publications/jobs": { get: { summary: "List eligible publication jobs" } },
      "/publications/jobs/{id}": { get: { summary: "Get normalized publication job payload" } },
      "/publications/jobs/{id}/claim": { post: { summary: "Atomically claim a publication job" } },
      "/publications/jobs/{id}/heartbeat": { post: { summary: "Extend claim lease" } },
      "/publications/jobs/{id}/start": { post: { summary: "Mark publication attempt started" } },
      "/publications/jobs/{id}/complete": { post: { summary: "Report successful publication" } },
      "/publications/jobs/{id}/fail": { post: { summary: "Report failed or ambiguous publication" } },
      "/runs/start": { post: { summary: "Start an execution run" } },
      "/runs/{id}/progress": { post: { summary: "Update execution run progress" } },
      "/runs/{id}/complete": { post: { summary: "Complete an execution run" } },
      "/runs/{id}/fail": { post: { summary: "Fail an execution run" } }
    }
  };

  return NextResponse.json(spec);
}
