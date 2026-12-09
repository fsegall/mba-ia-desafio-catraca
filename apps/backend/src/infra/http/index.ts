import { helloRoutes, type HelloHttpDeps } from "./hello/hello.routes";
import { healthRoutes, type HealthHttpDeps } from "./health/health.routes";
import { authRoutes, type AuthHttpDeps } from "./auth/auth.routes";
import { eventRoutes, type EventHttpDeps } from "./event/event.routes";
import { ticketRoutes, type TicketHttpDeps } from "./ticket/ticket.routes";
import { publicRoutes, type PublicHttpDeps } from "./public/public.routes";
import { partnerRoutes, type PartnerHttpDeps } from "./partner/partner.routes";
import type { HttpRoute } from "./types";

export type HttpDeps = HelloHttpDeps &
  HealthHttpDeps &
  AuthHttpDeps &
  EventHttpDeps &
  TicketHttpDeps &
  PublicHttpDeps &
  PartnerHttpDeps;

export const buildHttpRoutes = (deps: HttpDeps): HttpRoute[] => [
  ...healthRoutes(deps),
  ...helloRoutes(deps),
  ...authRoutes(deps),
  ...eventRoutes(deps),
  ...ticketRoutes(deps),
  ...publicRoutes(deps),
  ...partnerRoutes(deps),
];
