import type { UserRole } from "@/domain/user/user.entity";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type AuthenticatedUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
};

export type HttpRequest = {
  method: HttpMethod;
  path: string;
  params: Record<string, string>;
  query: Record<string, string | string[] | undefined>;
  body: unknown;
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
};

export type HttpResponse = {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
};

export type HttpRoute = {
  method: HttpMethod;
  path: string;
  handler: { handle(req: HttpRequest): Promise<HttpResponse> };
  /**
   * Opt-in: traduz um erro lançado pelo handler para um HttpResponse próprio,
   * em vez do mapeamento genérico {code,message} de infra/http/error-handler.ts.
   * Usado pela API de parceiros (F09), que tem um vocabulário de erro externo
   * fixo ({ error: "<slug>" }) — ver toPartnerHttpResponse.
   */
  mapError?: (error: unknown) => HttpResponse;
};
