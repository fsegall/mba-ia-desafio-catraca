import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildFastifyServer } from "@/infra/http/fastify-server";
import { eventRoutes } from "./event.routes";
import { CreateEventHandler } from "./create-event.handler";
import { EditEventHandler } from "./edit-event.handler";
import { PublishEventHandler } from "./publish-event.handler";
import { CancelEventHandler } from "./cancel-event.handler";
import { ListMyEventsHandler } from "./list-my-events.handler";
import { GetEventHandler } from "./get-event.handler";
import { GetEventPanelHandler } from "./get-event-panel.handler";
import { CreateEventUseCase } from "@/usecase/event/create-event.usecase";
import { EditEventUseCase } from "@/usecase/event/edit-event.usecase";
import { PublishEventUseCase } from "@/usecase/event/publish-event.usecase";
import { CancelEventUseCase } from "@/usecase/event/cancel-event.usecase";
import { ListMyEventsUseCase } from "@/usecase/event/list-my-events.usecase";
import { GetEventForOrganizerUseCase } from "@/usecase/event/get-event-for-organizer.usecase";
import { GetEventPanelUseCase } from "@/usecase/event/get-event-panel.usecase";
import { CascadeTicketsUseCase } from "@/usecase/ticket/cascade-tickets.usecase";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import type { AuthenticatedUser } from "@/infra/http/types";

const ORGANIZER_A: AuthenticatedUser = { id: "organizer-a", name: "A", email: "a@x.com", role: "organizer" };
const ORGANIZER_B: AuthenticatedUser = { id: "organizer-b", name: "B", email: "b@x.com", role: "organizer" };

