import { describe, expect, it } from "vitest";
import { NotFoundError } from "@/domain/_shared/errors";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type {
  CreateTicketIfCapacityAvailableInput,
  TicketRepository,
} from "@/domain/ticket/ticket.repository";
import { StorefrontDetailUseCase } from "./storefront-detail.usecase";

const ORGANIZER_A = "organizer-a";

function publishedEvent(capacityTotal = 1): Event {
  const event = Event.create({
    organizerId: ORGANIZER_A,
    name: "Jazz no Porão",
    startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    venue: "Bar X",
    capacityTotal,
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

describe("StorefrontDetailUseCase", () => {
  it("returns a published event with its available seats", async () => {
    const event = publishedEvent();
    const useCase = new StorefrontDetailUseCase(new FakeEventRepository([event]), new FakeTicketRepository());

    const output = await useCase.execute({ eventId: event.id });

    expect(output.event.id).toBe(event.id);
    expect(output.event.availableSeats).toBe(1);
  });

  it("throws EVENT_NOT_FOUND for a draft event", async () => {
    const event = draftEvent();
    const useCase = new StorefrontDetailUseCase(new FakeEventRepository([event]), new FakeTicketRepository());

    await expect(useCase.execute({ eventId: event.id })).rejects.toThrow(NotFoundError);
  });

  it("throws EVENT_NOT_FOUND for a cancelled event", async () => {
    const event = cancelledEvent();
    const useCase = new StorefrontDetailUseCase(new FakeEventRepository([event]), new FakeTicketRepository());

    await expect(useCase.execute({ eventId: event.id })).rejects.toThrow(NotFoundError);
  });

  it("throws EVENT_NOT_FOUND for a nonexistent event", async () => {
    const useCase = new StorefrontDetailUseCase(new FakeEventRepository([]), new FakeTicketRepository());

    await expect(useCase.execute({ eventId: "does-not-exist" })).rejects.toThrow(NotFoundError);
  });

  it("reports availableSeats: 0 for a sold-out event while still returning it", async () => {
    const event = publishedEvent(1);
    const ticketRepository = new FakeTicketRepository();
    await ticketRepository.createIfCapacityAvailable({
      eventId: event.id,
      participantId: "participant-1",
      buyerEmail: null,
      priceCentsPaid: 10000,
    });
    const useCase = new StorefrontDetailUseCase(new FakeEventRepository([event]), ticketRepository);

    const output = await useCase.execute({ eventId: event.id });

    expect(output.event.availableSeats).toBe(0);
    expect(output.event.id).toBe(event.id);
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
