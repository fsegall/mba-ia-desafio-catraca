import type { Event as PrismaEvent, EventStatus as PrismaEventStatus, PrismaClient } from "@prisma/client";
import { Event, type EventStatus } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";

type EventRow = {
  organizerId: string;
  name: string;
  startsAt: Date;
  venue: string;
  capacityTotal: number;
  priceCents: number;
  status: PrismaEventStatus;
};

export class PrismaEventRepository implements EventRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(event: Event): Promise<void> {
    await this.prisma.event.create({ data: { id: event.id, ...toRow(event) } });
  }

  async update(event: Event): Promise<void> {
    await this.prisma.event.update({ where: { id: event.id }, data: toRow(event) });
  }

  async findById(id: string): Promise<Event | null> {
    const row = await this.prisma.event.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async findByIdForOrganizer(id: string, organizerId: string): Promise<Event | null> {
    const row = await this.prisma.event.findFirst({ where: { id, organizerId } });
    return row ? toDomain(row) : null;
  }

  async listByOrganizer(organizerId: string, page: PageInput): Promise<PageOutput<Event>> {
    const skip = (page.page - 1) * page.pageSize;
    const [rows, total] = await Promise.all([
      this.prisma.event.findMany({
        where: { organizerId },
        orderBy: { createdAt: "desc" },
        skip,
        take: page.pageSize,
      }),
      this.prisma.event.count({ where: { organizerId } }),
    ]);

    return { items: rows.map(toDomain), page: page.page, pageSize: page.pageSize, total };
  }

  async listPublished(): Promise<Event[]> {
    const rows = await this.prisma.event.findMany({
      where: { status: "published" },
      orderBy: { startsAt: "asc" },
    });
    return rows.map(toDomain);
  }
}

function toDomain(row: PrismaEvent): Event {
  return Event.restore({
    id: row.id,
    organizerId: row.organizerId,
    name: row.name,
    startsAt: row.startsAt,
    venue: row.venue,
    capacityTotal: row.capacityTotal,
    priceCents: row.priceCents,
    status: row.status as EventStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

function toRow(event: Event): EventRow {
  return {
    organizerId: event.organizerId,
    name: event.name,
    startsAt: event.startsAt,
    venue: event.venue,
    capacityTotal: event.capacityTotal,
    priceCents: event.priceCents,
    status: event.status,
  };
}
