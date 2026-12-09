import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildFastifyServer } from "@/infra/http/fastify-server";
import { ApiKeyGuard } from "@/infra/http/middleware/api-key.guard";
import { partnerRoutes } from "./partner.routes";
import { ListPartnerEventsHandler } from "./list-partner-events.handler";
import { PurchaseTicketForPartnerHandler } from "./purchase-ticket-for-partner.handler";
import { GetPartnerTicketHandler } from "./get-partner-ticket.handler";
import { GetSellableEventsForPartnerUseCase } from "@/usecase/event/get-sellable-events-for-partner.usecase";
import { GetTicketForPartnerUseCase } from "@/usecase/ticket/get-ticket-for-partner.usecase";
import { PurchaseTicketUseCase } from "@/usecase/ticket/purchase-ticket.usecase";
import { ResolveGatewayOutcomeUseCase } from "@/usecase/ticket/resolve-gateway-outcome.usecase";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import type { PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";

const API_KEY = "test-partner-key";
const VALID_CARD = "4000000000000001";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

function publishedEvent(overrides: Partial<Parameters<typeof Event.create>[0]> = {}): Event {
  const event = Event.create({
    organizerId: "organizer-a",
    name: "Jazz no Porão",
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal: 1,
    priceCents: 10000,
    ...overrides,
  });
  event.publish();
  return event;
}

function buildApp(input: {
  events?: Event[];
  tickets?: Ticket[];
  capacityTotal?: number;
}): FastifyInstance {
  const eventRepository = new FakeEventRepository(input.events ?? []);
  const ticketRepository = new FakeTicketRepository(input.capacityTotal ?? 1, input.tickets ?? []);
  const eventOccupancy = new FakeEventOccupancy(ticketRepository);
  const gateway: PaymentGateway = { scheduleResolution: () => {} };
  const resolveGatewayOutcome = new ResolveGatewayOutcomeUseCase(ticketRepository);
  const purchaseTicket = new PurchaseTicketUseCase(eventRepository, ticketRepository, gateway, resolveGatewayOutcome);
  const getSellableEventsForPartner = new GetSellableEventsForPartnerUseCase(eventRepository, eventOccupancy);
  const getTicketForPartner = new GetTicketForPartnerUseCase(ticketRepository);
  const apiKeyGuard = new ApiKeyGuard(API_KEY);

  const routes = partnerRoutes({
    listPartnerEventsHandler: new ListPartnerEventsHandler(apiKeyGuard, getSellableEventsForPartner),
    purchaseTicketForPartnerHandler: new PurchaseTicketForPartnerHandler(apiKeyGuard, purchaseTicket),
    getPartnerTicketHandler: new GetPartnerTicketHandler(apiKeyGuard, getTicketForPartner),
  });

  return buildFastifyServer({ logger: { level: "error" }, routes });
}

describe("GET /api/partner/events", () => {
  it("rejects a request without X-Api-Key (401 unauthorized), before any other check", async () => {
    const app = buildApp({});
    const response = await app.inject({ method: "GET", url: "/api/partner/events" });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: "unauthorized" });
  });

  it("lists only published events with evt_-prefixed ids and availableSeats", async () => {
    const published = publishedEvent({ capacityTotal: 5 });
    const draft = Event.create({
      organizerId: "organizer-a",
      name: "Rascunho",
      startsAt: futureDate(10),
      venue: "Bar X",
      capacityTotal: 5,
      priceCents: 10000,
    });
    const app = buildApp({ events: [published, draft], capacityTotal: 5 });

    const response = await app.inject({
      method: "GET",
      url: "/api/partner/events",
      headers: { "x-api-key": API_KEY },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body).toHaveLength(1);
    expect(body[0]?.id).toBe(`evt_${published.id}`);
    expect(body[0]?.availableSeats).toBe(5);
  });
});

