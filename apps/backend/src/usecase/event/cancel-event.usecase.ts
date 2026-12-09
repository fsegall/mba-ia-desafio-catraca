import { NotFoundError } from "@/domain/_shared/errors";
import type { EventRepository } from "@/domain/event/event.repository";
import type { CascadeTicketsUseCase } from "@/usecase/ticket/cascade-tickets.usecase";
import type { CancelEventInput, CancelEventOutput } from "./cancel-event.dto";

/**
 * Irreversível (R11): transiciona o evento de `published` para `cancelled`
 * e, na mesma requisição, resolve toda a ocupação do evento via
 * `CascadeTicketsUseCase` — ver spec F07 Decisão 1 (cascata síncrona, sem
 * fila, pra cumprir a janela de 10s do R11 com margem).
 */
export class CancelEventUseCase {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly cascadeTickets: CascadeTicketsUseCase,
  ) {}

  async execute(input: CancelEventInput): Promise<CancelEventOutput> {
    const event = await this.eventRepository.findByIdForOrganizer(input.eventId, input.organizerId);
    if (!event) {
      throw new NotFoundError("EVENT_NOT_FOUND", `event "${input.eventId}" not found for this organizer`);
    }

    event.cancel();
    await this.eventRepository.update(event);
    await this.cascadeTickets.execute({ eventId: event.id });

    return { event: event.toSnapshot() };
  }
}
