import { NotFoundError } from "@/domain/_shared/errors";
import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { GetTicketForPartnerInput, GetTicketForPartnerOutput } from "./get-ticket-for-partner.dto";

const PARTNER_TICKET_ID_PREFIX = "tkt_";
const PARTNER_EVENT_ID_PREFIX = "evt_";

/**
 * Consulta de ingresso para a API de parceiros (F09) — qualquer canal de
 * venda (vitrine ou API), mesmo agregado Ticket de F04. Ver contract.md F09
 * API-LOOKUP-01/02.
 */
export class GetTicketForPartnerUseCase {
  constructor(private readonly ticketRepository: TicketRepository) {}

  async execute(input: GetTicketForPartnerInput): Promise<GetTicketForPartnerOutput> {
    const ticket = await this.ticketRepository.findById(input.ticketId);
    if (!ticket) {
      throw new NotFoundError("TICKET_NOT_FOUND", `ticket "${input.ticketId}" was not found`);
    }

    return {
      ticketId: `${PARTNER_TICKET_ID_PREFIX}${ticket.id}`,
      code: ticket.code,
      eventId: `${PARTNER_EVENT_ID_PREFIX}${ticket.eventId}`,
      status: ticket.status,
      checkedIn: ticket.checkedIn,
    };
  }
}
