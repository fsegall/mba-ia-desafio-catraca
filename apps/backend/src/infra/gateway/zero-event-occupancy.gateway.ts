import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";

/**
 * Placeholder até F04 existir: nenhum ingresso pode ter sido vendido ainda
 * neste fechamento de dependência, então a ocupação real é sempre zero.
 * F04 substitui esta classe por um adaptador que conta tickets de fato.
 */
export class ZeroEventOccupancyGateway implements EventOccupancyPort {
  getOccupiedSeats(): Promise<number> {
    return Promise.resolve(0);
  }
}
