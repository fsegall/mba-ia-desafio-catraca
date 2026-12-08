import { NotFoundError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PublishEventInput, PublishEventOutput } from "./publish-event.dto";

export class PublishEventUseCase {
  constructor(private readonly eventRepository: EventRepository) {}

  async execute(input: PublishEventInput): Promise<PublishEventOutput> {
    const event = await this.eventRepository.findByIdForOrganizer(input.eventId, input.organizerId);
    if (!event) {
      throw new NotFoundError("EVENT_NOT_FOUND", `event "${input.eventId}" not found for this organizer`);
    }

    event.publish();
    await this.eventRepository.update(event);

    return { event: event.toSnapshot() };
  }
}
