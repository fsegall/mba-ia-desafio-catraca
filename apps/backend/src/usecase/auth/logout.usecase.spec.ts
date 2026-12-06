import { describe, expect, it } from "vitest";
import { Session } from "@/domain/session/session.entity";
import type { SessionRepository } from "@/domain/session/session.repository";
import { LogoutUseCase } from "./logout.usecase";

describe("LogoutUseCase", () => {
  it("removes the session for the given token", async () => {
    const sessionRepository = new FakeSessionRepository();
    const session = Session.create({ userId: "u1", token: "tok1", ttlMs: 1000 });
    await sessionRepository.save(session);

    await new LogoutUseCase(sessionRepository).execute({ token: "tok1" });

    await expect(sessionRepository.findByToken("tok1")).resolves.toBeNull();
  });

  it("is idempotent when the token does not exist", async () => {
    await expect(
      new LogoutUseCase(new FakeSessionRepository()).execute({ token: "missing" }),
    ).resolves.toEqual({});
  });
});

class FakeSessionRepository implements SessionRepository {
  private readonly byToken = new Map<string, Session>();

  findByToken(token: string): Promise<Session | null> {
    return Promise.resolve(this.byToken.get(token) ?? null);
  }

  save(session: Session): Promise<void> {
    this.byToken.set(session.token, session);
    return Promise.resolve();
  }

  deleteByToken(token: string): Promise<void> {
    this.byToken.delete(token);
    return Promise.resolve();
  }
}
