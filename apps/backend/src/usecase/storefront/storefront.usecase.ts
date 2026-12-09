import type { EventRepository } from "@/domain/event/event.repository";
import { Ticket } from "@/domain/ticket/ticket.entity";
import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { StorefrontInput, StorefrontOutput } from "./storefront.dto";

export class StorefrontUseCase {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly ticketRepository: TicketRepository,
  ) {}

  async execute(_input: StorefrontInput): Promise<StorefrontOutput> {
    const events = await this.eventRepository.listPublished();

    const summaries = await Promise.all(
      events.map(async (event) => {
        const tickets = await this.ticketRepository.listByEvent(event.id);
        const occupiedSeats = tickets.filter((ticket) => Ticket.isOccupyingSeat(ticket.status)).length;

        return {
          id: event.id,
          name: event.name,
          startsAt: event.startsAt,
          venue: event.venue,
          priceCents: event.priceCents,
          availableSeats: event.availableSeats(occupiedSeats),
        };
      }),
    );

    // Garante a ordenação mesmo que a implementação do repositório não a aplique
    // (defesa contra fakes de teste e ordenação só por conveniência da query real).
    summaries.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());

    return { events: summaries };
  }
}
