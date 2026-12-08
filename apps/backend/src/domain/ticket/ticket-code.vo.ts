import { randomBytes } from "node:crypto";
import { ValidationError } from "@/domain/_shared/errors";

// Sem caracteres ambíguos (0/O, 1/I/L) pra facilitar leitura humana no check-in (F06).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const LENGTH = 8;
const VALID_CODE = new RegExp(`^[${ALPHABET}]{${LENGTH}}$`);

export class TicketCode {
  private constructor(private readonly rawValue: string) {}

  static create(value: string): TicketCode {
    const normalized = value.trim().toUpperCase();
    if (!VALID_CODE.test(normalized)) {
      throw new ValidationError(`ticket code must be ${LENGTH} characters from "${ALPHABET}", got "${value}"`);
    }
    return new TicketCode(normalized);
  }

  static generate(): TicketCode {
    const bytes = randomBytes(LENGTH);
    let value = "";
    for (const byte of bytes) value += ALPHABET[byte % ALPHABET.length];
    return new TicketCode(value);
  }

  get value(): string {
    return this.rawValue;
  }
}
