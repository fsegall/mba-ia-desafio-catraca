import type { PurchaseTicketHandler } from "./purchase-ticket.handler";
import type { CheckInTicketHandler } from "./check-in-ticket.handler";
import type { ListMyTicketsHandler } from "./list-my-tickets.handler";
import type { HttpRoute } from "@/infra/http/types";

export type TicketHttpDeps = {
  purchaseTicketHandler: PurchaseTicketHandler;
  checkInTicketHandler: CheckInTicketHandler;
  listMyTicketsHandler: ListMyTicketsHandler;
};

export const ticketRoutes = (deps: TicketHttpDeps): HttpRoute[] => [
  { method: "POST", path: "/events/:id/purchases", handler: deps.purchaseTicketHandler },
  { method: "POST", path: "/events/:id/checkin", handler: deps.checkInTicketHandler },
  { method: "GET", path: "/tickets/mine", handler: deps.listMyTicketsHandler },
];
