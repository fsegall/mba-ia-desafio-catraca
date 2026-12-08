import type { EventStatus } from "@/domain/event/event.entity";

export type PublishEventInput = {
  eventId: string;
  organizerId: string;
};

export type PublishEventOutput = {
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
