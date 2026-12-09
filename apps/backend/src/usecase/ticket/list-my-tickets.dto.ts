import type { PageInput } from "@/domain/_shared/pagination";
import type { TicketStatus } from "@/domain/ticket/ticket.entity";

// `PageInput` is accepted for consistency with every other list use case
// (ver `ListMyEventsInput`) and to bound the in-memory slice below, but the
// HTTP contract (spec F05 § 5, contract.md Coverage Manifest) returns a flat
// `{ tickets: [...] }` with no page metadata — small enough lists (one
// participant's own tickets) that pagination isn't part of the product
// decision here (ver spec F05 § 3 "Sem tempo real").
export type ListMyTicketsInput = { participantId: string } & PageInput;

export type ListMyTicketsOutput = {
  tickets: Array<{
    id: string;
    code: string;
    status: TicketStatus;
    event: { id: string; name: string; startsAt: Date; venue: string };
  }>;
};
