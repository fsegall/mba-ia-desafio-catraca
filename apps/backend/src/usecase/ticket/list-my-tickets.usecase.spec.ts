import { describe, expect, it } from "vitest";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import { ListMyTicketsUseCase } from "./list-my-tickets.usecase";

const PARTICIPANT_A = "participant-a";
const PARTICIPANT_B = "participant-b";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

function publishedEvent(name: string): Event {
  const event = Event.create({
    organizerId: "organizer-a",
    name,
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal: 10,
    priceCents: 10000,
  });
  event.publish();
  return event;
}

function ticketFor(eventId: string, participantId: string | null): Ticket {
  return Ticket.create({
    eventId,
    participantId,
    buyerEmail: participantId ? null : "partner@parceiro.dev",
    priceCentsPaid: 10000,
    code: TicketCode.generate().value,
  });
}

describe("ListMyTicketsUseCase", () => {
  it("API-MINE-01: returns only the caller's tickets, newest purchase first, with event/status/code", async () => {
    const event1 = publishedEvent("Show A");
    const event2 = publishedEvent("Show B");
    const t1 = ticketFor(event1.id, PARTICIPANT_A);
    await sleepOneTick();
    const t2 = ticketFor(event2.id, PARTICIPANT_A);
    const t3 = ticketFor(event1.id, PARTICIPANT_B);

    const eventRepository = new FakeEventRepository([event1, event2]);
    const ticketRepository = new FakeTicketRepository([t1, t2, t3]);
    const useCase = new ListMyTicketsUseCase(ticketRepository, eventRepository);

    const output = await useCase.execute({ participantId: PARTICIPANT_A, page: 1, pageSize: 50 });

    expect(output.tickets.map((ticket) => ticket.id)).toEqual([t2.id, t1.id]);
    expect(output.tickets[0]).toEqual({
      id: t2.id,
      code: t2.code,
      status: "pending",
      event: { id: event2.id, name: event2.name, startsAt: event2.startsAt, venue: event2.venue },
    });
    expect(output.tickets.some((ticket) => ticket.id === t3.id)).toBe(false);
  });

  it("API-MINE-02: a ticket with no participant (partner-API purchase) never appears", async () => {
    const event = publishedEvent("Show C");
    const own = ticketFor(event.id, PARTICIPANT_A);
    const partnerTicket = ticketFor(event.id, null);

    const eventRepository = new FakeEventRepository([event]);
    const ticketRepository = new FakeTicketRepository([own, partnerTicket]);
    const useCase = new ListMyTicketsUseCase(ticketRepository, eventRepository);

    const output = await useCase.execute({ participantId: PARTICIPANT_A, page: 1, pageSize: 50 });

    expect(output.tickets.map((ticket) => ticket.id)).toEqual([own.id]);
  });

  it("returns an empty list when the participant owns no ticket", async () => {
    const eventRepository = new FakeEventRepository([]);
    const ticketRepository = new FakeTicketRepository([]);
    const useCase = new ListMyTicketsUseCase(ticketRepository, eventRepository);

    const output = await useCase.execute({ participantId: PARTICIPANT_A, page: 1, pageSize: 50 });

    expect(output.tickets).toEqual([]);
  });
});

function sleepOneTick(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 2));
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
    return Promise.resolve(
      [...this.byId.values()]
        .filter((ticket) => ticket.participantId === participantId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    );
  }

  listByEvent(eventId: string): Promise<Ticket[]> {
    return Promise.resolve([...this.byId.values()].filter((ticket) => ticket.eventId === eventId));
  }
}
