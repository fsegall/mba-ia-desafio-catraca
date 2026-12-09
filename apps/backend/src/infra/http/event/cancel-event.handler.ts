import { requireOrganizer } from "@/infra/http/middleware/require-organizer";
import type { CancelEventUseCase } from "@/usecase/event/cancel-event.usecase";
import type { HttpRequest, HttpResponse } from "@/infra/http/types";

export class CancelEventHandler {
  constructor(private readonly cancelEvent: CancelEventUseCase) {}

  async handle(req: HttpRequest): Promise<HttpResponse> {
    const organizer = requireOrganizer(req);

    const output = await this.cancelEvent.execute({
      eventId: req.params["id"] ?? "",
      organizerId: organizer.id,
    });

    return { status: 200, body: { event: output.event } };
  }
}
