import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import type { Event } from "./event.entity";

export interface EventRepository {
  create(event: Event): Promise<void>;
  update(event: Event): Promise<void>;
  findById(id: string): Promise<Event | null>;
  findByIdForOrganizer(id: string, organizerId: string): Promise<Event | null>;
  listByOrganizer(organizerId: string, page: PageInput): Promise<PageOutput<Event>>;
  /** Eventos `published` (nunca `draft`/`cancelled`) — usado pela vitrine e pela API de parceiros. */
  listPublished(): Promise<Event[]>;
}
