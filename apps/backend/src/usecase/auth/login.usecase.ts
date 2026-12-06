import { UnauthenticatedError } from "@/domain/_shared/errors";
import { User } from "@/domain/user/user.entity";
import type { UserRepository } from "@/domain/user/user.repository";
import type { PasswordHasher } from "@/domain/user/password-hasher.gateway";
import { Session } from "@/domain/session/session.entity";
import type { SessionRepository } from "@/domain/session/session.repository";
import type { SessionTokenGenerator } from "@/domain/session/session-token.gateway";
import type { LoginInput, LoginOutput } from "./login.dto";

const INVALID_CREDENTIALS_MESSAGE = "email or password is incorrect";

export class LoginUseCase {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessionTokenGenerator: SessionTokenGenerator,
    private readonly sessionTtlMs: number,
  ) {}

  async execute(input: LoginInput): Promise<LoginOutput> {
    const email = User.normalizeEmail(input.email);
    const user = await this.userRepository.findByEmail(email);
    if (!user) {
      throw new UnauthenticatedError("INVALID_CREDENTIALS", INVALID_CREDENTIALS_MESSAGE);
    }

    const passwordMatches = await this.passwordHasher.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthenticatedError("INVALID_CREDENTIALS", INVALID_CREDENTIALS_MESSAGE);
    }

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
