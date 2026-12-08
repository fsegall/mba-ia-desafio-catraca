import type { PrismaClient, TicketStatus } from "@prisma/client";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";

const OCCUPYING_STATUSES: TicketStatus[] = ["pending", "confirmed"];

export class PrismaEventOccupancyAdapter implements EventOccupancyPort {
  constructor(private readonly prisma: PrismaClient) {}

  async getOccupiedSeats(eventId: string): Promise<number> {
    return this.prisma.ticket.count({
      where: { eventId, status: { in: OCCUPYING_STATUSES } },
    });
  }
}
