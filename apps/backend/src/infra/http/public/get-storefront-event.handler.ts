import type { StorefrontDetailUseCase } from "@/usecase/storefront/storefront-detail.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

// Sem guard de sessão — vitrine pública, ver spec F03 Decisão 1.
export class GetStorefrontEventHandler {
  constructor(private readonly storefrontDetail: StorefrontDetailUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const output = await this.storefrontDetail.execute({ eventId: req.params["id"] ?? "" });
    return { status: 200, body: { event: output.event } };
  }
}
