import { Id } from "@/domain/_shared/id.vo";

type NewSessionInput = {
  userId: string;
  token: string;
  ttlMs: number;
};

type SessionProps = {
  id: string;
  userId: string;
  token: string;
  expiresAt: Date;
  createdAt: Date;
};

export class Session {
  private constructor(private readonly props: SessionProps) {}

  static create(input: NewSessionInput): Session {
    const createdAt = new Date();
    return new Session({
      id: Id.generateValue(),
      userId: input.userId,
      token: input.token,
      expiresAt: new Date(createdAt.getTime() + input.ttlMs),
      createdAt,
    });
  }

  static restore(props: SessionProps): Session {
    return new Session(props);
  }

  isExpired(now: Date = new Date()): boolean {
    return now.getTime() >= this.props.expiresAt.getTime();
  }

  get id(): string {
    return this.props.id;
  }

  get userId(): string {
    return this.props.userId;
  }

  get token(): string {
    return this.props.token;
  }

  get expiresAt(): Date {
    return this.props.expiresAt;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
