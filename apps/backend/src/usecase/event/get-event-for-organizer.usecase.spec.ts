import { describe, expect, it } from "vitest";
import { NotFoundError } from "@/domain/_shared/errors";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import { GetEventForOrganizerUseCase } from "./get-event-for-organizer.usecase";

const ORGANIZER_A = "organizer-a";
const ORGANIZER_B = "organizer-b";

function draftEvent(): Event {
  return Event.create({
    organizerId: ORGANIZER_A,
    name: "Jazz no Porão",
    startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    venue: "Bar X",
    capacityTotal: 2,
    priceCents: 10000,
  });
}

describe("GetEventForOrganizerUseCase", () => {
  it("returns the same event id and data across repeated calls", async () => {
    const event = draftEvent();
    const useCase = new GetEventForOrganizerUseCase(new FakeEventRepository([event]));

    const first = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });
    const second = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A });

    expect(first.event).toEqual(second.event);
    expect(first.event.id).toBe(event.id);
  });

  it("returns EVENT_NOT_FOUND when a different organizer requests the event directly", async () => {
    const event = draftEvent();
    const useCase = new GetEventForOrganizerUseCase(new FakeEventRepository([event]));

    await expect(useCase.execute({ eventId: event.id, organizerId: ORGANIZER_B })).rejects.toThrow(
      NotFoundError,
    );
  });
});

class FakeEventRepository implements EventRepository {
  private readonly byId = new Map<string, Event>();

  constructor(seed: Event[] = []) {
    for (const event of seed) this.byId.set(event.id, event);
  }

  create(event: Event): Promise<void> {
    this.byId.set(event.id, event);
    return Promise.resolve();
  }

  update(event: Event): Promise<void> {
    this.byId.set(event.id, event);
    return Promise.resolve();
  }

  findById(id: string): Promise<Event | null> {
    return Promise.resolve(this.byId.get(id) ?? null);
  }

  findByIdForOrganizer(id: string, organizerId: string): Promise<Event | null> {
    const event = this.byId.get(id);
    return Promise.resolve(event && event.organizerId === organizerId ? event : null);
  }

  listByOrganizer(organizerId: string, page: PageInput): Promise<PageOutput<Event>> {
    const all = [...this.byId.values()].filter((event) => event.organizerId === organizerId);
    const start = (page.page - 1) * page.pageSize;
    return Promise.resolve({
      items: all.slice(start, start + page.pageSize),
      page: page.page,
      pageSize: page.pageSize,
      total: all.length,
    });
  }

  listPublished(): Promise<Event[]> {
    return Promise.resolve([...this.byId.values()].filter((event) => event.status === "published"));
  }
}
