import type { ApiKeyGuard } from "@/infra/http/middleware/api-key.guard";
import type { GetTicketForPartnerUseCase } from "@/usecase/ticket/get-ticket-for-partner.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const TICKET_ID_PREFIX = "tkt_";

export class GetPartnerTicketHandler {
  constructor(
    private readonly apiKeyGuard: ApiKeyGuard,
    private readonly getTicketForPartner: GetTicketForPartnerUseCase,
  ) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    this.apiKeyGuard.ensureAuthorized(req);

    const rawTicketId = stripPrefix(req.params["ticketId"] ?? "", TICKET_ID_PREFIX);
    const output = await this.getTicketForPartner.execute({ ticketId: rawTicketId });

    return { status: 200, body: output };
  }
}

function stripPrefix(value: string, prefix: string): string {
  return value.startsWith(prefix) ? value.slice(prefix.length) : value;
}
