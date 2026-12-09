import { UnauthenticatedError } from "@/domain/_shared/errors";
import type { HttpRequest } from "@/infra/http/types";

/**
 * Guard da API de parceiros (F09) — chave fixa de configuração, verificada
 * via cabeçalho X-Api-Key, antes de qualquer outra validação das três rotas.
 * Deliberadamente separado do middleware de sessão (auth.ts/require-*): a
 * chave de parceiro não é uma conta, é um valor fixo (ver contract.md F09).
 */
export class ApiKeyGuard {
  constructor(private readonly expectedApiKey: string) {}

  ensureAuthorized(req: HttpRequest): void {
    const provided = req.headers["x-api-key"];
    if (provided !== this.expectedApiKey) {
      throw new UnauthenticatedError("UNAUTHORIZED", "missing or invalid X-Api-Key header");
    }
  }
}
