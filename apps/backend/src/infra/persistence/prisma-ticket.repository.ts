import type { Ticket as PrismaTicket, TicketStatus as PrismaTicketStatus, PrismaClient } from "@prisma/client";
import { Ticket, type TicketStatus } from "@/domain/ticket/ticket.entity";
import { TicketCode } from "@/domain/ticket/ticket-code.vo";
import type { CreateTicketIfCapacityAvailableInput, TicketRepository } from "@/domain/ticket/ticket.repository";
import { UnexpectedAppError } from "@/domain/_shared/errors";

const OCCUPYING_STATUSES: PrismaTicketStatus[] = ["pending", "confirmed"];
const MAX_CODE_RETRIES = 5;
const UNIQUE_CONSTRAINT_ERROR_CODE = "P2002";
const TRANSACTION_TIMEOUT_MS = 10_000;

type TicketRow = {
  eventId: string;
  participantId: string | null;
  buyerEmail: string | null;
  code: string;
  status: PrismaTicketStatus;
  priceCentsPaid: number;
  checkedIn: boolean;
  checkedInAt: Date | null;
};

export class PrismaTicketRepository implements TicketRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createIfCapacityAvailable(input: CreateTicketIfCapacityAvailableInput): Promise<Ticket | null> {
    return this.prisma.$transaction(
      async (tx) => {
        // Trava a linha do evento: compras concorrentes do MESMO evento serializam
        // aqui; eventos diferentes não se bloqueiam entre si (ver spec F04 Decisão 1).
        const locked = await tx.$queryRaw<Array<{ capacity_total: number }>>`
          SELECT capacity_total FROM events WHERE id = ${input.eventId} FOR UPDATE
        `;
        const capacityTotal = locked[0]?.capacity_total;
        if (capacityTotal === undefined) return null;

        const occupiedSeats = await tx.ticket.count({
          where: { eventId: input.eventId, status: { in: OCCUPYING_STATUSES } },
        });
        if (occupiedSeats >= capacityTotal) return null;

        for (let attempt = 0; attempt < MAX_CODE_RETRIES; attempt++) {
          const ticket = Ticket.create({
            eventId: input.eventId,
            participantId: input.participantId,
            buyerEmail: input.buyerEmail,
            priceCentsPaid: input.priceCentsPaid,
            code: TicketCode.generate().value,
          });
          try {
            await tx.ticket.create({ data: { id: ticket.id, ...toRow(ticket) } });
            return ticket;
          } catch (error) {
            if (isUniqueCodeViolation(error)) continue;
            throw error;
          }
        }
        throw new UnexpectedAppError("exhausted ticket code generation retries");
      },
      { timeout: TRANSACTION_TIMEOUT_MS, maxWait: TRANSACTION_TIMEOUT_MS },
    );
  }

  async update(ticket: Ticket): Promise<void> {
    await this.prisma.ticket.update({ where: { id: ticket.id }, data: toRow(ticket) });
  }

  async findById(id: string): Promise<Ticket | null> {
    const row = await this.prisma.ticket.findUnique({ where: { id } });
    return row ? toDomain(row) : null;
  }

  async findByCode(code: string): Promise<Ticket | null> {
    const row = await this.prisma.ticket.findUnique({ where: { code } });
    return row ? toDomain(row) : null;
  }

  async findByParticipant(participantId: string): Promise<Ticket[]> {
    const rows = await this.prisma.ticket.findMany({
      where: { participantId },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(toDomain);
  }

  async listByEvent(eventId: string): Promise<Ticket[]> {
    const rows = await this.prisma.ticket.findMany({ where: { eventId }, orderBy: { createdAt: "desc" } });
    return rows.map(toDomain);
  }
}

function isUniqueCodeViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === UNIQUE_CONSTRAINT_ERROR_CODE
  );
}

function toDomain(row: PrismaTicket): Ticket {
  return Ticket.restore({
    id: row.id,
    eventId: row.eventId,
    participantId: row.participantId,
    buyerEmail: row.buyerEmail,
    priceCentsPaid: row.priceCentsPaid,
    code: row.code,
    status: row.status as TicketStatus,
    checkedIn: row.checkedIn,
    checkedInAt: row.checkedInAt,
    createdAt: row.createdAt,
  });
}

function toRow(ticket: Ticket): TicketRow {
  return {
    eventId: ticket.eventId,
    participantId: ticket.participantId,
    buyerEmail: ticket.buyerEmail,
    code: ticket.code,
    status: ticket.status,
    priceCentsPaid: ticket.priceCentsPaid,
    checkedIn: ticket.checkedIn,
    checkedInAt: ticket.checkedInAt,
  };
}
