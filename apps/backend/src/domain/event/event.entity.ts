import { Id } from "@/domain/_shared/id.vo";
import { UnprocessableEntityError, ValidationError } from "@/domain/_shared/errors";

export type EventStatus = "draft" | "published" | "cancelled";

type NewEventInput = {
  organizerId: string;
  name: string;
  startsAt: Date;
  venue: string;
  capacityTotal: number;
  priceCents: number;
};

type EventProps = NewEventInput & {
  id: string;
  status: EventStatus;
  createdAt: Date;
  updatedAt: Date;
};

type DraftFieldsEdit = {
  name?: string;
  startsAt?: Date;
  venue?: string;
};

export class Event {
  private props: EventProps;

  private constructor(props: EventProps) {
    this.props = props;
  }

  static create(input: NewEventInput): Event {
    const name = validateName(input.name);
    const venue = validateVenue(input.venue);
    validateFutureDate(input.startsAt);
    validateCapacity(input.capacityTotal);
    validatePrice(input.priceCents);

    const now = new Date();
    return new Event({
      ...input,
      name,
      venue,
      id: Id.generateValue(),
      status: "draft",
      createdAt: now,
      updatedAt: now,
    });
  }

  static restore(props: EventProps): Event {
    return new Event(props);
  }

  updateDraftFields(fields: DraftFieldsEdit): void {
    if (this.props.status !== "draft") {
      throw new UnprocessableEntityError(
        "EVENT_IMMUTABLE_FIELD",
        `cannot edit name/startsAt/venue of a(n) "${this.props.status}" event`,
      );
    }

    this.props = {
      ...this.props,
      name: fields.name !== undefined ? validateName(fields.name) : this.props.name,
      startsAt: fields.startsAt !== undefined ? validatedFutureDate(fields.startsAt) : this.props.startsAt,
      venue: fields.venue !== undefined ? validateVenue(fields.venue) : this.props.venue,
      updatedAt: new Date(),
    };
  }

  changeCapacity(newCapacityTotal: number, occupiedSeats: number): void {
    this.ensureEditable();
    validateCapacity(newCapacityTotal);
    if (newCapacityTotal < occupiedSeats) {
      throw new UnprocessableEntityError(
        "CAPACITY_BELOW_OCCUPANCY",
        `new capacity ${newCapacityTotal} is below current occupancy ${occupiedSeats}`,
      );
    }
    this.props = { ...this.props, capacityTotal: newCapacityTotal, updatedAt: new Date() };
  }

  changePrice(newPriceCents: number): void {
    this.ensureEditable();
    validatePrice(newPriceCents);
    this.props = { ...this.props, priceCents: newPriceCents, updatedAt: new Date() };
  }

  publish(): void {
    if (this.props.status !== "draft") {
      throw new UnprocessableEntityError(
        "INVALID_TRANSITION",
        `cannot publish an event from status "${this.props.status}"`,
      );
    }
    this.props = { ...this.props, status: "published", updatedAt: new Date() };
  }

  /**
   * Irreversível (R11): só a partir de `published`. `draft` e `cancelled`
   * rejeitam com o mesmo código de transição inválida usado por `publish()`
   * — consistente com o padrão de erro de transição de F02. A cascata sobre
   * os tickets do evento é responsabilidade do caso de uso chamador
   * (`CancelEventUseCase` → `CascadeTicketsUseCase`), não desta entidade.
   */
  cancel(): void {
    if (this.props.status !== "published") {
      throw new UnprocessableEntityError(
        "INVALID_TRANSITION",
        `cannot cancel an event from status "${this.props.status}"`,
      );
    }
    this.props = { ...this.props, status: "cancelled", updatedAt: new Date() };
  }

  /**
   * `updateDraftFields` já bloqueia campos de rascunho fora de `draft`
   * (EVENT_IMMUTABLE_FIELD); esta guarda cobre o restante dos campos editáveis
   * (`capacityTotal`, `priceCents`), que `published` ainda aceita mas
   * `cancelled` não (R11 — "não pode ser editado").
   */
  private ensureEditable(): void {
    if (this.props.status === "cancelled") {
      throw new UnprocessableEntityError(
        "EVENT_IMMUTABLE_FIELD",
        `cannot edit a(n) "${this.props.status}" event`,
      );
    }
  }

  /**
   * Vagas disponíveis a partir da ocupação já conhecida (tickets em
   * pending/confirmed) — leitura derivada, nunca negativa. Usada pela
   * vitrine pública (F03) e pelo painel do organizador (F08); quem conta a
   * ocupação é o chamador (lê TicketRepository), este método só aplica a
   * regra capacidade - ocupação. Um evento `cancelled` nunca tem vaga
   * disponível (R11 — é terminal e imutável), independente de quantos
   * tickets confirmados/pendentes ainda existam na contagem de ocupação.
   */
  availableSeats(occupiedSeats: number): number {
    if (this.props.status === "cancelled") return 0;
    return Math.max(0, this.props.capacityTotal - occupiedSeats);
  }

  get id(): string {
    return this.props.id;
  }

  get organizerId(): string {
    return this.props.organizerId;
  }

  get name(): string {
    return this.props.name;
  }

  get startsAt(): Date {
    return this.props.startsAt;
  }

  get venue(): string {
    return this.props.venue;
  }

  get capacityTotal(): number {
    return this.props.capacityTotal;
  }

  get priceCents(): number {
    return this.props.priceCents;
  }

  get status(): EventStatus {
    return this.props.status;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  toSnapshot(): {
    id: string;
    name: string;
    startsAt: Date;
    venue: string;
    capacityTotal: number;
    priceCents: number;
    status: EventStatus;
  } {
    return {
      id: this.props.id,
      name: this.props.name,
      startsAt: this.props.startsAt,
      venue: this.props.venue,
      capacityTotal: this.props.capacityTotal,
      priceCents: this.props.priceCents,
      status: this.props.status,
    };
  }
}

function validateName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > 160) {
    throw new ValidationError(`name must be 1-160 characters, got "${name}" (${trimmed.length} chars)`);
  }
  return trimmed;
}

function validateVenue(venue: string): string {
  const trimmed = venue.trim();
  if (trimmed.length < 1 || trimmed.length > 200) {
    throw new ValidationError(`venue must be 1-200 characters, got "${venue}" (${trimmed.length} chars)`);
  }
  return trimmed;
}

function validateFutureDate(startsAt: Date): void {
  if (startsAt.getTime() <= Date.now()) {
    throw new ValidationError(`startsAt must be in the future, got "${startsAt.toISOString()}"`);
  }
}

function validatedFutureDate(startsAt: Date): Date {
  validateFutureDate(startsAt);
  return startsAt;
}

function validateCapacity(capacityTotal: number): void {
  if (!Number.isInteger(capacityTotal) || capacityTotal < 1) {
    throw new ValidationError(`capacityTotal must be an integer >= 1, got ${capacityTotal}`);
  }
}

function validatePrice(priceCents: number): void {
  if (!Number.isInteger(priceCents) || priceCents <= 0) {
    throw new ValidationError(`priceCents must be an integer > 0, got ${priceCents}`);
  }
}
