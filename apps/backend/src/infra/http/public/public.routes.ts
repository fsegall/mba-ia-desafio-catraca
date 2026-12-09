import type { ListStorefrontEventsHandler } from "./list-storefront-events.handler";
import type { GetStorefrontEventHandler } from "./get-storefront-event.handler";
import type { HttpRoute } from "@/infra/http/types";

export type PublicHttpDeps = {
  listStorefrontEventsHandler: ListStorefrontEventsHandler;
  getStorefrontEventHandler: GetStorefrontEventHandler;
};

export const publicRoutes = (deps: PublicHttpDeps): HttpRoute[] => [
  { method: "GET", path: "/public/events", handler: deps.listStorefrontEventsHandler },
  { method: "GET", path: "/public/events/:id", handler: deps.getStorefrontEventHandler },
];
