import { describe, expect, it } from "vitest";
import { UnauthenticatedError } from "@/domain/_shared/errors";
import { User } from "@/domain/user/user.entity";
import type { UserRepository } from "@/domain/user/user.repository";
import type { PasswordHasher } from "@/domain/user/password-hasher.gateway";
import type { Session } from "@/domain/session/session.entity";
import type { SessionRepository } from "@/domain/session/session.repository";
import type { SessionTokenGenerator } from "@/domain/session/session-token.gateway";
import { LoginUseCase } from "./login.usecase";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

describe("LoginUseCase", () => {
  it("logs in with correct credentials and creates a new session", async () => {
    const userRepository = new FakeUserRepository();
    await userRepository.save(
      User.create({
        name: "Bob",
        email: "bob@example.com",
        passwordHash: "hashed:correct-password",
        role: "participant",
      }),
    );
    const useCase = new LoginUseCase(
      userRepository,
      new FakeSessionRepository(),
      new FakePasswordHasher(),
      new FakeSessionTokenGenerator(),
      SESSION_TTL_MS,
    );

    const output = await useCase.execute({ email: "bob@example.com", password: "correct-password" });

    expect(output.user.email).toBe("bob@example.com");
    expect(output.session.token).toBe("fake-token");
  });

  it("rejects a wrong password with a generic message", async () => {
    const userRepository = new FakeUserRepository();
    await userRepository.save(
      User.create({
        name: "Bob",
        email: "bob@example.com",
        passwordHash: "hashed:correct-password",
        role: "participant",
      }),
    );
    const useCase = new LoginUseCase(
      userRepository,
      new FakeSessionRepository(),
      new FakePasswordHasher(),
      new FakeSessionTokenGenerator(),
      SESSION_TTL_MS,
    );

    await expect(
      useCase.execute({ email: "bob@example.com", password: "wrong-password" }),
    ).rejects.toThrow(UnauthenticatedError);
  });

  it("rejects an unknown email with the same generic message as a wrong password", async () => {
    const useCase = new LoginUseCase(
      new FakeUserRepository(),
      new FakeSessionRepository(),
      new FakePasswordHasher(),
      new FakeSessionTokenGenerator(),
      SESSION_TTL_MS,
    );

    await expect(
      useCase.execute({ email: "ghost@example.com", password: "whatever1" }),
    ).rejects.toThrow(UnauthenticatedError);
  });
});

class FakeUserRepository implements UserRepository {
  private readonly byEmail = new Map<string, User>();

  findByEmail(email: string): Promise<User | null> {
    return Promise.resolve(this.byEmail.get(email) ?? null);
  }

  findById(id: string): Promise<User | null> {
    for (const user of this.byEmail.values()) {
      if (user.id === id) return Promise.resolve(user);
    }
    return Promise.resolve(null);
  }

  save(user: User): Promise<void> {
    this.byEmail.set(user.email, user);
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

class FakePasswordHasher implements PasswordHasher {
  hash(plainPassword: string): Promise<string> {
    return Promise.resolve(`hashed:${plainPassword}`);
  }

  compare(plainPassword: string, passwordHash: string): Promise<boolean> {
    return Promise.resolve(passwordHash === `hashed:${plainPassword}`);
  }
}

class FakeSessionTokenGenerator implements SessionTokenGenerator {
  generate(): string {
    return "fake-token";
  }
}
