import type { EventStatus } from "@/domain/event/event.entity";

export type CancelEventInput = {
  eventId: string;
  organizerId: string;
};

export type CancelEventOutput = {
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
