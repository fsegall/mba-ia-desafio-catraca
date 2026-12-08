import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { CreateEventInput, CreateEventOutput } from "./create-event.dto";

export class CreateEventUseCase {
  constructor(private readonly eventRepository: EventRepository) {}

  async execute(input: CreateEventInput): Promise<CreateEventOutput> {
    const event = Event.create({
      organizerId: input.organizerId,
      name: input.name,
      startsAt: input.startsAt,
      venue: input.venue,
      capacityTotal: input.capacityTotal,
      priceCents: input.priceCents,
    });

    await this.eventRepository.create(event);

    return { event: event.toSnapshot() };
  }
}
