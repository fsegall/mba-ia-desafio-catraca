import { PrismaClient } from "@prisma/client";
import { User, type UserRole } from "@/domain/user/user.entity";
import { Event, type EventStatus } from "@/domain/event/event.entity";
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

// Fixtures do contract.md de F03 (Prerequisites > Persistent state): organizador
// A precisa ter um evento publicado, um rascunho e um cancelado. IDs fixos
// (não randômicos) pra o seed ser idempotente sem precisar de busca por nome —
// por isso os três usam Event.restore() (inclusive o cancelado, via Event.cancel()
// não seria possível manter o ID fixo, já que Event.create() sempre gera um
// UUID novo): não é mais um test seam por F07 estar ausente (F07 já existe),
// é a única forma de fixar o ID.
const EVENT_FIXTURES: Array<{ id: string; name: string; status: EventStatus }> = [
  { id: "evt_seed_published", name: "Vitrine seed — publicado", status: "published" },
  { id: "evt_seed_draft", name: "Vitrine seed — rascunho", status: "draft" },
  { id: "evt_seed_cancelled", name: "Vitrine seed — cancelado", status: "cancelled" },
];

async function seedAccounts(userRepository: PrismaUserRepository, passwordHasher: BcryptPasswordHasher): Promise<void> {
  for (const account of ACCOUNTS) {
    const existing = await userRepository.findByEmail(account.email);
    if (existing) {
      console.log(`[seed] ${account.email} já existe, mantendo.`);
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
    console.log(`[seed] criado ${account.role} ${account.email}`);
  }
}

async function seedStorefrontFixtures(
  userRepository: PrismaUserRepository,
  eventRepository: PrismaEventRepository,
): Promise<void> {
  const organizerA = await userRepository.findByEmail(ORGANIZER_A_EMAIL);
  if (!organizerA) {
    throw new Error(`[seed] organizer "${ORGANIZER_A_EMAIL}" not found after seedAccounts — cannot seed events`);
  }

  const now = new Date();
  const startsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  for (const fixture of EVENT_FIXTURES) {
    const existing = await eventRepository.findById(fixture.id);
    if (existing) {
      console.log(`[seed] evento ${fixture.id} já existe, mantendo.`);
      continue;
    }

    const event = Event.restore({
      id: fixture.id,
      organizerId: organizerA.id,
      name: fixture.name,
      startsAt,
      venue: "Bar X (seed)",
      capacityTotal: 20,
      priceCents: 5000,
      status: fixture.status,
      createdAt: now,
      updatedAt: now,
    });
    await eventRepository.create(event);
    console.log(`[seed] criado evento ${fixture.status} ${fixture.id}`);
  }
}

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
    // F07 (Cancelamento de Evento) já existe: usa a ação real de domínio em
    // vez do antigo test seam (prisma.event.update direto). Este fixture não
    // tem ingresso, então a cascata de tickets de F07 não se aplica aqui.
    if (fixture.cancel) event.cancel();
    await eventRepository.create(event);
    console.log(`[seed] criado evento fixture ${fixture.handle} (${event.id})`);
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  const userRepository = new PrismaUserRepository(prisma);
  const eventRepository = new PrismaEventRepository(prisma);
  const passwordHasher = new BcryptPasswordHasher();

  try {
    await seedAccounts(userRepository, passwordHasher);
    await seedStorefrontFixtures(userRepository, eventRepository);

    const organizerA = await userRepository.findByEmail(ORGANIZER_A_EMAIL);
    if (organizerA) {
      await seedPartnerFixtureEvents(prisma, organizerA.id);
    }
  } finally {
    await prisma.$disconnect();
  }
}

await main();
