import { describe, expect, it } from "vitest";
import { NotFoundError, UnprocessableEntityError } from "@/domain/_shared/errors";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";
import { EditEventUseCase } from "./edit-event.usecase";

const ORGANIZER_A = "organizer-a";
const ORGANIZER_B = "organizer-b";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

function draftEvent(overrides: Partial<Parameters<typeof Event.create>[0]> = {}): Event {
  return Event.create({
    organizerId: ORGANIZER_A,
    name: "Jazz no Porão",
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal: 10,
    priceCents: 10000,
    ...overrides,
  });
}

describe("EditEventUseCase", () => {
  it("accepts increasing capacity", async () => {
    const event = draftEvent({ capacityTotal: 2 });
    const eventRepository = new FakeEventRepository([event]);
    const useCase = new EditEventUseCase(eventRepository, new FakeOccupancyGateway(0));

    const output = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A, capacityTotal: 10 });

    expect(output.event.capacityTotal).toBe(10);
    expect((await eventRepository.findById(event.id))?.capacityTotal).toBe(10);
  });

  it("accepts decreasing capacity when occupancy is zero", async () => {
    const event = draftEvent({ capacityTotal: 10 });
    const eventRepository = new FakeEventRepository([event]);
    const useCase = new EditEventUseCase(eventRepository, new FakeOccupancyGateway(0));

    const output = await useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A, capacityTotal: 3 });

    expect(output.event.capacityTotal).toBe(3);
  });

  it("rejects decreasing capacity below known occupancy", async () => {
    const event = draftEvent({ capacityTotal: 10 });
    const eventRepository = new FakeEventRepository([event]);
    const useCase = new EditEventUseCase(eventRepository, new FakeOccupancyGateway(5));

    await expect(
      useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A, capacityTotal: 3 }),
    ).rejects.toThrow(UnprocessableEntityError);
  });

  it("blocks editing name after publish", async () => {
    const event = draftEvent();
    event.publish();
    const eventRepository = new FakeEventRepository([event]);
    const useCase = new EditEventUseCase(eventRepository, new FakeOccupancyGateway(0));

    await expect(
      useCase.execute({ eventId: event.id, organizerId: ORGANIZER_A, name: "Novo nome" }),
    ).rejects.toThrow(UnprocessableEntityError);
  });

  it("returns EVENT_NOT_FOUND when the event belongs to another organizer", async () => {
    const event = draftEvent();
    const eventRepository = new FakeEventRepository([event]);
    const useCase = new EditEventUseCase(eventRepository, new FakeOccupancyGateway(0));

    await expect(
      useCase.execute({ eventId: event.id, organizerId: ORGANIZER_B, capacityTotal: 3 }),
    ).rejects.toThrow(NotFoundError);
  });
});

class FakeOccupancyGateway implements EventOccupancyPort {
  constructor(private readonly occupiedSeats: number) {}

  getOccupiedSeats(): Promise<number> {
    return Promise.resolve(this.occupiedSeats);
  }
}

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
