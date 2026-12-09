import { describe, expect, it } from "vitest";
import { NotFoundError } from "@/domain/_shared/errors";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import type { PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";
import { PurchaseTicketUseCase } from "./purchase-ticket.usecase";
import { ResolveGatewayOutcomeUseCase } from "./resolve-gateway-outcome.usecase";
import { CheckInTicketUseCase } from "./check-in-ticket.usecase";

const ORGANIZER_A = "organizer-a";
const ORGANIZER_B = "organizer-b";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

function publishedEvent(organizerId = ORGANIZER_A): Event {
  const event = Event.create({
    organizerId,
    name: "Jazz no Porão",
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal: 10,
    priceCents: 10000,
  });
  event.publish();
  return event;
}

// A ação real de cancelamento pertence a F07, fora do fechamento de dependência
// desta feature — o valor "cancelled" em si é de Event.status (F02, já em
// closure). Ver spec F06 Prerequisites / Decisão.
function cancelledEvent(organizerId = ORGANIZER_A): Event {
  const draft = Event.create({
    organizerId,
    name: "Evento Cancelado",
    startsAt: futureDate(10),
    venue: "Bar Y",
    capacityTotal: 10,
    priceCents: 10000,
  });
  return Event.restore({ ...draft.toSnapshot(), organizerId, createdAt: new Date(), updatedAt: new Date(), status: "cancelled" });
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

function buildUseCase(events: Event[], tickets: Ticket[]): CheckInTicketUseCase {
  return new CheckInTicketUseCase(new FakeEventRepository(events), new FakeTicketRepository(tickets));
}

describe("CheckInTicketUseCase", () => {
  it("API-CHECKIN-01: a code from a different event is treated as invalid", async () => {
    const e1 = publishedEvent();
    const e2 = publishedEvent();
    const t2 = confirmedTicket(e2.id);
    const useCase = buildUseCase([e1, e2], [t2]);

    const output = await useCase.execute({ eventId: e1.id, organizerId: ORGANIZER_A, code: t2.code });

    expect(output.result).toBe("invalid");
  });

  it("API-CHECKIN-02: a cancelled event takes precedence over an otherwise valid ticket", async () => {
    const e2 = cancelledEvent();
    const t2 = confirmedTicket(e2.id);
    const useCase = buildUseCase([e2], [t2]);

    const output = await useCase.execute({ eventId: e2.id, organizerId: ORGANIZER_A, code: t2.code });

    expect(output.result).toBe("event_cancelled");
  });

  it("API-CHECKIN-03: an unconfirmed (pending) ticket is rejected", async () => {
    const e3 = publishedEvent();
    const t3 = pendingTicket(e3.id);
    const useCase = buildUseCase([e3], [t3]);

    const output = await useCase.execute({ eventId: e3.id, organizerId: ORGANIZER_A, code: t3.code });

    expect(output.result).toBe("not_confirmed");
  });

  it("API-CHECKIN-04: the happy path marks the ticket as checked in", async () => {
    const e1 = publishedEvent();
    const t1 = confirmedTicket(e1.id);
    const ticketRepository = new FakeTicketRepository([t1]);
    const useCase = new CheckInTicketUseCase(new FakeEventRepository([e1]), ticketRepository);

    const output = await useCase.execute({ eventId: e1.id, organizerId: ORGANIZER_A, code: t1.code });

    expect(output.result).toBe("checked_in");
    const stored = await ticketRepository.findById(t1.id);
    expect(stored?.checkedIn).toBe(true);
    expect(stored?.checkedInAt).not.toBeNull();
  });

  it("API-CHECKIN-05: cancelled event precedes not_confirmed in the guard order", async () => {
    const e2 = cancelledEvent();
    const t4 = pendingTicket(e2.id);
    const useCase = buildUseCase([e2], [t4]);

    const output = await useCase.execute({ eventId: e2.id, organizerId: ORGANIZER_A, code: t4.code });

    expect(output.result).toBe("event_cancelled");
  });

  it("API-CHECKIN-06: repeating an already-used code never grants entry again", async () => {
    const e1 = publishedEvent();
    const t1 = confirmedTicket(e1.id);
    const ticketRepository = new FakeTicketRepository([t1]);
    const useCase = new CheckInTicketUseCase(new FakeEventRepository([e1]), ticketRepository);

    const first = await useCase.execute({ eventId: e1.id, organizerId: ORGANIZER_A, code: t1.code });
    expect(first.result).toBe("checked_in");
    const firstCheckedInAt = (await ticketRepository.findById(t1.id))?.checkedInAt;

    const second = await useCase.execute({ eventId: e1.id, organizerId: ORGANIZER_A, code: t1.code });

    expect(second.result).toBe("already_used");
    expect((await ticketRepository.findById(t1.id))?.checkedInAt).toEqual(firstCheckedInAt);
  });

  it("throws EVENT_NOT_FOUND when the event belongs to a different organizer", async () => {
    const event = publishedEvent(ORGANIZER_A);
    const useCase = buildUseCase([event], []);

    await expect(
      useCase.execute({ eventId: event.id, organizerId: ORGANIZER_B, code: "whatever" }),
    ).rejects.toThrow(NotFoundError);
  });
});

describe("F06 <- F04: a purchased ticket is checkable-in only after the gateway confirms it (E2E-CHECKIN-GATEWAY-01)", () => {
  it("rejects check-in while pending, then accepts it once the gateway resolves the same ticket", async () => {
    const event = publishedEvent();
    const eventRepository = new FakeEventRepository([event]);
    const ticketRepository = new FakeTicketRepository([]);
    const checkIn = new CheckInTicketUseCase(eventRepository, ticketRepository);

    // Gateway de F04 sob controle do teste em vez do timer real: o ponto
    // testado aqui é a transição pending -> confirmed observada pelo check-in
    // de F06, não a janela de tempo real do simulador ou a resolução
    // fire-and-forget do callback (já cobertas pelos testes de
    // WRK-GATEWAY-* de F04) — por isso a resolução é invocada diretamente.
    const noopGateway: PaymentGateway = { scheduleResolution: () => {} };
    const resolveGatewayOutcome = new ResolveGatewayOutcomeUseCase(ticketRepository);
    const purchase = new PurchaseTicketUseCase(eventRepository, ticketRepository, noopGateway, resolveGatewayOutcome);

    const purchased = await purchase.execute({
      eventId: event.id,
      cardNumber: "4000000000000001",
      participantId: "participant-1",
    });
    expect(purchased.status).toBe("pending");

    const firstAttempt = await checkIn.execute({
      eventId: event.id,
      organizerId: ORGANIZER_A,
      code: purchased.code,
    });
    expect(firstAttempt.result).toBe("not_confirmed");

    await resolveGatewayOutcome.execute({ ticketId: purchased.ticketId, outcome: "confirmed" });

    const secondAttempt = await checkIn.execute({
      eventId: event.id,
      organizerId: ORGANIZER_A,
      code: purchased.code,
    });
    expect(secondAttempt.result).toBe("checked_in");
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
