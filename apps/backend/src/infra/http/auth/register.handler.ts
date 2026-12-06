import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import type { RegisterParticipantUseCase } from "@/usecase/auth/register-participant.usecase";
import { buildSessionCookieHeader } from "@/infra/http/cookies";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const bodySchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(1),
});

export class RegisterHandler {
  constructor(
    private readonly registerParticipant: RegisterParticipantUseCase,
    private readonly sessionCookieName: string,
    private readonly sessionTtlMs: number,
  ) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`invalid register body: ${parsed.error.message}`);
    }

    const output = await this.registerParticipant.execute(parsed.data);

    return {
      status: 201,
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
