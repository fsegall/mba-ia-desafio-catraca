import { describe, expect, it } from "vitest";
import { ValidationError } from "@/domain/_shared/errors";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import type { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import { CreateEventUseCase } from "./create-event.usecase";

const ORGANIZER_ID = "organizer-a";

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

describe("CreateEventUseCase", () => {
  it("creates a draft event", async () => {
    const eventRepository = new FakeEventRepository();
    const useCase = new CreateEventUseCase(eventRepository);

    const output = await useCase.execute({
      organizerId: ORGANIZER_ID,
      name: "Jazz no Porão",
      startsAt: futureDate(10),
      venue: "Bar X",
      capacityTotal: 2,
      priceCents: 10000,
    });

    expect(output.event.status).toBe("draft");
    expect(output.event.capacityTotal).toBe(2);
    const persisted = await eventRepository.findById(output.event.id);
    expect(persisted?.organizerId).toBe(ORGANIZER_ID);
    expect(persisted?.status).toBe("draft");
  });

  it("rejects a past start date without persisting anything", async () => {
    const eventRepository = new FakeEventRepository();
    const useCase = new CreateEventUseCase(eventRepository);

    await expect(
      useCase.execute({
        organizerId: ORGANIZER_ID,
        name: "Jazz no Porão",
        startsAt: new Date(Date.now() - 1000),
        venue: "Bar X",
        capacityTotal: 2,
        priceCents: 10000,
      }),
    ).rejects.toThrow(ValidationError);

    expect(eventRepository.count()).toBe(0);
  });

  it("rejects capacity below 1", async () => {
    const useCase = new CreateEventUseCase(new FakeEventRepository());

    await expect(
      useCase.execute({
        organizerId: ORGANIZER_ID,
        name: "Jazz no Porão",
        startsAt: futureDate(10),
        venue: "Bar X",
        capacityTotal: 0,
        priceCents: 10000,
      }),
    ).rejects.toThrow(ValidationError);
  });

  it("rejects non-positive price", async () => {
    const useCase = new CreateEventUseCase(new FakeEventRepository());

    await expect(
      useCase.execute({
        organizerId: ORGANIZER_ID,
        name: "Jazz no Porão",
        startsAt: futureDate(10),
        venue: "Bar X",
        capacityTotal: 2,
        priceCents: 0,
      }),
    ).rejects.toThrow(ValidationError);
  });
});

class FakeEventRepository implements EventRepository {
  private readonly byId = new Map<string, Event>();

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

  count(): number {
    return this.byId.size;
  }

  listPublished(): Promise<Event[]> {
    return Promise.resolve([...this.byId.values()].filter((event) => event.status === "published"));
  }
}
