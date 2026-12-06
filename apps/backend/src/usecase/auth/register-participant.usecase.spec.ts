import { describe, expect, it } from "vitest";
import { ConflictError, ValidationError } from "@/domain/_shared/errors";
import { User } from "@/domain/user/user.entity";
import type { UserRepository } from "@/domain/user/user.repository";
import type { PasswordHasher } from "@/domain/user/password-hasher.gateway";
import type { Session } from "@/domain/session/session.entity";
import type { SessionRepository } from "@/domain/session/session.repository";
import type { SessionTokenGenerator } from "@/domain/session/session-token.gateway";
import { RegisterParticipantUseCase } from "./register-participant.usecase";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

describe("RegisterParticipantUseCase", () => {
  it("registers a new participant and creates a session", async () => {
    const userRepository = new FakeUserRepository();
    const sessionRepository = new FakeSessionRepository();
    const useCase = new RegisterParticipantUseCase(
      userRepository,
      sessionRepository,
      new FakePasswordHasher(),
      new FakeSessionTokenGenerator(),
      SESSION_TTL_MS,
    );

    const output = await useCase.execute({
      name: "Ana Silva",
      email: "Ana@Example.com",
      password: "senha1234",
    });

    expect(output.user.name).toBe("Ana Silva");
    expect(output.user.email).toBe("ana@example.com");
    expect(output.user.role).toBe("participant");
    expect(output.session.token).toBe("fake-token");

    const persisted = await userRepository.findByEmail("ana@example.com");
    expect(persisted?.passwordHash).toBe("hashed:senha1234");
  });

  it("rejects duplicate email", async () => {
    const userRepository = new FakeUserRepository();
    await userRepository.save(
      User.create({
        name: "Bob",
        email: "bob@example.com",
        passwordHash: "hashed:whatever",
        role: "participant",
      }),
    );
    const useCase = new RegisterParticipantUseCase(
      userRepository,
      new FakeSessionRepository(),
      new FakePasswordHasher(),
      new FakeSessionTokenGenerator(),
      SESSION_TTL_MS,
    );

    await expect(
      useCase.execute({ name: "Bob 2", email: "bob@example.com", password: "senha1234" }),
    ).rejects.toThrow(ConflictError);

    const count = await userRepository.countByEmail("bob@example.com");
    expect(count).toBe(1);
  });

  it("rejects a password shorter than 8 characters", async () => {
    const useCase = new RegisterParticipantUseCase(
      new FakeUserRepository(),
      new FakeSessionRepository(),
      new FakePasswordHasher(),
      new FakeSessionTokenGenerator(),
      SESSION_TTL_MS,
    );

    await expect(
      useCase.execute({ name: "Ana", email: "ana@example.com", password: "short" }),
    ).rejects.toThrow(ValidationError);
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

  countByEmail(email: string): Promise<number> {
    return Promise.resolve(this.byEmail.has(email) ? 1 : 0);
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
