import { Id } from "@/domain/_shared/id.vo";
import { UnprocessableEntityError, ValidationError } from "@/domain/_shared/errors";
import { TicketCode } from "./ticket-code.vo";

export type TicketStatus = "pending" | "confirmed" | "declined" | "cancelled" | "refunded";

const OCCUPYING_STATUSES: ReadonlySet<TicketStatus> = new Set(["pending", "confirmed"]);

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

  /**
   * Regra de domínio sobre quais status ocupam vaga — pending/confirmed, a
   * mesma usada pela guarda de concorrência de F04 (ver spec F03 Decisão 3).
   * Centralizada aqui pra não duplicar o critério em cada consumidor.
   */
  static isOccupyingSeat(status: TicketStatus): boolean {
    return OCCUPYING_STATUSES.has(status);
  }

  confirm(): void {
    this.ensurePending("confirm");
    this.props = { ...this.props, status: "confirmed" };
  }

  decline(): void {
    this.ensurePending("decline");
    this.props = { ...this.props, status: "declined" };
  }

  /**
   * Metade "pending" da cascata de cancelamento de evento (F07, R11): a
   * compra ainda não tinha desfecho do gateway, então vira `cancelled`
   * diretamente — sem reembolso, pois nada foi "confirmado" a reembolsar.
   */
  cancel(): void {
    this.ensurePending("cancel");
    this.props = { ...this.props, status: "cancelled" };
  }

  /**
   * Metade "confirmed" da cascata de cancelamento de evento (F07, R11): a
   * compra já tinha sido confirmada pelo gateway, então o desfecho final é
   * `refunded`, não `cancelled` — distinção que o painel do evento (F08)
   * depende para não contar estorno como receita.
   */
  refund(): void {
    if (this.props.status !== "confirmed") {
      throw new UnprocessableEntityError(
        "INVALID_TICKET_TRANSITION",
        `cannot refund a ticket in status "${this.props.status}"`,
      );
    }
    this.props = { ...this.props, status: "refunded" };
  }

  private ensurePending(action: string): void {
    if (this.props.status !== "pending") {
      throw new UnprocessableEntityError(
        "INVALID_TICKET_TRANSITION",
        `cannot ${action} a ticket in status "${this.props.status}"`,
      );
    }
  }

  /**
   * Marca a entrada como liberada. O caso de uso (F06) só chama este método
   * depois de já ter descartado, em ordem fixa (R10), todas as condições que
   * produzem uma mensagem diferente de "checked_in" — as duas checagens
   * abaixo são uma rede de segurança do invariante do próprio agregado, não
   * o lugar onde a cadeia de R10 é decidida.
   */
  checkIn(): void {
    if (this.props.status !== "confirmed") {
      throw new UnprocessableEntityError(
        "INVALID_TICKET_TRANSITION",
        `cannot check-in a ticket in status "${this.props.status}"`,
      );
    }
    if (this.props.checkedIn) {
      throw new UnprocessableEntityError(
        "TICKET_ALREADY_CHECKED_IN",
        `ticket "${this.props.id}" was already checked in at ${this.props.checkedInAt?.toISOString()}`,
      );
    }
    this.props = { ...this.props, checkedIn: true, checkedInAt: new Date() };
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
