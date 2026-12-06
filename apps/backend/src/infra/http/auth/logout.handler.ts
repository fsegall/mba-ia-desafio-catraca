import type { LogoutUseCase } from "@/usecase/auth/logout.usecase";
import { buildClearSessionCookieHeader, parseCookie } from "@/infra/http/cookies";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

export class LogoutHandler {
  constructor(
    private readonly logout: LogoutUseCase,
    private readonly sessionCookieName: string,
  ) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const token = parseCookie(req.headers["cookie"], this.sessionCookieName);
    if (token) {
      await this.logout.execute({ token });
    }

    return {
      status: 204,
      headers: { "Set-Cookie": buildClearSessionCookieHeader(this.sessionCookieName) },
    };
  }
}
