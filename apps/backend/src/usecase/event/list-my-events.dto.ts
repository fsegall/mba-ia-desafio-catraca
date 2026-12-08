import type { PageInput } from "@/domain/_shared/pagination";
import type { EventStatus } from "@/domain/event/event.entity";

export type ListMyEventsInput = { organizerId: string } & PageInput;

export type ListMyEventsOutput = {
  events: Array<{ id: string; name: string; status: EventStatus; startsAt: Date }>;
};
