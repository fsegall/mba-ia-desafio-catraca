import type { SessionRepository } from "@/domain/session/session.repository";
import type { UserRepository } from "@/domain/user/user.repository";
import type { GetCurrentUserInput, GetCurrentUserOutput } from "./get-current-user.dto";

export class GetCurrentUserUseCase {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async execute(input: GetCurrentUserInput): Promise<GetCurrentUserOutput> {
    const session = await this.sessionRepository.findByToken(input.token);
    if (!session || session.isExpired()) {
      return { user: null };
    }

    const user = await this.userRepository.findById(session.userId);
    if (!user) {
      return { user: null };
    }

    return { user: { id: user.id, name: user.name, email: user.email, role: user.role } };
  }
}
