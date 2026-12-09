import { toPartnerHttpResponse } from "@/infra/http/error-handler";
import type { ListPartnerEventsHandler } from "./list-partner-events.handler";
import type { PurchaseTicketForPartnerHandler } from "./purchase-ticket-for-partner.handler";
import type { GetPartnerTicketHandler } from "./get-partner-ticket.handler";
import type { HttpRoute } from "@/infra/http/types";

export type PartnerHttpDeps = {
  listPartnerEventsHandler: ListPartnerEventsHandler;
  purchaseTicketForPartnerHandler: PurchaseTicketForPartnerHandler;
  getPartnerTicketHandler: GetPartnerTicketHandler;
};

export const partnerRoutes = (deps: PartnerHttpDeps): HttpRoute[] => [
  {
    method: "GET",
    path: "/api/partner/events",
    handler: deps.listPartnerEventsHandler,
    mapError: toPartnerHttpResponse,
  },
  {
    method: "POST",
    path: "/api/partner/events/:eventId/purchases",
    handler: deps.purchaseTicketForPartnerHandler,
    mapError: toPartnerHttpResponse,
  },
  {
    method: "GET",
    path: "/api/partner/tickets/:ticketId",
    handler: deps.getPartnerTicketHandler,
    mapError: toPartnerHttpResponse,
  },
];
