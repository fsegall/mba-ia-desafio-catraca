import { UnauthenticatedError } from "@/domain/_shared/errors";
import { currentUser } from "@/infra/http/middleware/auth";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

export class GetMeHandler {
  handle(req: HttpRequest): Promise<HttpResponse> {
    const user = currentUser(req);
    if (!user) {
      throw new UnauthenticatedError("UNAUTHENTICATED", "no active session");
    }

    return Promise.resolve({ status: 200, body: { user } });
  }
}
