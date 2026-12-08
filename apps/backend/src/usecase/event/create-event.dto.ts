import type { EventStatus } from "@/domain/event/event.entity";

export type CreateEventInput = {
  organizerId: string;
  name: string;
  startsAt: Date;
  venue: string;
  capacityTotal: number;
  priceCents: number;
};

export type CreateEventOutput = {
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
