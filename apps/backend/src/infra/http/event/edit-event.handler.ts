import { z } from "zod";
import { ValidationError } from "@/domain/_shared/errors";
import { requireOrganizer } from "@/infra/http/middleware/require-organizer";
import type { EditEventUseCase } from "@/usecase/event/edit-event.usecase";
import type { EditEventInput } from "@/usecase/event/edit-event.dto";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

const bodySchema = z.object({
  name: z.string().min(1).optional(),
  startsAt: z.string().datetime().optional(),
  venue: z.string().min(1).optional(),
  capacityTotal: z.number().int().optional(),
  priceCents: z.number().int().optional(),
});

export class EditEventHandler {
  constructor(private readonly editEvent: EditEventUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const organizer = requireOrganizer(req);

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new ValidationError(`invalid edit-event body: ${parsed.error.message}`);
    }

    const output = await this.editEvent.execute(toInput(req.params["id"] ?? "", organizer.id, parsed.data));

    return { status: 200, body: { event: output.event } };
  }
}

function toInput(
  eventId: string,
  organizerId: string,
  fields: z.infer<typeof bodySchema>,
): EditEventInput {
  return {
    eventId,
    organizerId,
    ...(fields.name !== undefined && { name: fields.name }),
    ...(fields.startsAt !== undefined && { startsAt: new Date(fields.startsAt) }),
    ...(fields.venue !== undefined && { venue: fields.venue }),
    ...(fields.capacityTotal !== undefined && { capacityTotal: fields.capacityTotal }),
    ...(fields.priceCents !== undefined && { priceCents: fields.priceCents }),
  };
}
