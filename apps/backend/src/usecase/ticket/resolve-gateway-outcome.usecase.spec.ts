import { describe, expect, it } from "vitest";
import { Ticket } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import { ResolveGatewayOutcomeUseCase } from "./resolve-gateway-outcome.usecase";

function pendingTicket(): Ticket {
  return Ticket.create({
    eventId: "event-1",
    participantId: "participant-1",
    buyerEmail: null,
    priceCentsPaid: 10000,
    code: TicketCode.generate().value,
  });
}

describe("ResolveGatewayOutcomeUseCase", () => {
  it("confirms a pending ticket when the gateway approves", async () => {
    const ticket = pendingTicket();
    const ticketRepository = new FakeTicketRepository([ticket]);
    const useCase = new ResolveGatewayOutcomeUseCase(ticketRepository);

    const output = await useCase.execute({ ticketId: ticket.id, outcome: "confirmed" });

    expect(output.applied).toBe(true);
    expect((await ticketRepository.findById(ticket.id))?.status).toBe("confirmed");
  });

  it("declines a pending ticket when the gateway refuses, freeing the seat", async () => {
    const ticket = pendingTicket();
    const ticketRepository = new FakeTicketRepository([ticket]);
    const useCase = new ResolveGatewayOutcomeUseCase(ticketRepository);

    const output = await useCase.execute({ ticketId: ticket.id, outcome: "declined" });

    expect(output.applied).toBe(true);
    expect((await ticketRepository.findById(ticket.id))?.status).toBe("declined");
  });

  it("discards a stale resolution for a ticket that is no longer pending", async () => {
    const ticket = pendingTicket();
    ticket.decline();
    const ticketRepository = new FakeTicketRepository([ticket]);
    const useCase = new ResolveGatewayOutcomeUseCase(ticketRepository);

    const output = await useCase.execute({ ticketId: ticket.id, outcome: "confirmed" });

    expect(output.applied).toBe(false);
    expect((await ticketRepository.findById(ticket.id))?.status).toBe("declined");
  });

  it("discards a resolution for an unknown ticket without raising", async () => {
    const ticketRepository = new FakeTicketRepository([]);
    const useCase = new ResolveGatewayOutcomeUseCase(ticketRepository);

    const output = await useCase.execute({ ticketId: "missing", outcome: "confirmed" });

    expect(output.applied).toBe(false);
  });
});

class FakeTicketRepository implements TicketRepository {
  private readonly byId = new Map<string, Ticket>();

  constructor(seed: Ticket[]) {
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
