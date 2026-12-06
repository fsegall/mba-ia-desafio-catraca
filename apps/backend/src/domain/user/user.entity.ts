import { Id } from "@/domain/_shared/id.vo";
import { ValidationError } from "@/domain/_shared/errors";

export type UserRole = "participant" | "organizer";

type NewUserInput = {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
};

type UserProps = NewUserInput & {
  id: string;
  createdAt: Date;
};

export class User {
  private constructor(private readonly props: UserProps) {}

  static create(input: NewUserInput): User {
    const name = input.name.trim();
    if (name.length < 1 || name.length > 120) {
      throw new ValidationError(
        `name must be 1-120 characters, got "${input.name}" (${name.length} chars)`,
      );
    }
    return new User({
      ...input,
      name,
      email: User.normalizeEmail(input.email),
      id: Id.generateValue(),
      createdAt: new Date(),
    });
  }

  static restore(props: UserProps): User {
    return new User(props);
  }

  static normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  get id(): string {
    return this.props.id;
  }

  get name(): string {
    return this.props.name;
  }

  get email(): string {
    return this.props.email;
  }

  get passwordHash(): string {
    return this.props.passwordHash;
  }

  get role(): UserRole {
    return this.props.role;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
