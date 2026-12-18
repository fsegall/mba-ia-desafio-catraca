import { describe, expect, it } from "vitest";
import { NotFoundError } from "@/domain/_shared/errors";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import type { PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";
import { GetEventPanelUseCase } from "./get-event-panel.usecase";
import { EditEventUseCase } from "./edit-event.usecase";
import { PurchaseTicketUseCase } from "@/usecase/ticket/purchase-ticket.usecase";
import { ResolveGatewayOutcomeUseCase } from "@/usecase/ticket/resolve-gateway-outcome.usecase";

const ORGANIZER_A = "organizer-a";
const ORGANIZER_B = "organizer-b";
const VALID_CARD = "4000000000000001";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

function publishedEvent(overrides: Partial<Parameters<typeof Event.create>[0]> = {}): Event {
  const event = Event.create({
    organizerId: ORGANIZER_A,
    name: "Jazz no Porão",
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal: 10,
    priceCents: 10000,
    ...overrides,
  });
  event.publish();
  return event;
}

/**
 * Ticket.restore é um "test seam" (mesmo princípio usado em Event.restore no
 * seed.ts): checkedIn/cancelled/refunded não têm ação de domínio alcançável
 * dentro do fechamento de dependência desta feature (F06/F07 estão fora),
 * então o fixture é montado diretamente, como o próprio contract.md autoriza.
 */
function restoredTicket(eventId: string, overrides: Partial<Parameters<typeof Ticket.restore>[0]>): Ticket {
  return Ticket.restore({
    id: `ticket-${Math.random().toString(36).slice(2)}`,
    eventId,
    participantId: null,
    buyerEmail: "buyer@example.com",
    priceCentsPaid: 1000,
    code: TicketCode.generate().value,
    status: "pending",
    checkedIn: false,
    checkedInAt: null,
    createdAt: new Date(),
    ...overrides,
  });
}

describe("GetEventPanelUseCase", () => {
  it("API-PANEL-01: all six counts match an independent count over a fixture covering every status", async () => {
    const event = publishedEvent({ capacityTotal: 10 });
    const tickets = [
      restoredTicket(event.id, { status: "pending" }),
      restoredTicket(event.id, { status: "confirmed", checkedIn: false }),
      restoredTicket(event.id, { status: "confirmed", checkedIn: true, checkedInAt: new Date() }),
      restoredTicket(event.id, { status: "declined" }),
      restoredTicket(event.id, { status: "cancelled" }),
      restoredTicket(event.id, { status: "refunded" }),
    ];
    const useCase = new GetEventPanelUseCase(new FakeEventRepository([event]), new FakeTicketRepository(tickets));

    const output = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect(output).toEqual({
      confirmed: 2,
      pending: 1,
      checkedIn: 1,
      // ocupação = pending(1) + confirmed(2) = 3; 10 - 3 = 7.
      availableSeats: 7,
      revenueCents: 2000, // 2 confirmados x 1000 (preço default do fixture)
      refunded: 1,
    });
  });

  it("API-PANEL-02: revenue sums only confirmed tickets, at each one's paid price", async () => {
    const event = publishedEvent({ capacityTotal: 10 });
    const tickets = [
      restoredTicket(event.id, { status: "confirmed", priceCentsPaid: 1000 }),
      restoredTicket(event.id, { status: "confirmed", priceCentsPaid: 1500 }),
      restoredTicket(event.id, { status: "pending", priceCentsPaid: 9999 }),
      restoredTicket(event.id, { status: "declined", priceCentsPaid: 8888 }),
      restoredTicket(event.id, { status: "cancelled", priceCentsPaid: 7777 }),
      restoredTicket(event.id, { status: "refunded", priceCentsPaid: 6666 }),
    ];
    const useCase = new GetEventPanelUseCase(new FakeEventRepository([event]), new FakeTicketRepository(tickets));

    const output = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect(output.revenueCents).toBe(2500);
  });

  it("returns every count zeroed for a fresh event with no tickets", async () => {
    const event = publishedEvent({ capacityTotal: 5 });
    const useCase = new GetEventPanelUseCase(new FakeEventRepository([event]), new FakeTicketRepository([]));

    const output = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect(output).toEqual({
      confirmed: 0,
      pending: 0,
      checkedIn: 0,
      availableSeats: 5,
      revenueCents: 0,
      refunded: 0,
    });
  });

  it("returns availableSeats: 0 for a cancelled event, even with confirmed tickets still on record (R11)", async () => {
    const event = publishedEvent({ capacityTotal: 10 });
    event.cancel();
    const tickets = [
      restoredTicket(event.id, { status: "confirmed" }),
      restoredTicket(event.id, { status: "confirmed" }),
    ];
    const useCase = new GetEventPanelUseCase(new FakeEventRepository([event]), new FakeTicketRepository(tickets));

    const output = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect(output.availableSeats).toBe(0);
  });

  it("returns EVENT_NOT_FOUND when a different organizer requests the panel directly", async () => {
    const event = publishedEvent();
    const useCase = new GetEventPanelUseCase(new FakeEventRepository([event]), new FakeTicketRepository([]));

    await expect(useCase.execute({ eventId: event.id, organizerId: ORGANIZER_B })).rejects.toThrow(NotFoundError);
  });
});

describe("F08 <- F02: editing an event's price does not retroactively change already-recorded revenue (E2E-PRICE-SNAPSHOT-01)", () => {
  it("keeps the first purchase's revenue at its paid price after a price edit, and sums the second at the new price", async () => {
    const event = publishedEvent({ priceCents: 1000, capacityTotal: 10 });
    const eventRepository = new FakeEventRepository([event]);
    const ticketRepository = new FakeTicketRepository([]);
    const occupancyGateway: EventOccupancyPort = {
      getOccupiedSeats: async () => (await ticketRepository.listByEvent(event.id)).filter((t) => Ticket.isOccupyingSeat(t.status)).length,
    };
    const resolveGatewayOutcome = new ResolveGatewayOutcomeUseCase(ticketRepository);
    const noopGateway: PaymentGateway = { scheduleResolution: () => {} };
    const purchase = new PurchaseTicketUseCase(eventRepository, ticketRepository, noopGateway, resolveGatewayOutcome);
    const editEvent = new EditEventUseCase(eventRepository, occupancyGateway);
    const getPanel = new GetEventPanelUseCase(eventRepository, ticketRepository);

    const firstPurchase = await purchase.execute({ eventId: event.id, cardNumber: VALID_CARD });
    await resolveGatewayOutcome.execute({ ticketId: firstPurchase.ticketId, outcome: "confirmed" });

    await editEvent.execute({ eventId: event.id, organizerId: ORGANIZER_A, priceCents: 2000 });

    const secondPurchase = await purchase.execute({ eventId: event.id, cardNumber: VALID_CARD });
    await resolveGatewayOutcome.execute({ ticketId: secondPurchase.ticketId, outcome: "confirmed" });

    const panel = await getPanel.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect(panel.revenueCents).toBe(3000);
    expect(panel.confirmed).toBe(2);
  });
});

describe("F08 <- F04: panel counts stay consistent after a purchase-burst-shaped fixture (E2E-BURST-01 readiness)", () => {
  it("sums pending+confirmed to exactly capacity and leaves availableSeats at 0 when a burst fills every seat", async () => {
    // Não reproduz concorrência real (propriedade já garantida e verificada
    // pela transação de F04 — API-CONCURRENCY-01); exercita a leitura do
    // painel sobre o formato exato de resultado que uma rajada real produz:
    // 5 confirmados, 0 pendentes, 25 recusados, nenhuma vaga sobrando.
    const event = publishedEvent({ capacityTotal: 5 });
    const tickets = [
      ...Array.from({ length: 5 }, () => restoredTicket(event.id, { status: "confirmed", priceCentsPaid: 10000 })),
      ...Array.from({ length: 25 }, () => restoredTicket(event.id, { status: "declined" })),
    ];
    const useCase = new GetEventPanelUseCase(new FakeEventRepository([event]), new FakeTicketRepository(tickets));

    const panel = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect(panel.pending + panel.confirmed).toBe(5);
    expect(panel.availableSeats).toBe(0);
    expect(tickets).toHaveLength(30);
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

  // Sem limite de capacidade por padrão: a transação real (F04,
  // API-CONCURRENCY-01) já garante a invariante de lotação em produção; este
  // fake só precisa criar o ticket para os testes de leitura do painel.
  constructor(
    seed: Ticket[] = [],
    private readonly capacityTotal: number = Number.POSITIVE_INFINITY,
  ) {
    for (const ticket of seed) this.byId.set(ticket.id, ticket);
  }

  createIfCapacityAvailable(input: CreateTicketIfCapacityAvailableInput): Promise<Ticket | null> {
    const occupied = [...this.byId.values()].filter(
      (ticket) => ticket.eventId === input.eventId && Ticket.isOccupyingSeat(ticket.status),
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
