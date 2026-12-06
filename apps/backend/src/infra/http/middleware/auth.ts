import type { AuthenticatedUser, HttpRequest } from "@/infra/http/types";

export function currentUser(req: HttpRequest): AuthenticatedUser | undefined {
  return req.user;
}
