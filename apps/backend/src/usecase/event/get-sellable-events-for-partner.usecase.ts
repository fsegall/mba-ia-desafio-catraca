import type { EventRepository } from "@/domain/event/event.repository";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";
import type { GetSellableEventsForPartnerOutput } from "./get-sellable-events-for-partner.dto";

const PARTNER_EVENT_ID_PREFIX = "evt_";

/**
 * Listagem de eventos à venda para a API de parceiros (F09) — mesma regra de
 * vaga disponível usada pelo resto do produto, via EventOccupancyPort (o
 * mesmo porto de ocupação já usado por F02/EditEventUseCase), em vez de
 * recontar ingressos pending/confirmed aqui de novo. Sem paginação: o
 * contrato de F09 define a resposta como um array simples (não há
 * list-page-input a honrar aqui — ver gate de arquitetura).
 */
export class GetSellableEventsForPartnerUseCase {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly eventOccupancy: EventOccupancyPort,
  ) {}

  async execute(): Promise<GetSellableEventsForPartnerOutput> {
    const events = await this.eventRepository.listPublished();

    const summaries = await Promise.all(
      events.map(async (event) => {
        const occupiedSeats = await this.eventOccupancy.getOccupiedSeats(event.id);
        return {
          id: `${PARTNER_EVENT_ID_PREFIX}${event.id}`,
          name: event.name,
          startsAt: event.startsAt,
          priceCents: event.priceCents,
          availableSeats: Math.max(event.capacityTotal - occupiedSeats, 0),
        };
      }),
    );

    return { events: summaries };
  }
}
