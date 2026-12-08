import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { describe, expect, it, afterAll } from "vitest";
import { config } from "@/config/env";
import { User } from "@/domain/user/user.entity";
import { Event } from "@/domain/event/event.entity";
import { PrismaUserRepository } from "./prisma-user.repository";
import { PrismaEventRepository } from "./prisma-event.repository";
import { PrismaTicketRepository } from "./prisma-ticket.repository";

// Teste de integração real contra Postgres (spec F04 seção 7, R07): sem isto,
// a garantia de concorrência é só uma afirmação de código, não uma prova.
// connection_limit alto pra evitar starvation de pool com 30 chamadas paralelas.
const databaseUrl = `${config.databaseUrl}?connection_limit=40&pool_timeout=20`;
const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });

afterAll(async () => {
  await prisma.$disconnect();
});

function futureDate(daysFromNow: number): Date {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
}

async function createPublishedEvent(capacityTotal: number): Promise<string> {
  const userRepository = new PrismaUserRepository(prisma);
  const eventRepository = new PrismaEventRepository(prisma);

  const organizer = User.create({
    name: "Organizador concorrência",
    email: `concurrency-${randomUUID()}@catraca.dev`,
    passwordHash: "unused-in-this-test",
    role: "organizer",
  });
  await userRepository.save(organizer);

  const event = Event.create({
    organizerId: organizer.id,
    name: `Evento concorrência ${randomUUID()}`,
    startsAt: futureDate(10),
    venue: "Bar X",
    capacityTotal,
    priceCents: 10000,
  });
  event.publish();
  await eventRepository.create(event);

  return event.id;
}

describe("PrismaTicketRepository.createIfCapacityAvailable — concorrência real (R07)", () => {
  it.each([1, 2])(
    "round %i: 30 compras simultâneas sobre lotação 5 resultam em exatamente 5 aceitas e 25 recusadas",
    async () => {
      const ticketRepository = new PrismaTicketRepository(prisma);
      const eventId = await createPublishedEvent(5);

      const attempts = Array.from({ length: 30 }, (_, i) =>
        ticketRepository.createIfCapacityAvailable({
          eventId,
          participantId: null,
          buyerEmail: `buyer-${i}@example.com`,
          priceCentsPaid: 10000,
        }),
      );

      const results = await Promise.all(attempts);

      const accepted = results.filter((ticket) => ticket !== null);
      const rejected = results.filter((ticket) => ticket === null);

      expect(accepted).toHaveLength(5);
      expect(rejected).toHaveLength(25);

      const codes = new Set(accepted.map((ticket) => ticket?.code));
      expect(codes.size).toBe(5);
    },
    20_000,
  );
});
