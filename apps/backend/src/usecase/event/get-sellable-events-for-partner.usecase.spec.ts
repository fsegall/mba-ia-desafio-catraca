import { describe, expect, it } from "vitest";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import type { PageOutput } from "@/domain/_shared/pagination";
import type { EventOccupancyPort } from "@/domain/event/event-occupancy.gateway";
import { GetSellableEventsForPartnerUseCase } from "./get-sellable-events-for-partner.usecase";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

function publishedEvent(overrides: Partial<Parameters<typeof Event.create>[0]> = {}): Event {
  const event = Event.create({
    organizerId: "organizer-a",
    name: "Jazz no Porão",
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal: 50,
    priceCents: 5000,
    ...overrides,
  });
  event.publish();
  return event;
}

class FakeEventRepository implements EventRepository {
  constructor(private readonly events: Event[]) {}

  create(): Promise<void> {
    throw new Error("not used in this spec");
  }

  update(): Promise<void> {
    throw new Error("not used in this spec");
  }

  findById(): Promise<Event | null> {
    throw new Error("not used in this spec");
  }

  findByIdForOrganizer(): Promise<Event | null> {
    throw new Error("not used in this spec");
  }

  listByOrganizer(): Promise<PageOutput<Event>> {
    throw new Error("not used in this spec");
  }

  listPublished(): Promise<Event[]> {
    return Promise.resolve(this.events.filter((event) => event.status === "published"));
  }
}

class FakeEventOccupancy implements EventOccupancyPort {
  constructor(private readonly occupiedByEventId: Record<string, number>) {}

  getOccupiedSeats(eventId: string): Promise<number> {
    return Promise.resolve(this.occupiedByEventId[eventId] ?? 0);
  }
}

describe("GetSellableEventsForPartnerUseCase", () => {
  it("lists only published events, with a readable evt_-prefixed id and availableSeats", async () => {
    const published = publishedEvent({ capacityTotal: 10 });
    const draft = Event.create({
      organizerId: "organizer-a",
      name: "Ainda rascunho",
      startsAt: futureDate(10),
      venue: "Bar X",
      capacityTotal: 10,
      priceCents: 5000,
    });
    const eventRepository = new FakeEventRepository([published, draft]);
    const eventOccupancy = new FakeEventOccupancy({ [published.id]: 3 });
    const useCase = new GetSellableEventsForPartnerUseCase(eventRepository, eventOccupancy);

    const output = await useCase.execute();

    expect(output.events).toHaveLength(1);
    expect(output.events[0]).toMatchObject({
      id: `evt_${published.id}`,
      name: published.name,
      priceCents: published.priceCents,
      availableSeats: 7,
    });
  });

  it("never reports negative availableSeats when occupancy exceeds capacity", async () => {
    const event = publishedEvent({ capacityTotal: 2 });
    const eventRepository = new FakeEventRepository([event]);
    const eventOccupancy = new FakeEventOccupancy({ [event.id]: 5 });
    const useCase = new GetSellableEventsForPartnerUseCase(eventRepository, eventOccupancy);

    const output = await useCase.execute();

    expect(output.events[0]?.availableSeats).toBe(0);
  });
});
