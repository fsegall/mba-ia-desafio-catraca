import { ConflictError, NotFoundError, UnprocessableEntityError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import type { TicketRepository } from "@/domain/ticket/ticket.repository";
import type { PaymentGateway } from "@/domain/ticket/payment-gateway.gateway";
import type { ResolveGatewayOutcomeUseCase } from "./resolve-gateway-outcome.usecase";
import type { PurchaseTicketInput, PurchaseTicketOutput } from "./purchase-ticket.dto";

const CARD_NUMBER_PATTERN = /^\d{16}$/;

export class PurchaseTicketUseCase {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly ticketRepository: TicketRepository,
    private readonly paymentGateway: PaymentGateway,
    private readonly resolveGatewayOutcome: ResolveGatewayOutcomeUseCase,
  ) {}

  async execute(input: PurchaseTicketInput): Promise<PurchaseTicketOutput> {
    validateCardNumber(input.cardNumber);

    const event = await this.eventRepository.findById(input.eventId);
    if (!event || event.status !== "published") {
      throw new NotFoundError("EVENT_NOT_AVAILABLE", `event "${input.eventId}" is not available for purchase`);
    }

    const ticket = await this.ticketRepository.createIfCapacityAvailable({
      eventId: event.id,
      participantId: input.participantId ?? null,
      buyerEmail: input.buyerEmail ?? null,
      priceCentsPaid: event.priceCents,
    });

    if (!ticket) {
      throw new ConflictError("SOLD_OUT", `event "${event.id}" has no available seats`);
    }

    this.paymentGateway.scheduleResolution(input.cardNumber, (outcome) => {
      void this.resolveGatewayOutcome.execute({ ticketId: ticket.id, outcome });
    });

    return { ticketId: ticket.id, code: ticket.code, status: ticket.status };
  }
}

function validateCardNumber(cardNumber: string): void {
  if (!CARD_NUMBER_PATTERN.test(cardNumber)) {
    throw new UnprocessableEntityError("INVALID_CARD", `cardNumber must be 16 digits, got "${cardNumber}"`);
  }
}
