import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildFastifyServer } from "@/infra/http/fastify-server";
import { ticketRoutes } from "./ticket.routes";
import { PurchaseTicketHandler } from "./purchase-ticket.handler";
import { PurchaseTicketUseCase } from "@/usecase/ticket/purchase-ticket.usecase";
import { ResolveGatewayOutcomeUseCase } from "@/usecase/ticket/resolve-gateway-outcome.usecase";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import type { PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";
import type { AuthenticatedUser } from "@/infra/http/types";

const PARTICIPANT: AuthenticatedUser = { id: "participant-1", name: "P", email: "p@x.com", role: "participant" };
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

function buildApp(events: Event[], capacityTotal: number): FastifyInstance {
  const eventRepository = new FakeEventRepository(events);
  const ticketRepository = new FakeTicketRepository(capacityTotal);
  const gateway: PaymentGateway = { scheduleResolution: () => {} };
  const resolveGatewayOutcome = new ResolveGatewayOutcomeUseCase(ticketRepository);
  const purchaseTicket = new PurchaseTicketUseCase(eventRepository, ticketRepository, gateway, resolveGatewayOutcome);
  const routes = ticketRoutes({ purchaseTicketHandler: new PurchaseTicketHandler(purchaseTicket) });

  return buildFastifyServer({
    logger: { level: "error" },
    routes,
    sessionCookieName: "catraca_session",
    resolveSessionUser: (token) => Promise.resolve(token === "participant" ? PARTICIPANT : null),
  });
}

describe("POST /events/:id/purchases", () => {
  it("accepts a valid purchase and occupies a seat immediately (202)", async () => {
    const event = publishedEvent({ capacityTotal: 2 });
    const app = buildApp([event], 2);

    const response = await app.inject({
      method: "POST",
      url: `/events/${event.id}/purchases`,
      cookies: { catraca_session: "participant" },
      payload: { cardNumber: VALID_CARD },
    });

    expect(response.statusCode).toBe(202);
    expect(response.json().ticket.status).toBe("pending");
    expect(response.json().ticket.code).toHaveLength(8);
  });

  it("rejects a card without 16 digits (422 INVALID_CARD)", async () => {
    const event = publishedEvent();
    const app = buildApp([event], 1);

    const response = await app.inject({
      method: "POST",
      url: `/events/${event.id}/purchases`,
      cookies: { catraca_session: "participant" },
      payload: { cardNumber: "123" },
    });

    expect(response.statusCode).toBe(422);
    expect(response.json().code).toBe("INVALID_CARD");
  });

  it("rejects a draft event (404 EVENT_NOT_AVAILABLE)", async () => {
    const draft = Event.create({
      organizerId: "organizer-a",
      name: "Ainda rascunho",
      startsAt: futureDate(10),
      venue: "Bar X",
      capacityTotal: 1,
      priceCents: 10000,
    });
    const app = buildApp([draft], 1);

    const response = await app.inject({
      method: "POST",
      url: `/events/${draft.id}/purchases`,
      cookies: { catraca_session: "participant" },
      payload: { cardNumber: VALID_CARD },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe("EVENT_NOT_AVAILABLE");
  });

  it("rejects a purchase when sold out (409 SOLD_OUT)", async () => {
    const event = publishedEvent({ capacityTotal: 1 });
    const app = buildApp([event], 1);

    const first = await app.inject({
      method: "POST",
      url: `/events/${event.id}/purchases`,
      cookies: { catraca_session: "participant" },
      payload: { cardNumber: VALID_CARD },
    });
    expect(first.statusCode).toBe(202);

    const second = await app.inject({
      method: "POST",
      url: `/events/${event.id}/purchases`,
      cookies: { catraca_session: "participant" },
      payload: { cardNumber: VALID_CARD },
    });

    expect(second.statusCode).toBe(409);
    expect(second.json().code).toBe("SOLD_OUT");
  });

  it("rejects an unauthenticated purchase attempt (401)", async () => {
    const event = publishedEvent();
    const app = buildApp([event], 1);

    const response = await app.inject({
      method: "POST",
      url: `/events/${event.id}/purchases`,
      payload: { cardNumber: VALID_CARD },
    });

    expect(response.statusCode).toBe(401);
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

  constructor(private readonly capacityTotal: number) {}

  createIfCapacityAvailable(input: CreateTicketIfCapacityAvailableInput): Promise<Ticket | null> {
    const occupied = [...this.byId.values()].filter(
      (ticket) => ticket.eventId === input.eventId && (ticket.status === "pending" || ticket.status === "confirmed"),
    ).length;
    if (occupied >= this.capacityTotal) return Promise.resolve(null);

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
