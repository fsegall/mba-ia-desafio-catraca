import { NotFoundError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { CheckInTicketInput, CheckInTicketOutput } from "./check-in-ticket.dto";

/**
 * Cadeia de guardas sequenciais de R10: cada condição é checada na ordem
 * exata do brief e a primeira verdadeira decide a mensagem (ver spec F06
 * seção 3). Um código de outro evento é tratado identicamente a "não
 * existe" porque a busca por código já é filtrada contra o eventId aberto.
 */
export class CheckInTicketUseCase {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly ticketRepository: TicketRepository,
  ) {}

  async execute(input: CheckInTicketInput): Promise<CheckInTicketOutput> {
    const event = await this.eventRepository.findByIdForOrganizer(input.eventId, input.organizerId);
    if (!event) {
      throw new NotFoundError("EVENT_NOT_FOUND", `event "${input.eventId}" not found for this organizer`);
    }

    const ticket = await this.ticketRepository.findByCode(input.code);
    if (!ticket || ticket.eventId !== event.id) {
      return { result: "invalid" };
    }

    if (event.status === "cancelled") {
      return { result: "event_cancelled" };
    }

    if (ticket.status !== "confirmed") {
      return { result: "not_confirmed" };
    }

    if (ticket.checkedIn) {
      return { result: "already_used" };
    }

    ticket.checkIn();
    await this.ticketRepository.update(ticket);

    return { result: "checked_in" };
  }
}
