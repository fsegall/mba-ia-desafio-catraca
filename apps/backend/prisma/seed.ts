import { PrismaClient, type TicketStatus as PrismaTicketStatus } from "@prisma/client";
import { User, type UserRole } from "@/domain/user/user.entity";
import { Event, type EventStatus } from "@/domain/event/event.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import { BcryptPasswordHasher } from "@/infra/security/bcrypt-password-hasher";
import { PrismaUserRepository } from "@/infra/persistence/prisma-user.repository";
import { PrismaEventRepository } from "@/infra/persistence/prisma-event.repository";

// Credenciais documentadas no README. Requisito 3 do brief: dois organizadores
// e um participante, seed idempotente (roda de novo sem erro).
// E-mail do participante fixado em "bob@example.com" porque o contract.md de
// F01 usa esse valor como precondição literal de API-REGISTER-02/API-LOGIN-01/02.
// bob@example.com segue sendo "participant A" nas Prerequisites de F05
// (reaproveitado, não duplicado); "participant B" é novo abaixo — F05 é a
// primeira feature que precisa de dois participantes distintos e seedados
// (ver contract.md F05 § Prerequisites > Persistent state).
const SEED_PASSWORD = "catraca123";

const ACCOUNTS: Array<{ name: string; email: string; role: UserRole }> = [
  { name: "Organizador A", email: "organizador.a@catraca.dev", role: "organizer" },
  { name: "Organizador B", email: "organizador.b@catraca.dev", role: "organizer" },
  { name: "Bob (participante seed)", email: "bob@example.com", role: "participant" },
  { name: "Participante B (seed)", email: "participante.b@catraca.dev", role: "participant" },
];

const ORGANIZER_A_EMAIL = "organizador.a@catraca.dev";

// Fixtures do contract.md de F03 (Prerequisites > Persistent state): organizador
// A precisa ter um evento publicado, um rascunho e um cancelado. IDs fixos
// (não randômicos) pra o seed ser idempotente sem precisar de busca por nome.
// O cancelado usa Event.restore() como "test seam" — F07 (cancelamento) ainda
// não existe, então não há ação de domínio real pra chegar nesse status.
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

// Fixture exigida pela Prerequisite "Persistent state" do contract.md de F08
// (API-PANEL-01, API-PANEL-02): organizador A precisa ter um evento
// publicado "E1" com lotação 10 e um ticket de cada status possível, com
// preços pagos distintos e não-nulos (as duas confirmações em 1000/1500,
// exatamente como o item API-PANEL-02 assume). checkedIn/cancelled/refunded
// não têm ação de domínio alcançável dentro do fechamento de dependência de
// F08 (F06/F07 estão fora) — são escritos direto via prisma, o mesmo "test
// seam" já usado acima para o evento cancelado de F09.
const PANEL_FIXTURE_EVENT_NAME = "F08 fixture — painel E1";

type PanelTicketFixture = {
  status: PrismaTicketStatus;
  priceCentsPaid: number;
  checkedIn: boolean;
};

const PANEL_TICKET_FIXTURES: PanelTicketFixture[] = [
  { status: "pending", priceCentsPaid: 900, checkedIn: false },
  { status: "confirmed", priceCentsPaid: 1000, checkedIn: false },
  { status: "confirmed", priceCentsPaid: 1500, checkedIn: true },
  { status: "declined", priceCentsPaid: 800, checkedIn: false },
  { status: "cancelled", priceCentsPaid: 700, checkedIn: false },
  { status: "refunded", priceCentsPaid: 600, checkedIn: false },
];

async function seedPanelFixture(prisma: PrismaClient, organizerId: string): Promise<void> {
  const eventRepository = new PrismaEventRepository(prisma);

  let event = await prisma.event.findFirst({ where: { organizerId, name: PANEL_FIXTURE_EVENT_NAME } });
  if (!event) {
    const created = Event.create({
      organizerId,
      name: PANEL_FIXTURE_EVENT_NAME,
      startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      venue: "Bar Fixture F08",
      capacityTotal: 10,
      priceCents: 5000,
    });
    created.publish();
    await eventRepository.create(created);
    event = await prisma.event.findUnique({ where: { id: created.id } });
    console.log(`[seed] criado evento fixture F08 (${created.id})`);
  } else {
    console.log(`[seed] evento fixture F08 já existe, mantendo.`);
  }
  if (!event) throw new Error("[seed] F08 fixture event not found right after create");

  const existingTicketCount = await prisma.ticket.count({ where: { eventId: event.id } });
  if (existingTicketCount >= PANEL_TICKET_FIXTURES.length) {
    console.log(`[seed] tickets fixture F08 já existem, mantendo.`);
    return;
  }

  for (const fixture of PANEL_TICKET_FIXTURES) {
    await prisma.ticket.create({
      data: {
        eventId: event.id,
        participantId: null,
        buyerEmail: "painel-fixture@example.com",
        code: TicketCode.generate().value,
        status: fixture.status,
        priceCentsPaid: fixture.priceCentsPaid,
        checkedIn: fixture.checkedIn,
        checkedInAt: fixture.checkedIn ? new Date() : null,
      },
    });
  }
  console.log(`[seed] criados ${PANEL_TICKET_FIXTURES.length} tickets fixture F08 (${event.id})`);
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
      await seedPanelFixture(prisma, organizerA.id);
    }
  } finally {
    await prisma.$disconnect();
  }
}

await main();
