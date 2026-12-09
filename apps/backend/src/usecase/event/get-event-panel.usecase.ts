import { NotFoundError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import { Ticket } from "@/domain/ticket/ticket.entity";
import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { GetEventPanelInput, GetEventPanelOutput } from "./get-event-panel.dto";

export class GetEventPanelUseCase {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly ticketRepository: TicketRepository,
  ) {}

  async execute(input: GetEventPanelInput): Promise<GetEventPanelOutput> {
    const event = await this.eventRepository.findByIdForOrganizer(input.eventId, input.organizerId);
    if (!event) {
      throw new NotFoundError("EVENT_NOT_FOUND", `event "${input.eventId}" not found for this organizer`);
    }

    const tickets = await this.ticketRepository.listByEvent(event.id);

    // Reduz as seis contagens numa única passada (spec F08 Decisão 1): nenhum
    // contador é incremental/persistido, é sempre recomputado dos tickets
    // reais, o que torna o painel equivalente por construção a uma contagem
    // independente feita direto no banco (R12).
    let confirmed = 0;
    let pending = 0;
    let checkedIn = 0;
    let revenueCents = 0;
    let refunded = 0;
    let occupiedSeats = 0;

    for (const ticket of tickets) {
      if (Ticket.isOccupyingSeat(ticket.status)) occupiedSeats += 1;

      switch (ticket.status) {
        case "confirmed":
          confirmed += 1;
          // Soma o preço pago no momento da compra (snapshot de F04), não o
          // preço vigente do evento — uma edição posterior de preço (F02)
          // nunca altera a receita já contabilizada (spec F08 Decisão 2).
          revenueCents += ticket.priceCentsPaid;
          // Check-ins são subconjunto de confirmados, nunca contagem
          // independente (spec F08 Decisão 3; PRD Cross-Feature F08<-F06).
          if (ticket.checkedIn) checkedIn += 1;
          break;
        case "pending":
          pending += 1;
          break;
        case "refunded":
          refunded += 1;
          break;
        default:
          // "declined" e "cancelled" não contribuem para nenhuma das seis
          // contagens do painel (R12) — já não ocupam vaga nem geraram receita.
          break;
      }
    }

    return {
      confirmed,
      pending,
      checkedIn,
      // Reaproveita exatamente o cálculo de F03/F04: capacidade - ocupação
      // (pending+confirmed), nunca uma fórmula paralela (spec F08 Decisão 4).
      availableSeats: event.availableSeats(occupiedSeats),
      revenueCents,
      refunded,
    };
  }
}
