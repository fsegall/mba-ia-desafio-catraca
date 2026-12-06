import { ConflictError, ValidationError } from "@/domain/_shared/errors";
import { User } from "@/domain/user/user.entity";
import type { UserRepository } from "@/domain/user/user.repository";
import type { PasswordHasher } from "@/domain/user/password-hasher.gateway";
import { Session } from "@/domain/session/session.entity";
import type { SessionRepository } from "@/domain/session/session.repository";
import type { SessionTokenGenerator } from "@/domain/session/session-token.gateway";
import type { RegisterParticipantInput, RegisterParticipantOutput } from "./register-participant.dto";

const MIN_PASSWORD_LENGTH = 8;

export class RegisterParticipantUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessionTokenGenerator: SessionTokenGenerator,
    private readonly sessionTtlMs: number,
  ) {}

  async execute(input: RegisterParticipantInput): Promise<RegisterParticipantOutput> {
    if (input.password.length < MIN_PASSWORD_LENGTH) {
      throw new ValidationError(
        `password must be at least ${MIN_PASSWORD_LENGTH} characters, got ${input.password.length}`,
      );
    }

    const email = User.normalizeEmail(input.email);
    const existing = await this.userRepository.findByEmail(email);
    if (existing) {
      throw new ConflictError("EMAIL_ALREADY_IN_USE", `email "${email}" is already registered`);
    }

    const passwordHash = await this.passwordHasher.hash(input.password);
    const user = User.create({ name: input.name, email, passwordHash, role: "participant" });
    await this.userRepository.save(user);

    const session = Session.create({
      userId: user.id,
      token: this.sessionTokenGenerator.generate(),
      ttlMs: this.sessionTtlMs,
    });
    await this.sessionRepository.save(session);

    return {
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      session: { token: session.token, expiresAt: session.expiresAt },
    };
  }
}
