import type { ApiKeyGuard } from "@/infra/http/middleware/api-key.guard";
import type { GetSellableEventsForPartnerUseCase } from "@/usecase/event/get-sellable-events-for-partner.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

export class ListPartnerEventsHandler {
  constructor(
    private readonly apiKeyGuard: ApiKeyGuard,
    private readonly getSellableEventsForPartner: GetSellableEventsForPartnerUseCase,
  ) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    this.apiKeyGuard.ensureAuthorized(req);

    const output = await this.getSellableEventsForPartner.execute();
    return { status: 200, body: output.events };
  }
}
