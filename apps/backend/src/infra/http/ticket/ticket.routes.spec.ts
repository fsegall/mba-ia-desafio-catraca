import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildFastifyServer } from "@/infra/http/fastify-server";
import { ticketRoutes } from "./ticket.routes";
import { PurchaseTicketHandler } from "./purchase-ticket.handler";
import { CheckInTicketHandler } from "./check-in-ticket.handler";
import { PurchaseTicketUseCase } from "@/usecase/ticket/purchase-ticket.usecase";
import { ResolveGatewayOutcomeUseCase } from "@/usecase/ticket/resolve-gateway-outcome.usecase";
import { CheckInTicketUseCase } from "@/usecase/ticket/check-in-ticket.usecase";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import type { PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";
import type { AuthenticatedUser } from "@/infra/http/types";

const PARTICIPANT: AuthenticatedUser = { id: "participant-1", name: "P", email: "p@x.com", role: "participant" };
const ORGANIZER_A: AuthenticatedUser = { id: "organizer-a", name: "A", email: "a@x.com", role: "organizer" };
const ORGANIZER_B: AuthenticatedUser = { id: "organizer-b", name: "B", email: "b@x.com", role: "organizer" };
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

// A ação de cancelamento é de F07, fora do fechamento de dependência de F06 —
// o valor "cancelled" em si é de Event.status (F02). Ver contract.md F06
// Prerequisites / spec.md Decisão.
function cancelledEvent(overrides: Partial<Parameters<typeof Event.create>[0]> = {}): Event {
  const published = publishedEvent(overrides);
  return Event.restore({ ...published.toSnapshot(), organizerId: published.organizerId, createdAt: new Date(), updatedAt: new Date(), status: "cancelled" });
}

function confirmedTicket(eventId: string): Ticket {
  const ticket = Ticket.create({
    eventId,
    participantId: "participant-1",
    buyerEmail: null,
    priceCentsPaid: 10000,
    code: TicketCode.generate().value,
  });
  ticket.confirm();
  return ticket;
}

function pendingTicket(eventId: string): Ticket {
  return Ticket.create({
    eventId,
    participantId: "participant-1",
    buyerEmail: null,
    priceCentsPaid: 10000,
    code: TicketCode.generate().value,
  });
}

function buildApp(events: Event[], capacityTotal: number): FastifyInstance {
  const eventRepository = new FakeEventRepository(events);
  const ticketRepository = new FakeTicketRepository(capacityTotal);
  const gateway: PaymentGateway = { scheduleResolution: () => {} };
  const resolveGatewayOutcome = new ResolveGatewayOutcomeUseCase(ticketRepository);
  const purchaseTicket = new PurchaseTicketUseCase(eventRepository, ticketRepository, gateway, resolveGatewayOutcome);
  const checkInTicket = new CheckInTicketUseCase(eventRepository, ticketRepository);
  const routes = ticketRoutes({
    purchaseTicketHandler: new PurchaseTicketHandler(purchaseTicket),
    checkInTicketHandler: new CheckInTicketHandler(checkInTicket),
  });

  return buildFastifyServer({
    logger: { level: "error" },
    routes,
    sessionCookieName: "catraca_session",
    resolveSessionUser: (token) =>
      Promise.resolve(
        token === "participant" ? PARTICIPANT : token === "a" ? ORGANIZER_A : token === "b" ? ORGANIZER_B : null,
      ),
  });
}

function buildCheckInApp(events: Event[], tickets: Ticket[]): { app: FastifyInstance; ticketRepository: FakeTicketRepository } {
  const eventRepository = new FakeEventRepository(events);
  const ticketRepository = new FakeTicketRepository(0, tickets);
  const checkInTicket = new CheckInTicketUseCase(eventRepository, ticketRepository);
  const purchaseTicket = new PurchaseTicketUseCase(
    eventRepository,
    ticketRepository,
    { scheduleResolution: () => {} },
    new ResolveGatewayOutcomeUseCase(ticketRepository),
  );
  const routes = ticketRoutes({
    purchaseTicketHandler: new PurchaseTicketHandler(purchaseTicket),
    checkInTicketHandler: new CheckInTicketHandler(checkInTicket),
  });
  const app = buildFastifyServer({
    logger: { level: "error" },
    routes,
    sessionCookieName: "catraca_session",
    resolveSessionUser: (token) =>
      Promise.resolve(token === "a" ? ORGANIZER_A : token === "b" ? ORGANIZER_B : null),
  });
  return { app, ticketRepository };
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

describe("POST /events/:id/checkin", () => {
  it("API-CHECKIN-01: a code from a different event is treated as invalid, never revealing its event", async () => {
    const e1 = publishedEvent();
    const e2 = publishedEvent();
    const t2 = confirmedTicket(e2.id);
    const { app } = buildCheckInApp([e1, e2], [t2]);

    const response = await app.inject({
      method: "POST",
      url: `/events/${e1.id}/checkin`,
      cookies: { catraca_session: "a" },
      payload: { code: t2.code },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ result: "invalid" });
  });

  it("API-CHECKIN-02: a cancelled event takes precedence over an otherwise-valid ticket", async () => {
    const e2 = cancelledEvent();
    const t2 = confirmedTicket(e2.id);
    const { app, ticketRepository } = buildCheckInApp([e2], [t2]);

    const response = await app.inject({
      method: "POST",
      url: `/events/${e2.id}/checkin`,
      cookies: { catraca_session: "a" },
      payload: { code: t2.code },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ result: "event_cancelled" });
    expect((await ticketRepository.findById(t2.id))?.checkedIn).toBe(false);
  });

  it("API-CHECKIN-03: an unconfirmed (pending) ticket is rejected", async () => {
    const e3 = publishedEvent();
    const t3 = pendingTicket(e3.id);
    const { app, ticketRepository } = buildCheckInApp([e3], [t3]);

    const response = await app.inject({
      method: "POST",
      url: `/events/${e3.id}/checkin`,
      cookies: { catraca_session: "a" },
      payload: { code: t3.code },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ result: "not_confirmed" });
    expect((await ticketRepository.findById(t3.id))?.checkedIn).toBe(false);
  });

  it("API-CHECKIN-04: the happy path marks the ticket as checked in", async () => {
    const e1 = publishedEvent();
    const t1 = confirmedTicket(e1.id);
    const { app, ticketRepository } = buildCheckInApp([e1], [t1]);

    const response = await app.inject({
      method: "POST",
      url: `/events/${e1.id}/checkin`,
      cookies: { catraca_session: "a" },
      payload: { code: t1.code },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ result: "checked_in" });
    const stored = await ticketRepository.findById(t1.id);
    expect(stored?.checkedIn).toBe(true);
    expect(stored?.checkedInAt).not.toBeNull();
  });

  it("API-CHECKIN-05: cancelled event precedes not_confirmed in the guard order", async () => {
    const e2 = cancelledEvent();
    const t4 = pendingTicket(e2.id);
    const { app } = buildCheckInApp([e2], [t4]);

    const response = await app.inject({
      method: "POST",
      url: `/events/${e2.id}/checkin`,
      cookies: { catraca_session: "a" },
      payload: { code: t4.code },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ result: "event_cancelled" });
  });

  it("API-CHECKIN-06: repeating an already-used code never grants entry again", async () => {
    const e1 = publishedEvent();
    const t1 = confirmedTicket(e1.id);
    const { app, ticketRepository } = buildCheckInApp([e1], [t1]);

    const first = await app.inject({
      method: "POST",
      url: `/events/${e1.id}/checkin`,
      cookies: { catraca_session: "a" },
      payload: { code: t1.code },
    });
    expect(first.json()).toEqual({ result: "checked_in" });
    const firstCheckedInAt = (await ticketRepository.findById(t1.id))?.checkedInAt;

    const second = await app.inject({
      method: "POST",
      url: `/events/${e1.id}/checkin`,
      cookies: { catraca_session: "a" },
      payload: { code: t1.code },
    });

    expect(second.statusCode).toBe(200);
    expect(second.json()).toEqual({ result: "already_used" });
    expect((await ticketRepository.findById(t1.id))?.checkedInAt).toEqual(firstCheckedInAt);
  });

  it("returns 404 EVENT_NOT_FOUND when a different organizer attempts the check-in", async () => {
    const event = publishedEvent();
    const ticket = confirmedTicket(event.id);
    const { app } = buildCheckInApp([event], [ticket]);

    const response = await app.inject({
      method: "POST",
      url: `/events/${event.id}/checkin`,
      cookies: { catraca_session: "b" },
      payload: { code: ticket.code },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().code).toBe("EVENT_NOT_FOUND");
  });

  it("rejects an unauthenticated check-in attempt (401)", async () => {
    const event = publishedEvent();
    const { app } = buildCheckInApp([event], []);

    const response = await app.inject({
      method: "POST",
      url: `/events/${event.id}/checkin`,
      payload: { code: "whatever" },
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

  constructor(
    private readonly capacityTotal: number,
    seed: Ticket[] = [],
  ) {
    for (const ticket of seed) this.byId.set(ticket.id, ticket);
  }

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
