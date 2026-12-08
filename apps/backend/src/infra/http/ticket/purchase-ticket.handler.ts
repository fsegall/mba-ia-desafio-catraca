import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import { requireParticipant } from "@/infra/http/middleware/require-participant";
import type { PurchaseTicketUseCase } from "@/usecase/ticket/purchase-ticket.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const bodySchema = z.object({
  cardNumber: z.string(),
});

export class PurchaseTicketHandler {
  constructor(private readonly purchaseTicket: PurchaseTicketUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const participant = requireParticipant(req);

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`invalid purchase body: ${parsed.error.message}`);
    }

    const output = await this.purchaseTicket.execute({
      eventId: req.params["id"] ?? "",
      cardNumber: parsed.data.cardNumber,
      participantId: participant.id,
    });

    return {
      status: 202,
      body: { ticket: { id: output.ticketId, code: output.code, status: output.status } },
    };
  }
}
