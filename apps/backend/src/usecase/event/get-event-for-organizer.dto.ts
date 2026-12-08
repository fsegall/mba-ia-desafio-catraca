import type { EventStatus } from "@/domain/event/event.entity";

export type GetEventForOrganizerInput = {
  eventId: string;
  organizerId: string;
};

export type GetEventForOrganizerOutput = {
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
