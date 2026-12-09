import { describe, expect, it } from "vitest";
import type { PageInput, PageOutput } from "@/domain/_shared/pagination";
import { Event } from "@/domain/event/event.entity";
import type { EventRepository } from "@/domain/event/event.repository";
import { ListMyEventsUseCase } from "./list-my-events.usecase";

const ORGANIZER_A = "organizer-a";
const ORGANIZER_B = "organizer-b";

function eventFor(organizerId: string, name: string): Event {
  return Event.create({
    organizerId,
    name,
    startsAt: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
    venue: "Bar X",
    capacityTotal: 2,
    priceCents: 10000,
  });
}

describe("ListMyEventsUseCase", () => {
  it("returns only events owned by the requesting organizer", async () => {
    const mine = eventFor(ORGANIZER_A, "Meu evento");
    const theirs = eventFor(ORGANIZER_B, "Evento de outro organizador");
    const useCase = new ListMyEventsUseCase(new FakeEventRepository([mine, theirs]));

    const output = await useCase.execute({ organizerId: ORGANIZER_A, page: 1, pageSize: 20 });

    expect(output.events).toHaveLength(1);
    expect(output.events[0]?.id).toBe(mine.id);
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
