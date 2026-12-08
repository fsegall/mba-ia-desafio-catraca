import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import { requireOrganizer } from "@/infra/http/middleware/require-organizer";
import type { CreateEventUseCase } from "@/usecase/event/create-event.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const bodySchema = z.object({
  name: z.string().min(1),
  startsAt: z.string().datetime(),
  venue: z.string().min(1),
  capacityTotal: z.number().int(),
  priceCents: z.number().int(),
});

export class CreateEventHandler {
  constructor(private readonly createEvent: CreateEventUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const organizer = requireOrganizer(req);

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`invalid create-event body: ${parsed.error.message}`);
    }

    const output = await this.createEvent.execute({
      organizerId: organizer.id,
      name: parsed.data.name,
      startsAt: new Date(parsed.data.startsAt),
      venue: parsed.data.venue,
      capacityTotal: parsed.data.capacityTotal,
      priceCents: parsed.data.priceCents,
    });

    return { status: 201, body: { event: output.event } };
  }
}
