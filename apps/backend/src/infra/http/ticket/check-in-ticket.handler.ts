import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import { requireOrganizer } from "@/infra/http/middleware/require-organizer";
import type { CheckInTicketUseCase } from "@/usecase/ticket/check-in-ticket.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const bodySchema = z.object({
  code: z.string().min(1),
});

export class CheckInTicketHandler {
  constructor(private readonly checkInTicket: CheckInTicketUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const organizer = requireOrganizer(req);

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`invalid check-in body: ${parsed.error.message}`);
    }

    const output = await this.checkInTicket.execute({
      eventId: req.params["id"] ?? "",
      organizerId: organizer.id,
      code: parsed.data.code,
    });

    return { status: 200, body: { result: output.result } };
  }
}
