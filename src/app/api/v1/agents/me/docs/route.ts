import fs from "node:fs/promises";
import path from "node:path";
import { apiError, createRequestId } from "@/lib/api/response";
import { authenticateAgentFromRequest } from "@/modules/auth/auth.service";

export async function GET(request: Request) {
  const requestId = createRequestId();
  try {
    await authenticateAgentFromRequest(request);
    const mdPath = path.join(process.cwd(), "AGENT.md");
    const markdown = await fs.readFile(mdPath, "utf8");
    return new Response(markdown, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "X-Request-Id": requestId
      }
    });
  } catch (err) {
    return apiError(err, requestId);
  }
}
