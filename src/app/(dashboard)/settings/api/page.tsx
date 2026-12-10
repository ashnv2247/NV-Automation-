import Link from "next/link";

export default function ApiDocsSettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">API Documentation</h1>
        <p className="text-sm text-muted-foreground">
          Versioned REST API v1 contract for Muse Research (W01) and Publishing (W04B) agents.
        </p>
      </div>

      <div className="rounded-lg border bg-card p-5 space-y-3 text-sm">
        <p>
          OpenAPI 3.1 specification:{" "}
          <Link href="/api/v1/openapi.json" className="text-primary font-mono hover:underline">
            /api/v1/openapi.json
          </Link>
        </p>
        <p className="text-xs text-muted-foreground">
          All external agent requests must include <code>Authorization: Bearer &lt;agent_api_key&gt;</code>.
        </p>
        <pre className="rounded-md bg-muted p-4 text-xs overflow-x-auto">
{`# 1. Check agent identity & instructions
curl -H "Authorization: Bearer nvops_..." http://localhost:3000/api/v1/agents/me/instructions

# 2. Check duplicates before creating
curl -X POST -H "Authorization: Bearer nvops_..." -H "Content-Type: application/json" \\
  -d '{"content_type":"business","title":"Cedar & Bean Roasters"}' \\
  http://localhost:3000/api/v1/duplicates/check

# 3. Claim an eligible publication job (W04B)
curl -X POST -H "Authorization: Bearer nvops_..." \\
  http://localhost:3000/api/v1/publications/jobs/<job_id>/claim`}
        </pre>
      </div>
    </div>
  );
}
