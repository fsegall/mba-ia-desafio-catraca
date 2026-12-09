import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import type { Event } from "./event.entity";

export interface EventRepository {
  create(event: Event): Promise<void>;
  update(event: Event): Promise<void>;
  findById(id: string): Promise<Event | null>;
  findByIdForOrganizer(id: string, organizerId: string): Promise<Event | null>;
  listByOrganizer(organizerId: string, page: PageInput): Promise<PageOutput<Event>>;
  /**
   * Eventos visíveis na vitrine pública (F03) e na API de parceiros (F09):
   * filtra `status = 'published'` na consulta, não em memória —
   * rascunho/cancelado nunca chegam a este retorno (ver spec F03 Decisão 2).
   * Ordenado por `startsAt` ascendente.
   */
  listPublished(): Promise<Event[]>;
}
