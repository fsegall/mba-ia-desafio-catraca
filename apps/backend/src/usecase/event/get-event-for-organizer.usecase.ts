import { NotFoundError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import type { GetEventForOrganizerInput, GetEventForOrganizerOutput } from "./get-event-for-organizer.dto";

export class GetEventForOrganizerUseCase {
  constructor(private readonly eventRepository: EventRepository) {}

  async execute(input: GetEventForOrganizerInput): Promise<GetEventForOrganizerOutput> {
    const event = await this.eventRepository.findByIdForOrganizer(input.eventId, input.organizerId);
    if (!event) {
      throw new NotFoundError("EVENT_NOT_FOUND", `event "${input.eventId}" not found for this organizer`);
    }

    return { event: event.toSnapshot() };
  }
}
