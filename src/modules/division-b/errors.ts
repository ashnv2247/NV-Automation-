import { AppError, ConflictError, ForbiddenError, NotFoundError } from "@/lib/errors";

export function mapDivisionBDbError(err: { code?: string; message?: string; hint?: string } | null): AppError {
  if (!err) return new AppError("DB_ERROR", "Unknown database error.", 500);
  const code = err.code ?? "";
  const message = err.message ?? "Database operation failed.";

  if (code === "PGRST106" || message.includes("Invalid schema: social_media")) {
    return new AppError(
      "SCHEMA_NOT_EXPOSED",
      "The social_media schema is not exposed yet. Apply migrations 0014–0016 and expose social_media in Supabase Data API settings.",
      503
    );
  }
  if (code === "42P01" || message.includes("does not exist")) {
    return new AppError(
      "SCHEMA_NOT_MIGRATED",
      "Division B database tables are not migrated yet. Apply migrations 0014–0016 before using Division B.",
      503
    );
  }
  if (code === "42501" || message.startsWith("UNAUTHORIZED:")) {
    return new ForbiddenError(message.replace(/^UNAUTHORIZED:\s*/, ""));
  }
  if (code === "P0002" || message.toLowerCase().includes("not found")) {
    return new NotFoundError(message);
  }
  if (
    code === "40001" ||
    code === "40900" ||
    code === "23505" ||
    message.startsWith("STALE_VERSION:") ||
    message.startsWith("STALE_CLAIM:")
  ) {
    return new ConflictError(message.replace(/^(STALE_VERSION|STALE_CLAIM):\s*/, ""), code || "CONFLICT");
  }
  if (code === "22023" || code === "23514") {
    return new AppError("VALIDATION_ERROR", message, 400);
  }
  return new AppError("DB_ERROR", message, 500);
}
