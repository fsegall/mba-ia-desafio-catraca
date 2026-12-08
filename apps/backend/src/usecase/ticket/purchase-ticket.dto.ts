import type { TicketStatus } from "@/domain/ticket/ticket.entity";

export type PurchaseTicketInput = {
  eventId: string;
  cardNumber: string;
  participantId?: string | null;
  buyerEmail?: string | null;
};

export type PurchaseTicketOutput = {
  ticketId: string;
  code: string;
  status: TicketStatus;
};
