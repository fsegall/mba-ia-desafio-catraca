import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import type { LoginUseCase } from "@/usecase/auth/login.usecase";
import { buildSessionCookieHeader } from "@/infra/http/cookies";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const bodySchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export class LoginHandler {
  constructor(
    private readonly login: LoginUseCase,
    private readonly sessionCookieName: string,
    private readonly sessionTtlMs: number,
  ) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`invalid login body: ${parsed.error.message}`);
    }

    const output = await this.login.execute(parsed.data);

    return {
      status: 200,
      body: { user: output.user },
      headers: {
        "Set-Cookie": buildSessionCookieHeader(
          this.sessionCookieName,
          output.session.token,
          Math.floor(this.sessionTtlMs / 1000),
        ),
      },
    };
  }
}
