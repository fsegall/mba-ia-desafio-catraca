import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import type { ApiKeyGuard } from "@/infra/http/middleware/api-key.guard";
import type { PurchaseTicketUseCase } from "@/usecase/ticket/purchase-ticket.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const EVENT_ID_PREFIX = "evt_";
const TICKET_ID_PREFIX = "tkt_";

const bodySchema = z.object({
  buyerEmail: z.string().email(),
  cardNumber: z.string(),
});

/**
 * Compra pela API de parceiros (F09) — reaproveita PurchaseTicketUseCase de
 * F04 sem alterá-lo (mesma regra de concorrência/ocupação), com
 * participantId nulo. Ver spec.md F09 seção 2/3 e contract.md API-PURCHASE-*.
 */
export class PurchaseTicketForPartnerHandler {
  constructor(
    private readonly apiKeyGuard: ApiKeyGuard,
    private readonly purchaseTicket: PurchaseTicketUseCase,
  ) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    this.apiKeyGuard.ensureAuthorized(req);

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`invalid partner purchase body: ${parsed.error.message}`);
    }

    const rawEventId = stripPrefix(req.params["eventId"] ?? "", EVENT_ID_PREFIX);
    const output = await this.purchaseTicket.execute({
      eventId: rawEventId,
      cardNumber: parsed.data.cardNumber,
      buyerEmail: parsed.data.buyerEmail,
      participantId: null,
    });

    return {
      status: 202,
      body: { ticketId: `${TICKET_ID_PREFIX}${output.ticketId}`, code: output.code, status: output.status },
    };
  }
}

function stripPrefix(value: string, prefix: string): string {
  return value.startsWith(prefix) ? value.slice(prefix.length) : value;
}
