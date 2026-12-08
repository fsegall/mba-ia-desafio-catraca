import type { EventStatus } from "@/domain/event/event.entity";

export type EditEventInput = {
  eventId: string;
  organizerId: string;
  name?: string;
  startsAt?: Date;
  venue?: string;
  capacityTotal?: number;
  priceCents?: number;
};

export type EditEventOutput = {
  event: {
    id: string;
    name: string;
    startsAt: Date;
    venue: string;
    capacityTotal: number;
    priceCents: number;
    status: EventStatus;
  };
};
