import { describe, expect, it } from "vitest";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import { CascadeTicketsUseCase } from "./cascade-tickets.usecase";

const EVENT_ID = "event-1";

function pendingTicket(): Ticket {
  return Ticket.create({
    eventId: EVENT_ID,
    participantId: "participant-1",
    buyerEmail: null,
    priceCentsPaid: 5000,
    code: TicketCode.generate().value,
  });
}

function confirmedTicket(): Ticket {
  const ticket = pendingTicket();
  ticket.confirm();
  return ticket;
}

function declinedTicket(): Ticket {
  const ticket = pendingTicket();
  ticket.decline();
  return ticket;
}

describe("CascadeTicketsUseCase", () => {
  it("resolves confirmed tickets to refunded and pending tickets to cancelled (R11)", async () => {
    const confirmed = confirmedTicket();
    const pending = pendingTicket();
    const ticketRepository = new FakeTicketRepository([confirmed, pending]);
    const useCase = new CascadeTicketsUseCase(ticketRepository);

    const output = await useCase.execute({ eventId: EVENT_ID });

    expect(output).toEqual({ refundedCount: 1, cancelledCount: 1 });
    expect((await ticketRepository.findById(confirmed.id))?.status).toBe("refunded");
    expect((await ticketRepository.findById(pending.id))?.status).toBe("cancelled");
  });

  it("leaves tickets already in a final state untouched", async () => {
    const declined = declinedTicket();
    const ticketRepository = new FakeTicketRepository([declined]);
    const useCase = new CascadeTicketsUseCase(ticketRepository);

    const output = await useCase.execute({ eventId: EVENT_ID });

    expect(output).toEqual({ refundedCount: 0, cancelledCount: 0 });
    expect((await ticketRepository.findById(declined.id))?.status).toBe("declined");
  });

  it("only resolves tickets belonging to the target event", async () => {
    const pendingOtherEvent = Ticket.create({
      eventId: "event-2",
      participantId: null,
      buyerEmail: "bob@example.com",
      priceCentsPaid: 5000,
      code: TicketCode.generate().value,
    });
    const ticketRepository = new FakeTicketRepository([pendingOtherEvent]);
    const useCase = new CascadeTicketsUseCase(ticketRepository);

    const output = await useCase.execute({ eventId: EVENT_ID });

    expect(output).toEqual({ refundedCount: 0, cancelledCount: 0 });
    expect((await ticketRepository.findById(pendingOtherEvent.id))?.status).toBe("pending");
  });

  it("is a no-op for an event with no tickets", async () => {
    const ticketRepository = new FakeTicketRepository([]);
    const useCase = new CascadeTicketsUseCase(ticketRepository);

    const output = await useCase.execute({ eventId: EVENT_ID });

    expect(output).toEqual({ refundedCount: 0, cancelledCount: 0 });
  });
});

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
