import type { PrismaClient, Session as PrismaSession } from "@prisma/client";
import { Session } from "@/domain/session/session.entity";
import type { SessionRepository } from "@/domain/session/session.repository";

export class PrismaSessionRepository implements SessionRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByToken(token: string): Promise<Session | null> {
    const row = await this.prisma.session.findUnique({ where: { token } });
    return row ? toDomain(row) : null;
  }

  async save(session: Session): Promise<void> {
    await this.prisma.session.upsert({
      where: { id: session.id },
      create: {
        id: session.id,
        userId: session.userId,
        token: session.token,
        expiresAt: session.expiresAt,
        createdAt: session.createdAt,
      },
      update: {
        expiresAt: session.expiresAt,
      },
    });
  }

  async deleteByToken(token: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { token } });
  }
}

function toDomain(row: PrismaSession): Session {
  return Session.restore({
    id: row.id,
    userId: row.userId,
    token: row.token,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
  });
}
