import { describe, expect, it } from "vitest";
import { ConflictError, NotFoundError, UnprocessableEntityError } from "@/domain/_shared/errors";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import type { PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";
import { PurchaseTicketUseCase } from "./purchase-ticket.usecase";
import { ResolveGatewayOutcomeUseCase } from "./resolve-gateway-outcome.usecase";

const ORGANIZER_ID = "organizer-a";
const VALID_CARD = "4000000000000001";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

function publishedEvent(overrides: Partial<Parameters<typeof Event.create>[0]> = {}): Event {
  const event = Event.create({
    organizerId: ORGANIZER_ID,
    name: "Jazz no Porão",
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal: 2,
    priceCents: 10000,
    ...overrides,
  });
  event.publish();
  return event;
}

function buildUseCase(args: {
  events?: Event[];
  capacityTotal: number;
  gateway?: PaymentGateway;
}): { useCase: PurchaseTicketUseCase; ticketRepository: FakeTicketRepository } {
  const eventRepository = new FakeEventRepository(args.events ?? [publishedEvent()]);
  const ticketRepository = new FakeTicketRepository(args.capacityTotal);
  const gateway = args.gateway ?? new NoopPaymentGateway();
  const resolveGatewayOutcome = new ResolveGatewayOutcomeUseCase(ticketRepository);
  const useCase = new PurchaseTicketUseCase(eventRepository, ticketRepository, gateway, resolveGatewayOutcome);
  return { useCase, ticketRepository };
}

describe("PurchaseTicketUseCase", () => {
  it("creates a pending ticket and occupies a seat immediately", async () => {
    const event = publishedEvent({ priceCents: 5000 });
    const { useCase, ticketRepository } = buildUseCase({ events: [event], capacityTotal: 2 });

    const output = await useCase.execute({ eventId: event.id, cardNumber: VALID_CARD, participantId: "p1" });

    expect(output.status).toBe("pending");
    expect(output.code).toHaveLength(8);
    const persisted = await ticketRepository.findById(output.ticketId);
    expect(persisted?.priceCentsPaid).toBe(5000);
    expect(await ticketRepository.listByEvent(event.id)).toHaveLength(1);
  });

  it("rejects card without 16 digits before creating a ticket", async () => {
    const event = publishedEvent();
    const { useCase, ticketRepository } = buildUseCase({ events: [event], capacityTotal: 2 });

    await expect(useCase.execute({ eventId: event.id, cardNumber: "123" })).rejects.toThrow(
      UnprocessableEntityError,
    );

    expect(await ticketRepository.listByEvent(event.id)).toHaveLength(0);
  });

  it("rejects an unpublished event", async () => {
    const draft = Event.create({
      organizerId: ORGANIZER_ID,
      name: "Ainda rascunho",
      startsAt: futureDate(10),
      venue: "Bar X",
      capacityTotal: 2,
      priceCents: 10000,
    });
    const { useCase } = buildUseCase({ events: [draft], capacityTotal: 2 });

    await expect(useCase.execute({ eventId: draft.id, cardNumber: VALID_CARD })).rejects.toThrow(NotFoundError);
  });

  it("rejects an unknown event id", async () => {
    const { useCase } = buildUseCase({ events: [], capacityTotal: 2 });

    await expect(useCase.execute({ eventId: "missing", cardNumber: VALID_CARD })).rejects.toThrow(NotFoundError);
  });

  it("delegates the capacity guarantee to the repository transaction and rejects when sold out", async () => {
    const event = publishedEvent({ capacityTotal: 1 });
    const { useCase } = buildUseCase({ events: [event], capacityTotal: 1 });

    await useCase.execute({ eventId: event.id, cardNumber: VALID_CARD });

    await expect(useCase.execute({ eventId: event.id, cardNumber: VALID_CARD })).rejects.toThrow(ConflictError);
  });

  it("schedules the gateway resolution without waiting for it", async () => {
    const event = publishedEvent();
    let scheduled = false;
    const gateway: PaymentGateway = {
      scheduleResolution: () => {
        scheduled = true;
      },
    };
    const { useCase } = buildUseCase({ events: [event], capacityTotal: 2, gateway });

    const output = await useCase.execute({ eventId: event.id, cardNumber: VALID_CARD });

    expect(output.status).toBe("pending");
    expect(scheduled).toBe(true);
  });
});

class NoopPaymentGateway implements PaymentGateway {
  scheduleResolution(): void {
    // nada a fazer nos testes que não exercitam a resolução assíncrona
  }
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

