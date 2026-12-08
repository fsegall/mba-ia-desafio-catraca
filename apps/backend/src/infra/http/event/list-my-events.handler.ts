import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import { requireOrganizer } from "@/infra/http/middleware/require-organizer";
import type { ListMyEventsUseCase } from "@/usecase/event/list-my-events.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const DEFAULT_PAGE_SIZE = 50;

const querySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  pageSize: z.coerce.number().int().min(1).optional().default(DEFAULT_PAGE_SIZE),
});

export class ListMyEventsHandler {
  constructor(private readonly listMyEvents: ListMyEventsUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const organizer = requireOrganizer(req);
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new ValidationError(`invalid list-my-events query: ${parsed.error.message}`);
    }
    const query = parsed.data;

    const output = await this.listMyEvents.execute({
      organizerId: organizer.id,
      page: query.page,
      pageSize: query.pageSize,
    });

    return { status: 200, body: { events: output.events } };
  }
}
