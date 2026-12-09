import { describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildFastifyServer } from "@/infra/http/fastify-server";
import { publicRoutes } from "./public.routes";
import { ListStorefrontEventsHandler } from "./list-storefront-events.handler";
import { GetStorefrontEventHandler } from "./get-storefront-event.handler";
import { StorefrontUseCase } from "@/usecase/storefront/storefront.usecase";
import { StorefrontDetailUseCase } from "@/usecase/storefront/storefront-detail.usecase";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type {
  CreateTicketIfCapacityAvailableInput,
  TicketRepository,
} from "@/domain/ticket/ticket.repository";

const ORGANIZER_A = "organizer-a";

function publishedEvent(overrides: Partial<{ startsAt: Date; capacityTotal: number }> = {}): Event {
  const event = Event.create({
    organizerId: ORGANIZER_A,
    name: "Jazz no Porão",
    startsAt: overrides.startsAt ?? new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    venue: "Bar X",
    capacityTotal: overrides.capacityTotal ?? 2,
    priceCents: 10000,
  });
  event.publish();
  return event;
}

function draftEvent(): Event {
  return Event.create({
    organizerId: ORGANIZER_A,
    name: "Rascunho",
    startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    venue: "Bar X",
    capacityTotal: 2,
    priceCents: 10000,
  });
}

function cancelledEvent(): Event {
  const draft = draftEvent();
  return Event.restore({
    ...draft.toSnapshot(),
    organizerId: ORGANIZER_A,
    status: "cancelled",
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

function buildApp(eventRepository: EventRepository, ticketRepository: TicketRepository): FastifyInstance {
  const routes = publicRoutes({
    listStorefrontEventsHandler: new ListStorefrontEventsHandler(
      new StorefrontUseCase(eventRepository, ticketRepository),
    ),
    getStorefrontEventHandler: new GetStorefrontEventHandler(
      new StorefrontDetailUseCase(eventRepository, ticketRepository),
    ),
  });

  // Sem sessionCookieName/resolveSessionUser: a vitrine não exige autenticação.
  return buildFastifyServer({ logger: { level: "error" }, routes });
}

describe("public routes — vitrine (F03)", () => {
  it("API-LIST-01: lists only published events, with name/startsAt/venue/priceCents, ordered by startsAt", async () => {
    const sooner = publishedEvent({ startsAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000) });
    const later = publishedEvent({ startsAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000) });
    const draft = draftEvent();
    const cancelled = cancelledEvent();
    const app = buildApp(new FakeEventRepository([later, draft, cancelled, sooner]), new FakeTicketRepository());

    const response = await app.inject({ method: "GET", url: "/public/events" });

    expect(response.statusCode).toBe(200);
    const body = response.json<{ events: Array<Record<string, unknown>> }>();
    expect(body.events.map((event) => event["id"])).toEqual([sooner.id, later.id]);
    expect(body.events[0]).toMatchObject({
      name: sooner.name,
      venue: sooner.venue,
      priceCents: sooner.priceCents,
    });
  });

  it("API-DETAIL-01: a draft or cancelled event is not reachable by direct URL", async () => {
    const draft = draftEvent();
    const cancelled = cancelledEvent();
    const app = buildApp(new FakeEventRepository([draft, cancelled]), new FakeTicketRepository());

    const draftResponse = await app.inject({ method: "GET", url: `/public/events/${draft.id}` });
    const cancelledResponse = await app.inject({ method: "GET", url: `/public/events/${cancelled.id}` });

    expect(draftResponse.statusCode).toBe(404);
    expect(draftResponse.json().code).toBe("EVENT_NOT_FOUND");
    expect(draftResponse.json()).not.toHaveProperty("name");
    expect(cancelledResponse.statusCode).toBe(404);
    expect(cancelledResponse.json().code).toBe("EVENT_NOT_FOUND");
    expect(cancelledResponse.json()).not.toHaveProperty("name");
  });

  it("API-AVAIL-01: a sold-out event reports zero available seats but stays present", async () => {
    const event = publishedEvent({ capacityTotal: 1 });
    const ticketRepository = new FakeTicketRepository();
    await ticketRepository.createIfCapacityAvailable({
      eventId: event.id,
      participantId: "participant-1",
      buyerEmail: null,
      priceCentsPaid: event.priceCents,
    });
    const app = buildApp(new FakeEventRepository([event]), ticketRepository);

    const response = await app.inject({ method: "GET", url: `/public/events/${event.id}` });

    expect(response.statusCode).toBe(200);
    expect(response.json().event).toMatchObject({ id: event.id, availableSeats: 0 });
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
