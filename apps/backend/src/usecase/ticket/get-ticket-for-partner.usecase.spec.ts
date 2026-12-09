import { describe, expect, it } from "vitest";
import { NotFoundError } from "@/domain/_shared/errors";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import { GetTicketForPartnerUseCase } from "./get-ticket-for-partner.usecase";

class FakeTicketRepository implements TicketRepository {
  constructor(private readonly ticket: Ticket | null) {}

  createIfCapacityAvailable(_input: CreateTicketIfCapacityAvailableInput): Promise<Ticket | null> {
    throw new Error("not used in this spec");
  }

  update(): Promise<void> {
    throw new Error("not used in this spec");
  }

  findById(id: string): Promise<Ticket | null> {
    return Promise.resolve(this.ticket && this.ticket.id === id ? this.ticket : null);
  }

  findByCode(): Promise<Ticket | null> {
    throw new Error("not used in this spec");
  }

  findByParticipant(): Promise<Ticket[]> {
    throw new Error("not used in this spec");
  }

  listByEvent(): Promise<Ticket[]> {
    throw new Error("not used in this spec");
  }
}

function buildTicket(): Ticket {
  return Ticket.create({
    eventId: "event-1",
    participantId: null,
    buyerEmail: "ana@example.com",
    priceCentsPaid: 5000,
    code: TicketCode.generate().value,
  });
}

describe("GetTicketForPartnerUseCase", () => {
  it("returns a readable tkt_/evt_-prefixed ticket regardless of sales channel", async () => {
    const ticket = buildTicket();
    const useCase = new GetTicketForPartnerUseCase(new FakeTicketRepository(ticket));

    const output = await useCase.execute({ ticketId: ticket.id });

    expect(output).toEqual({
      ticketId: `tkt_${ticket.id}`,
      code: ticket.code,
      eventId: `evt_${ticket.eventId}`,
      status: "pending",
      checkedIn: false,
    });
  });

  it("throws NotFoundError (TICKET_NOT_FOUND) for an unknown ticket id", async () => {
    const useCase = new GetTicketForPartnerUseCase(new FakeTicketRepository(null));

    await expect(useCase.execute({ ticketId: "does-not-exist" })).rejects.toThrow(NotFoundError);
  });
});