describe("POST /api/partner/events/:eventId/purchases", () => {
  it("accepts a valid purchase (202) and the ticketId is tkt_-prefixed", async () => {
    const event = publishedEvent({ capacityTotal: 2 });
    const app = buildApp({ events: [event], capacityTotal: 2 });

    const response = await app.inject({
      method: "POST",
      url: `/api/partner/events/evt_${event.id}/purchases`,
      headers: { "x-api-key": API_KEY },
      payload: { buyerEmail: "ana@example.com", cardNumber: VALID_CARD },
    });

    expect(response.statusCode).toBe(202);
    const body = response.json();
    expect(body.ticketId.startsWith("tkt_")).toBe(true);
    expect(body.status).toBe("pending");
  });

  it("accepts the event id without the evt_ prefix too", async () => {
    const event = publishedEvent({ capacityTotal: 2 });
    const app = buildApp({ events: [event], capacityTotal: 2 });

    const response = await app.inject({
      method: "POST",
      url: `/api/partner/events/${event.id}/purchases`,
      headers: { "x-api-key": API_KEY },
      payload: { buyerEmail: "ana@example.com", cardNumber: VALID_CARD },
    });

    expect(response.statusCode).toBe(202);
  });

  it("rejects an invalid body (422 invalid_request) before checking the event", async () => {
    const app = buildApp({ events: [] });

    const response = await app.inject({
      method: "POST",
      url: "/api/partner/events/evt_does-not-exist/purchases",
      headers: { "x-api-key": API_KEY },
      payload: { buyerEmail: "not-an-email", cardNumber: "123" },
    });

    expect(response.statusCode).toBe(422);
    expect(response.json()).toEqual({ error: "invalid_request" });
  });

  it("rejects a draft/cancelled/unknown event (404 event_not_available) after body validation", async () => {
    const draft = Event.create({
      organizerId: "organizer-a",
      name: "Rascunho",
      startsAt: futureDate(10),
      venue: "Bar X",
      capacityTotal: 1,
      priceCents: 10000,
    });
    const app = buildApp({ events: [draft], capacityTotal: 1 });

    const response = await app.inject({
      method: "POST",
      url: `/api/partner/events/evt_${draft.id}/purchases`,
      headers: { "x-api-key": API_KEY },
      payload: { buyerEmail: "ana@example.com", cardNumber: VALID_CARD },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "event_not_available" });
  });

  it("rejects a sold out event (409 sold_out) after event availability", async () => {
    const event = publishedEvent({ capacityTotal: 1 });
    const app = buildApp({ events: [event], capacityTotal: 1 });

    const first = await app.inject({
      method: "POST",
      url: `/api/partner/events/evt_${event.id}/purchases`,
      headers: { "x-api-key": API_KEY },
      payload: { buyerEmail: "ana@example.com", cardNumber: VALID_CARD },
    });
    expect(first.statusCode).toBe(202);

    const second = await app.inject({
      method: "POST",
      url: `/api/partner/events/evt_${event.id}/purchases`,
      headers: { "x-api-key": API_KEY },
      payload: { buyerEmail: "bia@example.com", cardNumber: VALID_CARD },
    });

    expect(second.statusCode).toBe(409);
    expect(second.json()).toEqual({ error: "sold_out" });
  });

  it("rejects a request with an invalid key even with a malformed body (401, not 422)", async () => {
    const event = publishedEvent();
    const app = buildApp({ events: [event] });

    const response = await app.inject({
      method: "POST",
      url: `/api/partner/events/evt_${event.id}/purchases`,
      headers: { "x-api-key": "wrong-key" },
      payload: { buyerEmail: "not-an-email" },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: "unauthorized" });
  });
});

describe("GET /api/partner/tickets/:ticketId", () => {
  it("finds a ticket regardless of sales channel, using the tkt_-prefixed id", async () => {
    const ticket = Ticket.create({
      eventId: "event-1",
      participantId: null,
      buyerEmail: "ana@example.com",
      priceCentsPaid: 5000,
      code: TicketCode.generate().value,
    });
    const app = buildApp({ tickets: [ticket] });

    const response = await app.inject({
      method: "GET",
      url: `/api/partner/tickets/tkt_${ticket.id}`,
      headers: { "x-api-key": API_KEY },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ticketId: `tkt_${ticket.id}`,
      code: ticket.code,
      eventId: `evt_${ticket.eventId}`,
      status: "pending",
      checkedIn: false,
    });
  });

  it("returns 404 ticket_not_found for an unknown id", async () => {
    const app = buildApp({});

    const response = await app.inject({
      method: "GET",
      url: "/api/partner/tickets/tkt_does-not-exist",
      headers: { "x-api-key": API_KEY },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "ticket_not_found" });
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

class FakeTicketRepository implements TicketRepository {
  private readonly byId = new Map<string, Ticket>();

  constructor(
    private readonly capacityTotal: number,
    seed: Ticket[] = [],
  ) {
    for (const ticket of seed) this.byId.set(ticket.id, ticket);
  }

  occupiedSeats(eventId: string): number {
    return [...this.byId.values()].filter(
      (ticket) => ticket.eventId === eventId && (ticket.status === "pending" || ticket.status === "confirmed"),
    ).length;
  }

  createIfCapacityAvailable(input: CreateTicketIfCapacityAvailableInput): Promise<Ticket | null> {
    if (this.occupiedSeats(input.eventId) >= this.capacityTotal) return Promise.resolve(null);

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

class FakeEventOccupancy implements EventOccupancyPort {
  constructor(private readonly ticketRepository: FakeTicketRepository) {}

  getOccupiedSeats(eventId: string): Promise<number> {
    return Promise.resolve(this.ticketRepository.occupiedSeats(eventId));
  }
}
