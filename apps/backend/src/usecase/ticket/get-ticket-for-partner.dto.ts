import type { TicketStatus } from "@/domain/ticket/ticket.entity";

export type GetTicketForPartnerInput = {
  /** Id interno (cuid) já sem o prefixo evt_/tkt_ — a remoção é responsabilidade do handler HTTP. */
  ticketId: string;
};

export type GetTicketForPartnerOutput = {
  ticketId: string;
  code: string;
  eventId: string;
  status: TicketStatus;
  checkedIn: boolean;
};
