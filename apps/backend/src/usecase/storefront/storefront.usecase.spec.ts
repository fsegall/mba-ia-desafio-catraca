import { describe, expect, it } from "vitest";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type {
  CreateTicketIfCapacityAvailableInput,
  TicketRepository,
} from "@/domain/ticket/ticket.repository";
import { StorefrontUseCase } from "./storefront.usecase";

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
  // Event não tem `cancel()` (ação de F07, não implementada ainda) — usa o
  // seam de restauração pra simular o estado persistido, igual contract.md
  // de F03 prevê pra fixtures desta feature.
  const draft = draftEvent();
  return Event.restore({ ...draft.toSnapshot(), organizerId: ORGANIZER_A, status: "cancelled", createdAt: new Date(), updatedAt: new Date() });
}

describe("StorefrontUseCase", () => {
  it("lists only published events, excluding draft and cancelled", async () => {
    const published = publishedEvent();
    const draft = draftEvent();
    const cancelled = cancelledEvent();
    const useCase = new StorefrontUseCase(
      new FakeEventRepository([published, draft, cancelled]),
      new FakeTicketRepository(),
    );

    const output = await useCase.execute({});

    expect(output.events).toHaveLength(1);
    expect(output.events[0]?.id).toBe(published.id);
  });

  it("orders events by startsAt ascending", async () => {
    const later = publishedEvent({ startsAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000) });
    const sooner = publishedEvent({ startsAt: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000) });
    const useCase = new StorefrontUseCase(
      new FakeEventRepository([later, sooner]),
      new FakeTicketRepository(),
    );

    const output = await useCase.execute({});

    expect(output.events.map((event) => event.id)).toEqual([sooner.id, later.id]);
  });

  it("computes availableSeats from pending/confirmed tickets, ignoring other statuses", async () => {
    const event = publishedEvent({ capacityTotal: 2 });
    const ticketRepository = new FakeTicketRepository();
    await ticketRepository.createIfCapacityAvailable({
      eventId: event.id,
      participantId: "participant-1",
      buyerEmail: null,
      priceCentsPaid: 10000,
    });
    const declined = Ticket.create({
      eventId: event.id,
      participantId: "participant-2",
      buyerEmail: null,
      priceCentsPaid: 10000,
      code: TicketCode.generate().value,
    });
    declined.decline();
    await ticketRepository.update(declined);

    const useCase = new StorefrontUseCase(new FakeEventRepository([event]), ticketRepository);
    const output = await useCase.execute({});

    expect(output.events[0]?.availableSeats).toBe(1);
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
