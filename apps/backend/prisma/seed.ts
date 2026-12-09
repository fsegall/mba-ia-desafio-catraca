import { PrismaClient } from "@prisma/client";
import { User, type UserRole } from "@/domain/user/user.entity";
import { Event } from "@/domain/event/event.entity";
import { BcryptPasswordHasher } from "@/infra/security/bcrypt-password-hasher";
import { PrismaUserRepository } from "@/infra/persistence/prisma-user.repository";
import { PrismaEventRepository } from "@/infra/persistence/prisma-event.repository";

// Credenciais documentadas no README. Requisito 3 do brief: dois organizadores
// e um participante, seed idempotente (roda de novo sem erro).
// E-mail do participante fixado em "bob@example.com" porque o contract.md de
// F01 usa esse valor como precondição literal de API-REGISTER-02/API-LOGIN-01/02.
const SEED_PASSWORD = "catraca123";

const ACCOUNTS: Array<{ name: string; email: string; role: UserRole }> = [
  { name: "Organizador A", email: "organizador.a@catraca.dev", role: "organizer" },
  { name: "Organizador B", email: "organizador.b@catraca.dev", role: "organizer" },
  { name: "Bob (participante seed)", email: "bob@example.com", role: "participant" },
];

const ORGANIZER_A_EMAIL = "organizador.a@catraca.dev";

// Fixtures de evento exigidas pela Prerequisite "Persistent state" do
// contract.md de F09 (API-LIST-01): organizador A precisa ter um evento
// publicado (E1), um rascunho (D1) e um cancelado (C1), todos com
// capacidade/preço conhecidos.
type PartnerFixtureEvent = {
  handle: "E1" | "D1" | "C1";
  name: string;
  capacityTotal: number;
  priceCents: number;
  publish: boolean;
  cancel: boolean;
};

const PARTNER_FIXTURE_EVENTS: PartnerFixtureEvent[] = [
  { handle: "E1", name: "F09 fixture — evento publicado", capacityTotal: 50, priceCents: 5000, publish: true, cancel: false },
  { handle: "D1", name: "F09 fixture — evento rascunho", capacityTotal: 50, priceCents: 5000, publish: false, cancel: false },
  { handle: "C1", name: "F09 fixture — evento cancelado", capacityTotal: 50, priceCents: 5000, publish: true, cancel: true },
];

async function seedPartnerFixtureEvents(prisma: PrismaClient, organizerId: string): Promise<void> {
  const eventRepository = new PrismaEventRepository(prisma);

  for (const fixture of PARTNER_FIXTURE_EVENTS) {
    const existing = await prisma.event.findFirst({ where: { organizerId, name: fixture.name } });
    if (existing) {
      console.log(`[seed] evento fixture ${fixture.handle} já existe, mantendo.`);
      continue;
    }

    const event = Event.create({
      organizerId,
      name: fixture.name,
      startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      venue: "Bar Fixture F09",
      capacityTotal: fixture.capacityTotal,
      priceCents: fixture.priceCents,
    });
    if (fixture.publish) event.publish();
    await eventRepository.create(event);

    if (fixture.cancel) {
      // F07 (Cancelamento de Evento) ainda não existe nesta branch — não há
      // Event.cancel() no domínio ainda. Este fixture só precisa do status
      // final "cancelled" para a Prerequisite de F09 (API-LIST-01); como o
      // evento não tem ingresso, a cascata de F07 não se aplica aqui.
      await prisma.event.update({ where: { id: event.id }, data: { status: "cancelled" } });
    }
    console.log(`[seed] criado evento fixture ${fixture.handle} (${event.id})`);
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const userRepository = new PrismaUserRepository(prisma);
  const passwordHasher = new BcryptPasswordHasher();

  try {
    let organizerAId: string | undefined;

    for (const account of ACCOUNTS) {
      const existing = await userRepository.findByEmail(account.email);
      if (existing) {
        console.log(`[seed] ${account.email} já existe, mantendo.`);
        if (account.email === ORGANIZER_A_EMAIL) organizerAId = existing.id;
        continue;
      }

      const passwordHash = await passwordHasher.hash(SEED_PASSWORD);
      const user = User.create({
        name: account.name,
        email: account.email,
        passwordHash,
        role: account.role,
      });
      await userRepository.save(user);
      if (account.email === ORGANIZER_A_EMAIL) organizerAId = user.id;
      console.log(`[seed] criado ${account.role} ${account.email}`);
    }

    if (organizerAId) {
      await seedPartnerFixtureEvents(prisma, organizerAId);
    }
  } finally {
    await prisma.$disconnect();
  }
}

await main();
