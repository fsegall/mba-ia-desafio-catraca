import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildFastifyServer } from "@/infra/http/fastify-server";
import { eventRoutes } from "./event.routes";
import { CreateEventHandler } from "./create-event.handler";
import { EditEventHandler } from "./edit-event.handler";
import { PublishEventHandler } from "./publish-event.handler";
import { ListMyEventsHandler } from "./list-my-events.handler";
import { GetEventHandler } from "./get-event.handler";
import { CreateEventUseCase } from "@/usecase/event/create-event.usecase";
import { EditEventUseCase } from "@/usecase/event/edit-event.usecase";
import { PublishEventUseCase } from "@/usecase/event/publish-event.usecase";
import { ListMyEventsUseCase } from "@/usecase/event/list-my-events.usecase";
import { GetEventForOrganizerUseCase } from "@/usecase/event/get-event-for-organizer.usecase";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import type { AuthenticatedUser } from "@/infra/http/types";

const ORGANIZER_A: AuthenticatedUser = { id: "organizer-a", name: "A", email: "a@x.com", role: "organizer" };
const ORGANIZER_B: AuthenticatedUser = { id: "organizer-b", name: "B", email: "b@x.com", role: "organizer" };

function buildApp(eventRepository: EventRepository): FastifyInstance {
  const occupancyGateway: EventOccupancyPort = { getOccupiedSeats: () => Promise.resolve(0) };
  const routes = eventRoutes({
    createEventHandler: new CreateEventHandler(new CreateEventUseCase(eventRepository)),
    editEventHandler: new EditEventHandler(new EditEventUseCase(eventRepository, occupancyGateway)),
    publishEventHandler: new PublishEventHandler(new PublishEventUseCase(eventRepository)),
    listMyEventsHandler: new ListMyEventsHandler(new ListMyEventsUseCase(eventRepository)),
    getEventHandler: new GetEventHandler(new GetEventForOrganizerUseCase(eventRepository)),
  });

  return buildFastifyServer({
    logger: { level: "error" },
    routes,
    sessionCookieName: "catraca_session",
    resolveSessionUser: (token) => Promise.resolve(token === "a" ? ORGANIZER_A : token === "b" ? ORGANIZER_B : null),
  });
}

describe("event routes — organizer scoping (R13)", () => {
  it("lets the owner see their own event by id, stably across calls", async () => {
    const event = Event.create({
      organizerId: ORGANIZER_A.id,
      name: "Jazz no Porão",
      startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      venue: "Bar X",
      capacityTotal: 2,
      priceCents: 10000,
    });
    const app = buildApp(new FakeEventRepository([event]));

    const first = await app.inject({ method: "GET", url: `/events/${event.id}`, cookies: { catraca_session: "a" } });
    const second = await app.inject({ method: "GET", url: `/events/${event.id}`, cookies: { catraca_session: "a" } });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(first.json().event.id).toBe(second.json().event.id);
  });

  it("returns 404 EVENT_NOT_FOUND when another organizer requests the event directly", async () => {
    const event = Event.create({
      organizerId: ORGANIZER_A.id,
      name: "Jazz no Porão",
      startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      venue: "Bar X",
      capacityTotal: 2,
      priceCents: 10000,
    });
    const app = buildApp(new FakeEventRepository([event]));

    const response = await app.inject({
      method: "GET",
      url: `/events/${event.id}`,
      cookies: { catraca_session: "b" },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe("EVENT_NOT_FOUND");
    expect(response.json()).not.toHaveProperty("event");
  });

  it("excludes another organizer's event from GET /events/mine", async () => {
    const eventA = Event.create({
      organizerId: ORGANIZER_A.id,
      name: "Evento de A",
      startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      venue: "Bar X",
      capacityTotal: 2,
      priceCents: 10000,
    });
    const app = buildApp(new FakeEventRepository([eventA]));

    const response = await app.inject({
      method: "GET",
      url: "/events/mine",
      cookies: { catraca_session: "b" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().events).toEqual([]);
  });

  it("creates, edits, and publishes an event end-to-end for its owner", async () => {
    const app = buildApp(new FakeEventRepository());

    const created = await app.inject({
      method: "POST",
      url: "/events",
      cookies: { catraca_session: "a" },
      payload: {
        name: "Jazz no Porão",
        startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString(),
        venue: "Bar X",
        capacityTotal: 2,
        priceCents: 10000,
      },
    });
    expect(created.statusCode).toBe(201);
    const eventId = created.json().event.id as string;

    const edited = await app.inject({
      method: "PATCH",
      url: `/events/${eventId}`,
      cookies: { catraca_session: "a" },
      payload: { capacityTotal: 10 },
    });
    expect(edited.statusCode).toBe(200);
    expect(edited.json().event.capacityTotal).toBe(10);

    const published = await app.inject({
      method: "POST",
      url: `/events/${eventId}/publish`,
      cookies: { catraca_session: "a" },
    });
    expect(published.statusCode).toBe(200);
    expect(published.json().event.status).toBe("published");
  });
});

class FakeEventRepository implements EventRepository {
  private readonly byId = new Map<string, Event>();

  constructor(seed: Event[] = []) {
    for (const event of seed) this.byId.set(event.id, event);
  }

  create(event: Event): Promise<void> {
    this.byId.set(event.id, event);
    return Promise.resolve();
  }

  update(event: Event): Promise<void> {
    this.byId.set(event.id, event);
    return Promise.resolve();
  }

  findById(id: string): Promise<Event | null> {
    return Promise.resolve(this.byId.get(id) ?? null);
  }

  findByIdForOrganizer(id: string, organizerId: string): Promise<Event | null> {
    const event = this.byId.get(id);
    return Promise.resolve(event && event.organizerId === organizerId ? event : null);
  }

  listByOrganizer(organizerId: string, page: PageInput): Promise<PageOutput<Event>> {
    const all = [...this.byId.values()].filter((event) => event.organizerId === organizerId);
    const start = (page.page - 1) * page.pageSize;
    return Promise.resolve({
      items: all.slice(start, start + page.pageSize),
      page: page.page,
      pageSize: page.pageSize,
      total: all.length,
    });
  }

  listPublished(): Promise<Event[]> {
    return Promise.resolve([...this.byId.values()].filter((event) => event.status === "published"));
  }
}
