import type { StorefrontUseCase } from "@/usecase/storefront/storefront.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

// Sem guard de sessão — vitrine pública, ver spec F03 Decisão 1.
export class ListStorefrontEventsHandler {
  constructor(private readonly storefront: StorefrontUseCase) {}

  async handle(_req: HttpRequest): Promise<HttpResponse> {
    const output = await this.storefront.execute({});
    return { status: 200, body: { events: output.events } };
  }
}
