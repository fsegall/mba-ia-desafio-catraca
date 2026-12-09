import { describe, expect, it } from "vitest";
import { NotFoundError, UnprocessableEntityError } from "@/domain/_shared/errors";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import type { GatewayOutcome, PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";
import { PurchaseTicketUseCase } from "@/usecase/ticket/purchase-ticket.usecase";
import { ResolveGatewayOutcomeUseCase } from "@/usecase/ticket/resolve-gateway-outcome.usecase";
import { CascadeTicketsUseCase } from "@/usecase/ticket/cascade-tickets.usecase";
import { CancelEventUseCase } from "./cancel-event.usecase";

const ORGANIZER_A = "organizer-a";
const ORGANIZER_B = "organizer-b";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

function publishedEvent(overrides: Partial<Parameters<typeof Event.create>[0]> = {}): Event {
  const event = Event.create({
    organizerId: ORGANIZER_A,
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

function draftEvent(): Event {
  return Event.create({
    organizerId: ORGANIZER_A,
    name: "Ainda rascunho",
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal: 2,
    priceCents: 10000,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Double local do gateway (real setTimeout, sem clock mockado) — ver nota na API-CANCEL-04 abaixo sobre por que não importa infra/. */
class SlowConfirmingGateway implements PaymentGateway {
  constructor(private readonly delayMs: number) {}

  scheduleResolution(_cardNumber: string, onResolved: (outcome: GatewayOutcome) => void): void {
    setTimeout(() => onResolved("confirmed"), this.delayMs);
  }
}

describe("CancelEventUseCase", () => {
  it("cancels a published event (API-CANCEL-01)", async () => {
    const event = publishedEvent();
    const eventRepository = new FakeEventRepository([event]);
    const ticketRepository = new FakeTicketRepository();
    const useCase = new CancelEventUseCase(eventRepository, new CascadeTicketsUseCase(ticketRepository));

    const output = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect(output.event.status).toBe("cancelled");
    expect((await eventRepository.findById(event.id))?.status).toBe("cancelled");
  });

  it("rejects cancelling a draft event (API-CANCEL-05)", async () => {
    const draft = draftEvent();
    const eventRepository = new FakeEventRepository([draft]);
    const useCase = new CancelEventUseCase(eventRepository, new CascadeTicketsUseCase(new FakeTicketRepository()));

    await expect(useCase.execute({ eventId: draft.id, organizerId: ORGANIZER_A })).rejects.toThrow(
      UnprocessableEntityError,
    );
    expect((await eventRepository.findById(draft.id))?.status).toBe("draft");
  });

  it("rejects cancelling an already-cancelled event (API-CANCEL-05)", async () => {
    const event = publishedEvent();
    event.cancel();
    const eventRepository = new FakeEventRepository([event]);
    const useCase = new CancelEventUseCase(eventRepository, new CascadeTicketsUseCase(new FakeTicketRepository()));

    await expect(useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A })).rejects.toThrow(
      UnprocessableEntityError,
    );
  });

  it("returns EVENT_NOT_FOUND for another organizer's event", async () => {
    const event = publishedEvent();
    const eventRepository = new FakeEventRepository([event]);
    const useCase = new CancelEventUseCase(eventRepository, new CascadeTicketsUseCase(new FakeTicketRepository()));

    await expect(useCase.execute({ eventId: event.id, organizerId: ORGANIZER_B })).rejects.toThrow(NotFoundError);
  });

  it("cascades every ticket of the event within the same call (API-CANCEL-02/03)", async () => {
    const event = publishedEvent();
    const confirmed = Ticket.create({
      eventId: event.id,
      participantId: "p1",
      buyerEmail: null,
      priceCentsPaid: 10000,
      code: TicketCode.generate().value,
    });
    confirmed.confirm();
    const pending = Ticket.create({
      eventId: event.id,
      participantId: "p2",
      buyerEmail: null,
      priceCentsPaid: 10000,
      code: TicketCode.generate().value,
    });
    const declined = Ticket.create({
      eventId: event.id,
      participantId: "p3",
      buyerEmail: null,
      priceCentsPaid: 10000,
      code: TicketCode.generate().value,
    });
    declined.decline();

    const eventRepository = new FakeEventRepository([event]);
    const ticketRepository = new FakeTicketRepository([confirmed, pending, declined]);
    const useCase = new CancelEventUseCase(eventRepository, new CascadeTicketsUseCase(ticketRepository));

    await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect((await ticketRepository.findById(confirmed.id))?.status).toBe("refunded");
    expect((await ticketRepository.findById(pending.id))?.status).toBe("cancelled");
    expect((await ticketRepository.findById(declined.id))?.status).toBe("declined");
  });

  // F07 ← F04: um ticket comprado com um gateway de resposta lenta (o
  // "cartão final 0003/0004" do contrato de F04, aqui reproduzido por um
  // double local em vez do PaymentGatewaySimulator de infra/ — usecase/ não
  // pode depender de infra/, ver dependency rule) é cancelado pela cascata
  // antes do gateway resolver; quando a resolução tardia chega,
  // ResolveGatewayOutcomeUseCase já encontra o ticket fora de "pending" e
  // descarta a escrita (WRK-GATEWAY-04 de F04) — a cascata é a última
  // palavra (R11). O double usa um setTimeout real (sem mockar o relógio),
  // só com um delay bem menor que os 30-40s reais, pra manter o teste rápido
  // mas ainda exercitando uma corrida de fato.
  it("discards a late gateway response that arrives after the cascade (API-CANCEL-04)", async () => {
    const event = publishedEvent({ capacityTotal: 2 });
    const eventRepository = new FakeEventRepository([event]);
    const ticketRepository = new FakeTicketRepository();
    const resolveGatewayOutcome = new ResolveGatewayOutcomeUseCase(ticketRepository);
    const gateway = new SlowConfirmingGateway(40);
    const purchaseTicket = new PurchaseTicketUseCase(eventRepository, ticketRepository, gateway, resolveGatewayOutcome);
    const cancelEvent = new CancelEventUseCase(eventRepository, new CascadeTicketsUseCase(ticketRepository));

    const purchase = await purchaseTicket.execute({
      eventId: event.id,
      cardNumber: "4000000000000003", // final 0003 (slow card, per o contrato de F04); o double abaixo ignora o dígito e só é lento
    });
    expect(purchase.status).toBe("pending");

    // Cancela antes do gateway resolver — a cascata move o ticket pra "cancelled".
    await cancelEvent.execute({ eventId: event.id, organizerId: ORGANIZER_A });
    expect((await ticketRepository.findById(purchase.ticketId))?.status).toBe("cancelled");

    // Espera a resolução tardia do gateway efetivamente chegar.
    await sleep(60);

    expect((await ticketRepository.findById(purchase.ticketId))?.status).toBe("cancelled");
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