function buildApp(eventRepository: EventRepository, ticketRepository: TicketRepository = new FakeTicketRepository()): FastifyInstance {
  const occupancyGateway: EventOccupancyPort = { getOccupiedSeats: () => Promise.resolve(0) };
  const routes = eventRoutes({
    createEventHandler: new CreateEventHandler(new CreateEventUseCase(eventRepository)),
    editEventHandler: new EditEventHandler(new EditEventUseCase(eventRepository, occupancyGateway)),
    publishEventHandler: new PublishEventHandler(new PublishEventUseCase(eventRepository)),
    cancelEventHandler: new CancelEventHandler(
      new CancelEventUseCase(eventRepository, new CascadeTicketsUseCase(ticketRepository)),
    ),
    listMyEventsHandler: new ListMyEventsHandler(new ListMyEventsUseCase(eventRepository)),
    getEventHandler: new GetEventHandler(new GetEventForOrganizerUseCase(eventRepository)),
    getEventPanelHandler: new GetEventPanelHandler(new GetEventPanelUseCase(eventRepository, ticketRepository)),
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

describe("GET /events/:id/panel (F08)", () => {
  it("API-PANEL-01: returns the six counts for the owner, matching an independent count over the fixture", async () => {
    const event = Event.create({
      organizerId: ORGANIZER_A.id,
      name: "Jazz no Porão",
      startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      venue: "Bar X",
      capacityTotal: 10,
      priceCents: 10000,
    });
    event.publish();
    const tickets = [
      Ticket.restore(ticketFixture(event.id, { status: "pending" })),
      Ticket.restore(ticketFixture(event.id, { status: "confirmed", checkedIn: false })),
      Ticket.restore(ticketFixture(event.id, { status: "confirmed", checkedIn: true, checkedInAt: new Date() })),
      Ticket.restore(ticketFixture(event.id, { status: "declined" })),
      Ticket.restore(ticketFixture(event.id, { status: "cancelled" })),
      Ticket.restore(ticketFixture(event.id, { status: "refunded" })),
    ];
    const app = buildApp(new FakeEventRepository([event]), new FakeTicketRepository(tickets));

    const response = await app.inject({
      method: "GET",
      url: `/events/${event.id}/panel`,
      cookies: { catraca_session: "a" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      confirmed: 2,
      pending: 1,
      checkedIn: 1,
      availableSeats: 7,
      revenueCents: 2000,
      refunded: 1,
    });
  });

  it("returns 404 EVENT_NOT_FOUND when another organizer requests the panel directly", async () => {
    const event = Event.create({
      organizerId: ORGANIZER_A.id,
      name: "Jazz no Porão",
      startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      venue: "Bar X",
      capacityTotal: 10,
      priceCents: 10000,
    });
    event.publish();
    const app = buildApp(new FakeEventRepository([event]));

    const response = await app.inject({
      method: "GET",
      url: `/events/${event.id}/panel`,
      cookies: { catraca_session: "b" },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe("EVENT_NOT_FOUND");
  });
});

function publishedEvent(overrides: Partial<Parameters<typeof Event.create>[0]> = {}): Event {
  const event = Event.create({
    organizerId: ORGANIZER_A.id,
    name: "Jazz no Porão",
    startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    venue: "Bar X",
    capacityTotal: 2,
    priceCents: 10000,
    ...overrides,
  });
  event.publish();
  return event;
}

describe("POST /events/:id/cancel (F07, R11)", () => {
  it("API-CANCEL-01: cancels a published event and blocks further edit/publish", async () => {
    const event = publishedEvent();
    const app = buildApp(new FakeEventRepository([event]));

    const cancelled = await app.inject({
      method: "POST",
      url: `/events/${event.id}/cancel`,
      cookies: { catraca_session: "a" },
    });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json().event.status).toBe("cancelled");

    const edited = await app.inject({
      method: "PATCH",
      url: `/events/${event.id}`,
      cookies: { catraca_session: "a" },
      payload: { capacityTotal: 5 },
    });
    expect(edited.statusCode).toBe(422);

    const republished = await app.inject({
      method: "POST",
      url: `/events/${event.id}/publish`,
      cookies: { catraca_session: "a" },
    });
    expect(republished.statusCode).toBe(422);
    expect(republished.json().code).toBe("INVALID_TRANSITION");
  });

  it("API-CANCEL-02/03: cascades confirmed/pending tickets and leaves final-state tickets untouched", async () => {
    const event = publishedEvent();
    const confirmed = confirmedTicketFor(event.id);
    const pending = pendingTicketFor(event.id);
    const declined = pendingTicketFor(event.id);
    declined.decline();
    const ticketRepository = new FakeTicketRepository([confirmed, pending, declined]);
    const app = buildApp(new FakeEventRepository([event]), ticketRepository);

    const response = await app.inject({
      method: "POST",
      url: `/events/${event.id}/cancel`,
      cookies: { catraca_session: "a" },
    });

    expect(response.statusCode).toBe(200);
    expect((await ticketRepository.findById(confirmed.id))?.status).toBe("refunded");
    expect((await ticketRepository.findById(pending.id))?.status).toBe("cancelled");
    expect((await ticketRepository.findById(declined.id))?.status).toBe("declined");
  });

  it("API-CANCEL-05: rejects cancelling a draft event", async () => {
    const draft = Event.create({
      organizerId: ORGANIZER_A.id,
      name: "Ainda rascunho",
      startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      venue: "Bar X",
      capacityTotal: 2,
      priceCents: 10000,
    });
    const eventRepository = new FakeEventRepository([draft]);
    const app = buildApp(eventRepository);

    const response = await app.inject({
      method: "POST",
      url: `/events/${draft.id}/cancel`,
      cookies: { catraca_session: "a" },
    });

    expect(response.statusCode).toBe(422);
    expect(response.json().code).toBe("INVALID_TRANSITION");
    expect((await eventRepository.findById(draft.id))?.status).toBe("draft");
  });

  it("API-CANCEL-05: rejects cancelling an already-cancelled event", async () => {
    const event = publishedEvent();
    const eventRepository = new FakeEventRepository([event]);
    const app = buildApp(eventRepository);

    const first = await app.inject({
      method: "POST",
      url: `/events/${event.id}/cancel`,
      cookies: { catraca_session: "a" },
    });
    expect(first.statusCode).toBe(200);

    const second = await app.inject({
      method: "POST",
      url: `/events/${event.id}/cancel`,
      cookies: { catraca_session: "a" },
    });

    expect(second.statusCode).toBe(422);
    expect(second.json().code).toBe("INVALID_TRANSITION");
  });

  it("returns 404 EVENT_NOT_FOUND when another organizer attempts the cancellation", async () => {
    const event = publishedEvent();
    const app = buildApp(new FakeEventRepository([event]));

    const response = await app.inject({
      method: "POST",
      url: `/events/${event.id}/cancel`,
      cookies: { catraca_session: "b" },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe("EVENT_NOT_FOUND");
  });

  it("rejects an unauthenticated cancellation attempt (401)", async () => {
    const event = publishedEvent();
    const app = buildApp(new FakeEventRepository([event]));

    const response = await app.inject({ method: "POST", url: `/events/${event.id}/cancel` });

    expect(response.statusCode).toBe(401);
  });
});

function ticketFixture(
  eventId: string,
  overrides: Partial<ReturnType<typeof Ticket.prototype.toSnapshot>>,
): ReturnType<typeof Ticket.prototype.toSnapshot> {
  return {
    id: `ticket-${Math.random().toString(36).slice(2)}`,
    eventId,
    participantId: null,
    buyerEmail: "buyer@example.com",
    priceCentsPaid: 1000,
    code: "ABCDEFGH",
    status: "pending",
    checkedIn: false,
    checkedInAt: null,
    createdAt: new Date(),
    ...overrides,
  };
}

function confirmedTicketFor(eventId: string): Ticket {
  const ticket = pendingTicketFor(eventId);
  ticket.confirm();
  return ticket;
}

function pendingTicketFor(eventId: string): Ticket {
  return Ticket.create({
    eventId,
    participantId: "participant-1",
    buyerEmail: null,
    priceCentsPaid: 10000,
    code: TicketCode.generate().value,
  });
}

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

class FakeTicketRepository implements TicketRepository {
  private readonly byId = new Map<string, Ticket>();

  constructor(seed: Ticket[] = []) {
    for (const ticket of seed) this.byId.set(ticket.id, ticket);
  }

  createIfCapacityAvailable(input: CreateTicketIfCapacityAvailableInput): Promise<Ticket | null> {
    const ticket = Ticket.create({ ...input, code: TicketCode.generate().value });
    this.byId.set(ticket.id, ticket);
    return Promise.resolve(ticket);
  }

  update(ticket: Ticket): Promise<void> {
    this.byId.set(ticket.id, ticket);
    return Promise.resolve();
  }

  findById(id: string): Promise<Ticket | null> {
    return Promise.resolve(this.byId.get(id) ?? null);
  }

  findByCode(code: string): Promise<Ticket | null> {
    return Promise.resolve([...this.byId.values()].find((ticket) => ticket.code === code) ?? null);
  }

  findByParticipant(participantId: string): Promise<Ticket[]> {
    return Promise.resolve([...this.byId.values()].filter((ticket) => ticket.participantId === participantId));
  }

  listByEvent(eventId: string): Promise<Ticket[]> {
    return Promise.resolve([...this.byId.values()].filter((ticket) => ticket.eventId === eventId));
  }
}
