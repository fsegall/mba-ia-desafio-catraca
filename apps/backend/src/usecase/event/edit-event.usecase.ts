import { NotFoundError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";
import type { EditEventInput, EditEventOutput } from "./edit-event.dto";

export class EditEventUseCase {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly occupancyGateway: EventOccupancyPort,
  ) {}

  async execute(input: EditEventInput): Promise<EditEventOutput> {
    const event = await this.eventRepository.findByIdForOrganizer(input.eventId, input.organizerId);
    if (!event) {
      throw new NotFoundError("EVENT_NOT_FOUND", `event "${input.eventId}" not found for this organizer`);
    }

    const editsDraftFields = input.name !== undefined || input.startsAt !== undefined || input.venue !== undefined;
    if (editsDraftFields) {
      event.updateDraftFields({
        ...(input.name !== undefined && { name: input.name }),
        ...(input.startsAt !== undefined && { startsAt: input.startsAt }),
        ...(input.venue !== undefined && { venue: input.venue }),
      });
    }

    if (input.capacityTotal !== undefined) {
      const occupiedSeats = await this.occupancyGateway.getOccupiedSeats(event.id);
      event.changeCapacity(input.capacityTotal, occupiedSeats);
    }

    if (input.priceCents !== undefined) {
      event.changePrice(input.priceCents);
    }

    await this.eventRepository.update(event);

    return { event: event.toSnapshot() };
  }
}
