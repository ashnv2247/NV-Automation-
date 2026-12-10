import { ForbiddenError } from "@/lib/errors";
import { AuthenticatedActor, PermissionKey } from "@/types/domain";

export function hasPermission(actor: AuthenticatedActor, permission: PermissionKey): boolean {
  return actor.permissions.includes(permission);
}

export function requirePermission(actor: AuthenticatedActor, permission: PermissionKey, customMessage?: string): void {
  if (!hasPermission(actor, permission)) {
    throw new ForbiddenError(
      customMessage ?? `Actor lacks required permission: ${permission}`,
      "INSUFFICIENT_PERMISSIONS"
    );
  }
}

export function requireHumanActor(actor: AuthenticatedActor): Extract<AuthenticatedActor, { type: "human" }> {
  if (actor.type !== "human") {
    throw new ForbiddenError("This action requires an authenticated human operator.", "HUMAN_ONLY");
  }
  return actor;
}
