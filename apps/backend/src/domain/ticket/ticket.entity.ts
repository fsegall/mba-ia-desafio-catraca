import { Id } from "@/domain/_shared/id.vo";
import { UnprocessableEntityError, ValidationError } from "@/domain/_shared/errors";
import { TicketCode } from "./ticket-code.vo";

export type TicketStatus = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";

type NewTicketInput = {
  eventId: string;
  participantId: string | null;
  buyerEmail: string | null;
  priceCentsPaid: number;
  code: string;
};

type TicketProps = {
  id: string;
  eventId: string;
  participantId: string | null;
  buyerEmail: string | null;
  priceCentsPaid: number;
  code: string;
  status: TicketStatus;
  checkedIn: boolean;
  checkedInAt: Date | null;
  createdAt: Date;
};

export class Ticket {
  private props: TicketProps;

  private constructor(props: TicketProps) {
    this.props = props;
  }

  static create(input: NewTicketInput): Ticket {
    const code = TicketCode.create(input.code).value;
    validatePriceCentsPaid(input.priceCentsPaid);

    return new Ticket({
      id: Id.generateValue(),
      eventId: input.eventId,
      participantId: input.participantId,
      buyerEmail: input.buyerEmail,
      priceCentsPaid: input.priceCentsPaid,
      code,
      status: "pending",
      checkedIn: false,
      checkedInAt: null,
      createdAt: new Date(),
    });
  }

  static restore(props: TicketProps): Ticket {
    return new Ticket(props);
  }

  confirm(): void {
    this.ensurePending("confirm");
    this.props = { ...this.props, status: "confirmed" };
  }

  decline(): void {
    this.ensurePending("decline");
    this.props = { ...this.props, status: "declined" };
  }

  private ensurePending(action: string): void {
    if (this.props.status !== "pending") {
      throw new UnprocessableEntityError(
        "INVALID_TICKET_TRANSITION",
        `cannot ${action} a ticket in status "${this.props.status}"`,
      );
    }
  }

  get id(): string {
    return this.props.id;
  }

  get eventId(): string {
    return this.props.eventId;
  }

  get participantId(): string | null {
    return this.props.participantId;
  }

  get buyerEmail(): string | null {
    return this.props.buyerEmail;
  }

  get priceCentsPaid(): number {
    return this.props.priceCentsPaid;
  }

  get code(): string {
    return this.props.code;
  }

  get status(): TicketStatus {
    return this.props.status;
  }

  get checkedIn(): boolean {
    return this.props.checkedIn;
  }

  get checkedInAt(): Date | null {
    return this.props.checkedInAt;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  toSnapshot(): {
    id: string;
    eventId: string;
    participantId: string | null;
    buyerEmail: string | null;
    priceCentsPaid: number;
    code: string;
    status: TicketStatus;
    checkedIn: boolean;
    checkedInAt: Date | null;
    createdAt: Date;
  } {
    return { ...this.props };
  }
}

function validatePriceCentsPaid(priceCentsPaid: number): void {
  if (!Number.isInteger(priceCentsPaid) || priceCentsPaid <= 0) {
    throw new ValidationError(`priceCentsPaid must be an integer > 0, got ${priceCentsPaid}`);
  }
}
