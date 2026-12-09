import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import { requireParticipant } from "@/infra/http/middleware/require-participant";
import type { ListMyTicketsUseCase } from "@/usecase/ticket/list-my-tickets.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const DEFAULT_PAGE_SIZE = 50;

const querySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).optional().default(DEFAULT_PAGE_SIZE),
});

export class ListMyTicketsHandler {
  constructor(private readonly listMyTickets: ListMyTicketsUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const participant = requireParticipant(req);
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ValidationError(`invalid list-my-tickets query: ${parsed.error.message}`);
    }
    const query = parsed.data;

    const output = await this.listMyTickets.execute({
      participantId: participant.id,
      page: query.page,
      pageSize: query.pageSize,
    });

    return {
      status: 200,
      body: {
        tickets: output.tickets.map((ticket) => ({
          id: ticket.id,
          code: ticket.code,
          status: ticket.status,
          event: {
            id: ticket.event.id,
            name: ticket.event.name,
            startsAt: ticket.event.startsAt,
            venue: ticket.event.venue,
          },
        })),
      },
    };
  }
}
