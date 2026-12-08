import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { ResolveGatewayOutcomeInput, ResolveGatewayOutcomeOutput } from "./resolve-gateway-outcome.dto";

export class ResolveGatewayOutcomeUseCase {
  constructor(private readonly ticketRepository: TicketRepository) {}

  async execute(input: ResolveGatewayOutcomeInput): Promise<ResolveGatewayOutcomeOutput> {
    const ticket = await this.ticketRepository.findById(input.ticketId);
    if (!ticket || ticket.status !== "pending") {
      return { applied: false };
    }

    if (input.outcome === "confirmed") {
      ticket.confirm();
    } else {
      ticket.decline();
    }

    await this.ticketRepository.update(ticket);
    return { applied: true };
  }
}
