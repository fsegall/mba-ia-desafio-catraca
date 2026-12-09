import type { CreateEventHandler } from "./create-event.handler";
import type { EditEventHandler } from "./edit-event.handler";
import type { PublishEventHandler } from "./publish-event.handler";
import type { CancelEventHandler } from "./cancel-event.handler";
import type { ListMyEventsHandler } from "./list-my-events.handler";
import type { GetEventHandler } from "./get-event.handler";
import type { GetEventPanelHandler } from "./get-event-panel.handler";
import type { HttpRoute } from "@/infra/http/types";

export type EventHttpDeps = {
  createEventHandler: CreateEventHandler;
  editEventHandler: EditEventHandler;
  publishEventHandler: PublishEventHandler;
  cancelEventHandler: CancelEventHandler;
  listMyEventsHandler: ListMyEventsHandler;
  getEventHandler: GetEventHandler;
  getEventPanelHandler: GetEventPanelHandler;
};

export const eventRoutes = (deps: EventHttpDeps): HttpRoute[] => [
  { method: "GET", path: "/events/mine", handler: deps.listMyEventsHandler },
  { method: "POST", path: "/events", handler: deps.createEventHandler },
  { method: "PATCH", path: "/events/:id", handler: deps.editEventHandler },
  { method: "POST", path: "/events/:id/publish", handler: deps.publishEventHandler },
  { method: "GET", path: "/events/:id/panel", handler: deps.getEventPanelHandler },
  { method: "POST", path: "/events/:id/cancel", handler: deps.cancelEventHandler },
  { method: "GET", path: "/events/:id", handler: deps.getEventHandler },
];
