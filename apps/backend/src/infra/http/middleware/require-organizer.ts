import { ForbiddenError, UnauthenticatedError } from "@/domain/_shared/errors";
import type { AuthenticatedUser, HttpRequest } from "@/infra/http/types";
import { currentUser } from "./auth";

export function requireOrganizer(req: HttpRequest): AuthenticatedUser {
  const user = currentUser(req);
  if (!user) {
    throw new UnauthenticatedError("UNAUTHENTICATED", "no active session");
  }
  if (user.role !== "organizer") {
    throw new ForbiddenError("FORBIDDEN", `role "${user.role}" cannot access an organizer-only route`);
  }
  return user;
}
