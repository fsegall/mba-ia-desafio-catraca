import Fastify, {
  type FastifyInstance,
  type FastifyReply,
  type FastifyRequest,
} from "fastify";
import cors from "@fastify/cors";
import { toHttpResponse } from "./error-handler";
import { parseCookie } from "./cookies";
import type { AuthenticatedUser, HttpMethod, HttpRequest, HttpResponse, HttpRoute } from "./types";

export type ResolveSessionUser = (token: string) => Promise<AuthenticatedUser | null>;

type BuildFastifyServerInput = {
  routes: HttpRoute[];
  logger: { level: "debug" | "info" | "warn" | "error" };
  sessionCookieName?: string;
  resolveSessionUser?: ResolveSessionUser;
  corsOrigin?: string;
};

export function buildFastifyServer(input: BuildFastifyServerInput): FastifyInstance {
  const app = Fastify({ logger: input.logger });
  if (input.corsOrigin) {
    // @fastify/cors's own default ("GET,HEAD,POST") silently blocks PATCH/PUT/DELETE
    // preflights; list every method this API uses instead of trusting that default.
    void app.register(cors, {
      origin: input.corsOrigin,
      credentials: true,
      methods: ["GET", "HEAD", "POST", "PATCH", "PUT", "DELETE"],
    });
  }
  registerErrorHandler(app);
  registerRoutes(app, input);
  return app;
}

function registerRoutes(app: FastifyInstance, input: BuildFastifyServerInput): void {
  for (const route of input.routes) {
    app.route({
      method: route.method,
      url: route.path,
      handler: async (request, reply) => handleRoute(route, request, reply, input),
    });
  }
}

function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    request.log.error({ err: error }, "request failed");
    const response = toHttpResponse(error);
    void reply.status(response.status).send(response.body);
  });
}

async function handleRoute(
  route: HttpRoute,
  request: FastifyRequest,
  reply: FastifyReply,
  input: BuildFastifyServerInput,
): Promise<unknown> {
  const httpRequest = await toHttpRequest(route.method, request, input);

  if (!route.mapError) {
    const response = await route.handler.handle(httpRequest);
    return sendResponse(reply, response);
  }

  try {
    const response = await route.handler.handle(httpRequest);
    return sendResponse(reply, response);
  } catch (error) {
    // Rota com vocabulário de erro próprio (ex.: API de parceiros, F09) —
    // traduz aqui em vez de deixar o setErrorHandler global aplicar o
    // mapeamento {code,message} genérico. Ver HttpRoute.mapError.
    return sendResponse(reply, route.mapError(error));
  }
}

function sendResponse(reply: FastifyReply, response: HttpResponse): unknown {
  void reply.status(response.status);
  setHeaders(reply, response.headers);
  return response.body ?? null;
}

async function toHttpRequest(
  method: HttpMethod,
  request: FastifyRequest,
  input: BuildFastifyServerInput,
): Promise<HttpRequest> {
  const httpRequest: HttpRequest = {
    method,
    path: request.url,
    params: toStringRecord(request.params),
    query: toQueryRecord(request.query),
    body: request.body,
    headers: request.headers,
  };

  if (input.sessionCookieName && input.resolveSessionUser) {
    const token = parseCookie(request.headers.cookie, input.sessionCookieName);
    if (token) {
      const user = await input.resolveSessionUser(token);
      if (user) httpRequest.user = user;
    }
  }

  return httpRequest;
}

function toStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") return {};
  return value as Record<string, string>;
}

function toQueryRecord(value: unknown): Record<string, string | string[] | undefined> {
  if (!value || typeof value !== "object") return {};
  return value as Record<string, string | string[] | undefined>;
}

function setHeaders(reply: FastifyReply, headers: Record<string, string> | undefined): void {
  if (!headers) return;
  for (const [key, value] of Object.entries(headers)) void reply.header(key, value);
}
