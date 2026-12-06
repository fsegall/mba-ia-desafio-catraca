import { randomBytes } from "node:crypto";
import type { SessionTokenGenerator } from "@/domain/session/session-token.gateway";

const TOKEN_BYTES = 32;

export class RandomSessionTokenGenerator implements SessionTokenGenerator {
  generate(): string {
    return randomBytes(TOKEN_BYTES).toString("base64url");
  }
}
