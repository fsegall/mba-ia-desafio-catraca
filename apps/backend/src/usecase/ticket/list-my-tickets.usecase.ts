import { UnexpectedAppError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { ListMyTicketsInput, ListMyTicketsOutput } from "./list-my-tickets.dto";

/**
 * Tickets bought through the partner API (F09) never have a `participantId`
 * (null), so `findByParticipant` already excludes them structurally — no
 * extra filter needed here (ver spec F05 Decisão 1). Ordering (most recent
 * purchase first) comes from `TicketRepository.findByParticipant` itself.
 */
export class ListMyTicketsUseCase {
  constructor(
    private readonly ticketRepository: TicketRepository,
    private readonly eventRepository: EventRepository,
  ) {}

  async execute(input: ListMyTicketsInput): Promise<ListMyTicketsOutput> {
    const allTickets = await this.ticketRepository.findByParticipant(input.participantId);

    // In-memory slice: `TicketRepository.findByParticipant` has no DB-level
    // offset (one participant's own tickets is never a large set), but the
    // use case still honors `page`/`pageSize` for consistency with other
    // list use cases — see `list-my-tickets.dto.ts`.
    const start = (input.page - 1) * input.pageSize;
    const tickets = allTickets.slice(start, start + input.pageSize);

    const withEvents = await Promise.all(
      tickets.map(async (ticket) => {
        const event = await this.eventRepository.findById(ticket.eventId);
        if (!event) {
          throw new UnexpectedAppError(
            `ticket "${ticket.id}" references missing event "${ticket.eventId}"`,
          );
        }
        return {
          id: ticket.id,
          code: ticket.code,
          status: ticket.status,
          event: { id: event.id, name: event.name, startsAt: event.startsAt, venue: event.venue },
        };
      }),
    );

    return { tickets: withEvents };
  }
}
