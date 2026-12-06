import { describe, expect, it } from "vitest";
import { User } from "@/domain/user/user.entity";
import type { UserRepository } from "@/domain/user/user.repository";
import { Session } from "@/domain/session/session.entity";
import type { SessionRepository } from "@/domain/session/session.repository";
import { GetCurrentUserUseCase } from "./get-current-user.usecase";

describe("GetCurrentUserUseCase", () => {
  it("returns the user for a valid, unexpired session", async () => {
    const userRepository = new FakeUserRepository();
    const sessionRepository = new FakeSessionRepository();
    const user = User.create({
      name: "Ana",
      email: "ana@example.com",
      passwordHash: "hashed",
      role: "participant",
    });
    await userRepository.save(user);
    await sessionRepository.save(Session.create({ userId: user.id, token: "tok1", ttlMs: 60_000 }));

    const output = await new GetCurrentUserUseCase(sessionRepository, userRepository).execute({
      token: "tok1",
    });

    expect(output.user?.email).toBe("ana@example.com");
  });

  it("returns null when the token does not resolve to any session", async () => {
    const output = await new GetCurrentUserUseCase(
      new FakeSessionRepository(),
      new FakeUserRepository(),
    ).execute({ token: "missing" });

    expect(output.user).toBeNull();
  });

  it("returns null when the session is expired", async () => {
    const sessionRepository = new FakeSessionRepository();
    await sessionRepository.save(Session.create({ userId: "u1", token: "tok1", ttlMs: -1 }));

    const output = await new GetCurrentUserUseCase(sessionRepository, new FakeUserRepository()).execute(
      { token: "tok1" },
    );

    expect(output.user).toBeNull();
  });
});

class FakeUserRepository implements UserRepository {
  private readonly byId = new Map<string, User>();

  findByEmail(email: string): Promise<User | null> {
    for (const user of this.byId.values()) {
      if (user.email === email) return Promise.resolve(user);
    }
    return Promise.resolve(null);
  }

  findById(id: string): Promise<User | null> {
    return Promise.resolve(this.byId.get(id) ?? null);
  }

  save(user: User): Promise<void> {
    this.byId.set(user.id, user);
    return Promise.resolve();
  }
}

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
