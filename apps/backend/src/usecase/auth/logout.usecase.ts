import type { SessionRepository } from "@/domain/session/session.repository";
import type { LogoutInput, LogoutOutput } from "./logout.dto";

export class LogoutUseCase {
  constructor(private readonly sessionRepository: SessionRepository) {}

  async execute(input: LogoutInput): Promise<LogoutOutput> {
    await this.sessionRepository.deleteByToken(input.token);
    return {};
  }
}
