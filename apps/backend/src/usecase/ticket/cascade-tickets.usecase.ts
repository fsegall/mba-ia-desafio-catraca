import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { CascadeTicketsInput, CascadeTicketsOutput } from "./cascade-tickets.dto";

/**
 * Resolve, dentro da mesma operação de cancelamento de evento (F07, R11),
 * toda a ocupação pendente/confirmada daquele evento para um estado final:
 * `confirmed` → `refunded`, `pending` → `cancelled`. Tickets já em estado
 * final (`declined`, `cancelled`, `refunded`) são deixados intactos — a
 * cascata nunca revisita uma decisão já tomada.
 *
 * Executar isso antes da resposta HTTP (chamada síncrona, sem fila) é o que
 * torna a janela de 10s do R11 trivial de cumprir, e é o que garante que uma
 * resposta tardia do gateway (F04) encontre o ticket já fora de `pending` —
 * a checagem de status pré-existente em `ResolveGatewayOutcomeUseCase`
 * (WRK-GATEWAY-04 de F04) descarta a escrita nesse caso.
 */
export class CascadeTicketsUseCase {
  constructor(private readonly ticketRepository: TicketRepository) {}

  async execute(input: CascadeTicketsInput): Promise<CascadeTicketsOutput> {
    const tickets = await this.ticketRepository.listByEvent(input.eventId);

    let refundedCount = 0;
    let cancelledCount = 0;

    for (const ticket of tickets) {
      if (ticket.status === "confirmed") {
        ticket.refund();
        await this.ticketRepository.update(ticket);
        refundedCount++;
        continue;
      }
      if (ticket.status === "pending") {
        ticket.cancel();
        await this.ticketRepository.update(ticket);
        cancelledCount++;
      }
    }

    return { refundedCount, cancelledCount };
  }
}
