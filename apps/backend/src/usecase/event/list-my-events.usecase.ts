import type { EventRepository } from "@/domain/event/event.repository";
import type { ListMyEventsInput, ListMyEventsOutput } from "./list-my-events.dto";

export class ListMyEventsUseCase {
  constructor(private readonly eventRepository: EventRepository) {}

  async execute(input: ListMyEventsInput): Promise<ListMyEventsOutput> {
    const page = await this.eventRepository.listByOrganizer(input.organizerId, {
      page: input.page,
      pageSize: input.pageSize,
    });

    return {
      events: page.items.map((event) => ({
        id: event.id,
        name: event.name,
        status: event.status,
        startsAt: event.startsAt,
      })),
    };
  }
}
