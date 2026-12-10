import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { AppError, ValidationError } from "@/lib/errors";

export function createRequestId(): string {
  return randomUUID();
}

export function apiSuccess<T>(data: T, status = 200, requestId = createRequestId()) {
  return NextResponse.json(
    {
      success: true,
      data,
      request_id: requestId
    },
    { status, headers: { "x-request-id": requestId } }
  );
}

export function apiError(err: unknown, requestId = createRequestId()) {
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message
    }));
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "The submitted record contains invalid fields.",
          details
        },
        request_id: requestId
      },
      { status: 400, headers: { "x-request-id": requestId } }
    );
  }

  if (err instanceof AppError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          details: err.details ?? []
        },
        request_id: requestId
      },
      { status: err.statusCode, headers: { "x-request-id": requestId } }
    );
  }

  console.error(`[API Error] request_id=${requestId}`, err);
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected internal error occurred.",
        details: []
      },
      request_id: requestId
    },
    { status: 500, headers: { "x-request-id": requestId } }
  );
}

export async function parseJsonBody(request: Request): Promise<unknown> {
  const maxBytes = Number(process.env.AGENT_API_MAX_BODY_BYTES || 1_048_576);
  const contentLength = request.headers.get("content-length");
  if (contentLength && Number(contentLength) > maxBytes) {
    throw new ValidationError(`Request body exceeds maximum size of ${maxBytes} bytes.`);
  }

  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new ValidationError(`Request body exceeds maximum size of ${maxBytes} bytes.`);
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new ValidationError("Request body must be valid JSON.");
  }
}
