import { NotFoundError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import { Ticket } from "@/domain/ticket/ticket.entity";
import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { StorefrontDetailInput, StorefrontDetailOutput } from "./storefront-detail.dto";

export class StorefrontDetailUseCase {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly ticketRepository: TicketRepository,
  ) {}

  async execute(input: StorefrontDetailInput): Promise<StorefrontDetailOutput> {
    const event = await this.eventRepository.findById(input.eventId);

    // Inexistente, rascunho ou cancelado: mesmo 404, mesma mensagem — não
    // revela a existência do evento a quem acessa a URL direta sem permissão
    // de organizador (ver spec F03 Decisão 4).
    if (!event || event.status !== "published") {
      throw new NotFoundError("EVENT_NOT_FOUND", `event "${input.eventId}" not found`);
    }

    const tickets = await this.ticketRepository.listByEvent(event.id);
    const occupiedSeats = tickets.filter((ticket) => Ticket.isOccupyingSeat(ticket.status)).length;
    const availableSeats = event.availableSeats(occupiedSeats);

    return {
      event: {
        id: event.id,
        name: event.name,
        startsAt: event.startsAt,
        venue: event.venue,
        priceCents: event.priceCents,
        availableSeats,
      },
    };
  }
}
