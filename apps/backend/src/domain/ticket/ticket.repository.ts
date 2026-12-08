import type { Ticket } from "./ticket.entity";

export type CreateTicketIfCapacityAvailableInput = {
  eventId: string;
  participantId: string | null;
  buyerEmail: string | null;
  priceCentsPaid: number;
};

export interface TicketRepository {
  /**
   * Transação única: trava a linha do evento, deriva a ocupação real dos
   * tickets existentes e só insere se houver vaga. Retorna null (sem criar
   * nada) quando a lotação já está esgotada — ver spec F04 Decisão 1.
   */
  createIfCapacityAvailable(input: CreateTicketIfCapacityAvailableInput): Promise<Ticket | null>;
  update(ticket: Ticket): Promise<void>;
  findById(id: string): Promise<Ticket | null>;
  findByCode(code: string): Promise<Ticket | null>;
  findByParticipant(participantId: string): Promise<Ticket[]>;
  listByEvent(eventId: string): Promise<Ticket[]>;
}
